import { ChildProcess, spawn } from 'node:child_process';
import * as path from 'node:path';

import { recordServer, timingActive } from './timing';

export const DOORSTOP_SERVER_HOST = '127.0.0.1';

/** The line the server prints on stdout once bound (`--port 0` picks a free port). */
export function parsePortLine(stdout: string): number | undefined {
  const match = /^DOORSTOP_PORT=(\d+)\s*$/m.exec(stdout);
  return match ? Number(match[1]) : undefined;
}

/** Shown when the installed server predates `--port 0` reporting and `--exit-on-stdin-eof`. */
export const OUTDATED_SERVER_HINT = '\n\nThe installed doorstop-vscode-server is too old for this extension. '
  + 'Upgrade it (pip install --upgrade doorstop-vscode-server), then run "Doorstop: Restart Extension".';

interface DoorstopServerOptions {
  host?: string;
  port?: number;
  startupTimeoutMs?: number;
  retryIntervalMs?: number;
}

export class DoorstopApiError extends Error {
  constructor(public readonly code: string, message: string, public readonly status: number) {
    super(message);
  }
}

/**
 * Matches how the OS reports a taken port across platforms: Python surfaces
 * `[Errno 98] Address already in use` on Linux, `[Errno 48]` on macOS and
 * `[WinError 10048]` on Windows.
 */
export const PORT_IN_USE_REGEX = /address already in use|EADDRINUSE|WinError 10048|Errno 48|Errno 98/i;

/** Exported so a test can assert the exact wording the user is shown. */
export function portInUseHint(port: number): string {
  return `\n\nPort ${port} is already in use. Another Doorstop server (perhaps from a `
    + 'second VS Code window, or a previous session that did not shut down) is still '
    + 'bound to it. Close it, then run "Doorstop: Restart Extension".';
}

interface ErrorPayload {
  error?: { code?: string; message?: string };
}

function parseBody<T>(text: string | undefined): T {
  return (text === undefined ? undefined : JSON.parse(text)) as T;
}

export class DoorstopServer {
  private readonly host: string;
  /** 0 until a started server reports the port it bound; requests go here. */
  port: number;
  private readonly requestedPort: number;
  private readonly startupTimeoutMs: number;
  private readonly retryIntervalMs: number;
  private process: ChildProcess | undefined;
  private startPromise: Promise<void> | undefined;
  private disposed = false;
  private recentStderr = '';
  private recentStdout = '';
  private projectRoot = '';
  private readonly inflightGets = new Map<string, Promise<string | undefined>>();

  constructor(options: DoorstopServerOptions = {}) {
    this.host = options.host || DOORSTOP_SERVER_HOST;
    // No port given: the server picks a free one, so two windows never collide.
    this.requestedPort = options.port || 0;
    this.port = this.requestedPort;
    this.startupTimeoutMs = options.startupTimeoutMs || 15000;
    this.retryIntervalMs = options.retryIntervalMs || 100;
  }

  get isRunning(): boolean {
    return this.process !== undefined && this.process.exitCode === null && !this.process.killed;
  }

  start(projectPath: string, pythonPath: string): Promise<void> {
    if (this.disposed) {
      return Promise.reject(new Error('Doorstop server service has been disposed.'));
    }
    if (this.startPromise) {
      return this.startPromise;
    }

    this.recentStderr = '';
    this.recentStdout = '';
    this.port = this.requestedPort;
    this.projectRoot = path.resolve(projectPath);

    this.startPromise = new Promise<void>((resolve, reject) => {
      const child = spawn(pythonPath, [
        '-m', 'doorstop_server',
        '--project', this.projectRoot,
        '--host', this.host,
        '--port', String(this.requestedPort),
        '--exit-on-stdin-eof'
      ], {
        cwd: projectPath,
        shell: false,
        windowsHide: true,
        // Never written: the server exits when this pipe closes, i.e. when we die.
        stdio: ['pipe', 'pipe', 'pipe']
      });
      this.process = child;

      child.stdout?.on('data', data => {
        const text = String(data);
        console.log(`[Doorstop][server] ${text.trimEnd()}`);
        if (!this.port) {
          this.recentStdout = (this.recentStdout + text).slice(-2000);
          this.port = parsePortLine(this.recentStdout) ?? 0;
        }
      });
      child.stderr?.on('data', data => {
        const text = String(data);
        console.warn(`[Doorstop][server] ${text.trimEnd()}`);
        this.recentStderr = (this.recentStderr + text).slice(-2000);
      });

      let settled = false;
      const settleReject = (error: Error): void => {
        if (settled) {
          return;
        }
        settled = true;
        this.process = undefined;
        reject(error);
      };

      child.on('error', error => {
        settleReject(new Error(`Unable to start ${pythonPath} -m doorstop_server: ${error.message}`));
      });
      child.on('exit', (code, signal) => {
        if (!settled) {
          settleReject(new Error(
            `doorstop_server exited before becoming ready (code ${code ?? 'none'}, `
            + `signal ${signal ?? 'none'}).${this.outputSuffix()}`
          ));
        }
      });

      void this.waitForHealthy().then(() => {
        if (settled) {
          return;
        }
        settled = true;
        resolve();
      }).catch(settleReject);
    });

    return this.startPromise;
  }

