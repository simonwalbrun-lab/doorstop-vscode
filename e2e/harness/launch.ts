// Spec 041: one run = one real VS Code on a fresh copy of a fixture, with the real Doorstop server
// (FR-001 to FR-003, research R3). data-model.md "Run".
import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pythonPath, repo, timeouts, userSettings } from './config.ts';

export interface Run {
  dir: string;
  workspace: string;
  fixture: string;
  app: ElectronApplication;
  window: Page;
  /**
   * Commands contributed by this extension, id -> Command Palette label ("Category: Title"): the only
   * ones `command.run` may run (research R5).
   */
  commands: Map<string, string>;
}

/** `settings` override the test profile's user settings (research R3) for this run only. */
export async function launch(fixture: string, settings: Record<string, unknown> = {}): Promise<Run> {
  const source = fixturePath(fixture);
  const exe = process.env.E2E_VSCODE_EXE;
  const cache = process.env.E2E_EXTENSIONS_CACHE;
  if (!exe || !cache) {
    throw new Error('E2E_VSCODE_EXE / E2E_EXTENSIONS_CACHE are not set: run through `npm run test:e2e` so globalSetup prepares them.');
  }
  // realpath: the run's path as VS Code reports it, so normalize() finds it.
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'doorstop-e2e-')));
  const workspace = path.join(dir, 'workspace');
  const userData = path.join(dir, 'user-data');
  const extensions = path.join(dir, 'extensions');
  fs.cpSync(source, workspace, { recursive: true });
  fs.cpSync(cache, extensions, { recursive: true });
  fs.mkdirSync(path.join(userData, 'User'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({ ...userSettings(pythonPath()), ...settings }, null, 2));

  // Inherited VS Code variables (e.g. from a VS Code terminal) would attach to that instance.
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => !k.startsWith('VSCODE_') && k !== 'ELECTRON_RUN_AS_NODE' && !k.startsWith('E2E_'))) as Record<string, string>;
  let app: ElectronApplication | undefined;
  try {
    app = await _electron.launch({
      executablePath: exe,
      env,
      timeout: 60_000,
      args: [
        `--extensionDevelopmentPath=${repo}`,
        `--user-data-dir=${userData}`,
        `--extensions-dir=${extensions}`,
        '--locale=en',
        '--disable-workspace-trust', // test profile only: the temp copy is otherwise untrusted (Principle IX)
        '--skip-welcome',
        '--skip-release-notes',
        '--disable-telemetry',
        '--disable-updates',
        '--use-inmemory-secretstorage',
        workspace,
      ],
    });
    const run: Run = { dir, workspace, fixture, app, window: await app.firstWindow(), commands: contributedCommands() };
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1280, 800));
    await waitUntilReady(run);
    return run;
  } catch (error) {
    // Also when Electron never started: say where the run folder is instead of leaking it silently.
    await app?.close().catch(() => undefined);
    console.log(`run folder kept for inspection: ${dir}`);
    throw error;
  }
}

/** Closes VS Code and removes the run folder; after a failure the folder is kept for inspection. */
export async function close(run: Run, failed: boolean): Promise<void> {
  await run.app.close().catch(() => undefined); // already gone after a crash
  if (failed) {
    console.log(`run folder kept for inspection: ${run.dir}`);
    return;
  }
  const start = Date.now();
  for (;;) {
    try {
      fs.rmSync(run.dir, { recursive: true, force: true });
      return;
    } catch (error) {
      if (Date.now() - start > timeouts.cleanup) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 2_000));
    }
  }
}

/**
 * Replaces every form of the run's workspace path with `<workspace>` and uses `/` and `\n`, so values
 * are the same on every run and OS (research R4): drive-letter case, `\`, `/`, and the `\\` of ARIA
 * snapshots.
 */
export function normalize(run: Pick<Run, 'workspace'>, text: string): string {
  const w = run.workspace;
  const forms = [...new Set([w, w.replaceAll('\\', '/'), w.replaceAll('\\', '\\\\')])].sort((a, b) => b.length - a.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const separator = String.raw`(?:\\\\|\\|/)`; // "\\", "\" or "/"
  const segment = String.raw`[^\s"',:\\/]*`;
  const pattern = new RegExp(`(?:${forms.map(escape).join('|')})((?:${separator}${segment})*)`, 'gi');
  return text
    .replace(/\r\n/g, '\n')
    .replace(pattern, (_match, rest: string) => '<workspace>' + rest.replace(/\\\\|\\/g, '/'));
}

export function fixturePath(fixture: string): string {
  if (!/^[a-z0-9-]+$/.test(fixture)) {
    throw new Error(`fixture name "${fixture}" must match ^[a-z0-9-]+$`);
  }
  const source = path.join(repo, 'testdata', fixture);
  const hasDoorstop = fs.existsSync(source)
    && fs.readdirSync(source, { recursive: true, encoding: 'utf-8' }).some(f => path.basename(f) === '.doorstop.yml');
  if (!hasDoorstop) {
    throw new Error(`fixture "${fixture}" not found: testdata/${fixture} must exist and contain a .doorstop.yml`);
  }
  return source;
}

function contributedCommands(): Map<string, string> {
  type Command = { command: string; title: string; category?: string };
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf-8')) as { contributes: { commands: Command[] } };
  return new Map(pkg.contributes.commands.map(c => [c.command, c.category ? `${c.category}: ${c.title}` : c.title]));
}

/**
 * Sets the text of the open quick input (palette, Quick Open, Go to Line, input box). The widget shows
 * before its field has focus, so typed keys get lost; filling the field does not. The field's role
 * differs between versions (combobox in 1.97, textbox in stable), its class does not (research R5).
 */
export async function fillQuickInput(window: Page, text: string): Promise<void> {
  const field = window.locator('.quick-input-widget .quick-input-box input');
  await expect(field).toBeVisible({ timeout: timeouts.target });
  await field.fill(text);
}

async function waitUntilReady(run: Run): Promise<void> {
  const { window } = run;
  // The toast text also appears in an ARIA alert ("Info: …"), hence exact (research R1).
  await expect(window.getByText('Doorstop server is ready.', { exact: true })).toBeVisible({ timeout: timeouts.ready });
  await window.locator('.activitybar [aria-label^="Doorstop"]').first().click();
  await expect(window.getByRole('tree', { name: 'Explorer' }).getByRole('treeitem').first()).toBeVisible({ timeout: timeouts.ready });
  // Start every run without toasts.
  await window.keyboard.press('F1');
  await fillQuickInput(window, '>Notifications: Clear All Notifications');
  await expect(window.locator('.quick-input-list .monaco-list-row').first()).toContainText('Clear All Notifications', { timeout: timeouts.target });
  await window.keyboard.press('Enter');
  await expect(window.locator('.notifications-toasts .notification-toast')).toHaveCount(0, { timeout: timeouts.target });
}