  async restart(projectPath: string, pythonPath: string): Promise<void> {
    await this.stopProcess();
    this.disposed = false;
    this.startPromise = undefined;
    return this.start(projectPath, pythonPath);
  }

  /**
   * Identical GETs issued while one is still running share its response: after a
   * change many views ask for the full tree at once, and the server answers them
   * one at a time, each re-reading the whole project. Any non-GET resets the
   * sharing, so a caller asking after a change never gets data from before it.
   * Each caller parses its own copy, so no caller sees another's mutations.
   * A request with a `signal` is never shared: an abortable problem check must
   * not join an older one still running for the state before a change (spec 032).
   */
  async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    pathName: string,
    body?: unknown,
    options: { signal?: AbortSignal } = {}
  ): Promise<T> {
    if (method !== 'GET') {
      this.inflightGets.clear();
      return parseBody<T>(await this.send(method, pathName, body, options.signal));
    }
    if (options.signal) {
      return parseBody<T>(await this.send(method, pathName, body, options.signal));
    }
    let pending = this.inflightGets.get(pathName);
    if (!pending) {
      const started = this.send(method, pathName, body);
      const forget = (): void => {
        if (this.inflightGets.get(pathName) === started) {
          this.inflightGets.delete(pathName);
        }
      };
      started.then(forget, forget);
      this.inflightGets.set(pathName, started);
      pending = started;
    }
    return parseBody<T>(await pending);
  }

  /** One HTTP round trip; resolves to the raw body text (undefined for 204). */
  private async send(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', pathName: string, body?: unknown, signal?: AbortSignal): Promise<string | undefined> {
    // Decided at the start, like measure(): a toggle mid-request records nothing partial.
    const timed = timingActive();
    const t0 = performance.now();
    let response: Response | undefined;
    let ok = false;
    try {
      response = await fetch(`http://${this.host}:${this.port}${pathName}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => undefined) as ErrorPayload | undefined;
        throw new DoorstopApiError(
          payload?.error?.code ?? 'UNKNOWN',
          payload?.error?.message ?? response.statusText,
          response.status
        );
      }

      const result = response.status === 204 ? undefined : await response.text();
      ok = true;
      return result;
    } finally {
      if (timed) {
        recordServer(`${method} ${pathName}`, performance.now() - t0, ok ? 'ok' : 'failed', response?.headers.get('server-timing'));
      }
    }
  }

  /** Resolves once the process has exited and the port is free. */
  dispose(): Promise<void> {
    this.disposed = true;
    return this.stopProcess();
  }

  /**
   * On POSIX kill() is a SIGTERM and uvicorn keeps serving while it shuts down
   * gracefully, so callers wait for the exit; SIGKILL if it takes too long.
   */
  private stopProcess(): Promise<void> {
    const child = this.process;
    this.process = undefined;
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const force = setTimeout(() => child.kill('SIGKILL'), 5000);
      child.once('exit', () => {
        clearTimeout(force);
        resolve();
      });
      child.kill();
    });
  }

  private async waitForHealthy(): Promise<void> {
    const deadline = Date.now() + this.startupTimeoutMs;
    while (Date.now() < deadline) {
      if (this.disposed) {
        throw new Error('Doorstop server startup was cancelled.');
      }
      // Port 0: nothing to poll until the server has said where it listens.
      if (this.port && await this.isHealthy()) {
        return;
      }
      await new Promise(resolve => setTimeout(resolve, this.retryIntervalMs));
    }
    // FR-006 applies to every startup failure, not just a process exit: without the
    // captured stderr a timeout gave the user a bare message and nothing to act on.
    if (!this.port) {
      throw new Error(`Doorstop server never reported its port.${this.outputSuffix()}${OUTDATED_SERVER_HINT}`);
    }
    throw new Error(
      `Timed out waiting for Doorstop server at ${this.host}:${this.port}.${this.outputSuffix()}`
    );
  }

  /**
   * The recent server output appended to a startup error (FR-006), plus an explicit
   * hint when that output shows the fixed port is already taken - the single most
   * common startup failure, and unrecognisable from a raw OSError traceback.
   */
  private outputSuffix(): string {
    const detail = this.recentStderr.trim();
    if (!detail) {
      return '';
    }
    const hint = /unrecognized arguments: --exit-on-stdin-eof/.test(detail)
      ? OUTDATED_SERVER_HINT
      : PORT_IN_USE_REGEX.test(detail) ? portInUseHint(this.requestedPort) : '';
    return `\n${detail}${hint}`;
  }

  /**
   * Healthy only if the server serves our project: on a fixed port, another
   * window's server answers long before our own child has failed to bind.
   */
  private async isHealthy(): Promise<boolean> {
    try {
      const response = await fetch(`http://${this.host}:${this.port}/health`);
      if (!response.ok) {
        return false;
      }
      const { projectRoot } = await response.json() as { projectRoot?: string };
      const same = (a: string, b: string): boolean => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
      return typeof projectRoot === 'string' && same(path.resolve(projectRoot), this.projectRoot);
    } catch {
      return false;
    }
  }
}

/** The PyPI distribution this repo publishes (server/pyproject.toml, server/.github/workflows/publish.yml). */
export const SERVER_PACKAGE_NAME = 'doorstop-vscode-server';

/** The importable module name `-m doorstop_server` (DoorstopServer.start) actually needs. */
const SERVER_MODULE_NAME = 'doorstop_server';

/**
 * The subset of node:child_process's ChildProcess this file relies on, kept
 * narrow so tests can hand in a fake process without constructing a real one.
 */
export interface MinimalChildProcess {
  stdout?: { on(event: 'data', listener: (chunk: unknown) => void): void } | null;
  stderr?: { on(event: 'data', listener: (chunk: unknown) => void): void } | null;
  on(event: 'error', listener: (error: Error) => void): void;
  on(event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void): void;
}

export type SpawnFn = (command: string, args: string[], options?: Record<string, unknown>) => MinimalChildProcess;

/**
 * Checks whether `doorstop_server` is importable in the given interpreter,
 * without actually importing it (find_spec has no import-time side effects)
 * and without the cost of starting the FastAPI app just to find out
 * (spec 016, research.md §1).
 *
 * Resolves `false` — never rejects — for every "not installed" reason (wrong
 * exit code or a spawn failure), so callers have exactly one boolean branch.
 */
export function isServerPackageInstalled(pythonPath: string, spawnFn: SpawnFn = spawn): Promise<boolean> {
  return new Promise<boolean>(resolve => {
    let settled = false;
    const settle = (value: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(value);
    };

    let child: MinimalChildProcess;
    try {
      child = spawnFn(pythonPath, [
        '-c',
        `import importlib.util, sys; sys.exit(0 if importlib.util.find_spec('${SERVER_MODULE_NAME}') else 1)`
      ], { shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
    } catch {
      settle(false);
      return;
    }

    child.on('error', () => settle(false));
    child.on('exit', code => settle(code === 0));
  });
}

export interface InstallOutcome {
  success: boolean;
  /** Captured stdout+stderr, tail-truncated to the same 2000 characters as DoorstopServer.recentStderr. */
  output: string;
}

export interface InstallOptions {
  onOutput?: (chunk: string) => void;
  spawnFn?: SpawnFn;
}

/** At most one install per interpreter at a time (FR-008); cleared once that install settles. */
const inFlightInstalls = new Map<string, Promise<InstallOutcome>>();

/**
 * Installs the server package from PyPI into the given interpreter
 * (spec 016, research.md §2). Resolves `{ success: false, output }` on
 * failure rather than rejecting, so callers have one place to branch on the
 * outcome. A second call for the same `pythonPath` while one is already
 * running returns the same in-flight promise instead of spawning again.
 */
export function installServerPackage(pythonPath: string, options: InstallOptions = {}): Promise<InstallOutcome> {
  const existing = inFlightInstalls.get(pythonPath);
  if (existing) {
    return existing;
  }

  const spawnFn = options.spawnFn ?? spawn;
  const onOutput = options.onOutput;

  const promise = new Promise<InstallOutcome>(resolve => {
    let settled = false;
    let output = '';
    const appendOutput = (chunk: string): void => {
      output = (output + chunk).slice(-2000);
      onOutput?.(chunk);
    };
    const settle = (success: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      resolve({ success, output });
    };

    let child: MinimalChildProcess;
    try {
      child = spawnFn(pythonPath, ['-m', 'pip', 'install', SERVER_PACKAGE_NAME], {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (error) {
      appendOutput(error instanceof Error ? error.message : String(error));
      settle(false);
      return;
    }

    child.stdout?.on('data', data => appendOutput(String(data)));
    child.stderr?.on('data', data => appendOutput(String(data)));
    child.on('error', error => {
      appendOutput(error.message);
      settle(false);
    });
    child.on('exit', code => settle(code === 0));
  });

  inFlightInstalls.set(pythonPath, promise);
  void promise.finally(() => {
    inFlightInstalls.delete(pythonPath);
  });

  return promise;
}
