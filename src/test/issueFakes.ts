import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import * as vscode from 'vscode';

import type { TrackerDeps } from '../issueTracker';

// Fakes for spec 040 tests: sign-in (auth), fetch, prompts and a temp Doorstop
// project with a `.git/config`. No network, no real sign-in, no child process.

export const TOKEN = 't0k';

export interface AuthCall {
  id: string;
  scopes: readonly string[];
  opts: Record<string, unknown> | undefined;
}

export interface FakeAuthOptions {
  accounts?: Record<string, vscode.AuthenticationSessionAccountInformation[]>;
  /** Silent `getSession` returns undefined (not signed in / not allowed yet). */
  silentNone?: boolean;
  /** Interactive `getSession` rejects (user denied access). */
  reject?: boolean;
}

export function fakeAuth(options: FakeAuthOptions = {}): TrackerDeps['auth'] & { calls: AuthCall[]; accountCalls: string[] } {
  const calls: AuthCall[] = [];
  const accountCalls: string[] = [];
  const auth = {
    calls,
    accountCalls,
    getAccounts: (id: string) => {
      accountCalls.push(id);
      return Promise.resolve(options.accounts?.[id] ?? []);
    },
    getSession: (id: string, scopes: readonly string[], opts?: Record<string, unknown>) => {
      calls.push({ id, scopes, opts });
      if (opts?.silent && options.silentNone) {
        return Promise.resolve(undefined);
      }
      if (!opts?.silent && options.reject) {
        return Promise.reject(new Error('User did not consent'));
      }
      const account = (opts?.account as vscode.AuthenticationSessionAccountInformation | undefined) ?? { id: 'me', label: 'me' };
      return Promise.resolve({ id: 's', accessToken: TOKEN, account, scopes });
    }
  };
  return auth as unknown as TrackerDeps['auth'] & { calls: AuthCall[]; accountCalls: string[] };
}

export interface Route {
  status?: number;
  json?: unknown;
  headers?: Record<string, string>;
  /** Rejects like a network failure. */
  fail?: boolean;
  /** Answers after this many milliseconds. */
  delayMs?: number;
}

export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

/** Routes are keyed by `METHOD url`; a function route is evaluated per call. */
export function fakeFetch(routes: Record<string, Route | (() => Route)>): typeof fetch & { calls: FetchCall[]; routes: typeof routes } {
  const calls: FetchCall[] = [];
  const impl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({
      url,
      method,
      headers: { ...(init?.headers as Record<string, string> | undefined) },
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    });
    const entry = routes[`${method} ${url}`];
    const route = typeof entry === 'function' ? entry() : entry;
    if (route?.delayMs) {
      await new Promise(resolve => setTimeout(resolve, route.delayMs));
    }
    if (route?.fail) {
      throw new TypeError('fetch failed');
    }
    if (!route) {
      return new Response(JSON.stringify({ message: `no route ${method} ${url}` }), { status: 599 });
    }
    const status = route.status ?? 200;
    const body = status >= 300 && status < 400 ? null : JSON.stringify(route.json ?? null);
    return new Response(body, { status, headers: route.headers });
  };
  return Object.assign(impl, { calls, routes }) as unknown as typeof fetch & { calls: FetchCall[]; routes: typeof routes };
}

export function fakeShow(answer?: string): ((message: string, ...buttons: string[]) => Promise<string | undefined>) & { shown: { message: string; buttons: string[] }[] } {
  const shown: { message: string; buttons: string[] }[] = [];
  const show = (message: string, ...buttons: string[]) => {
    shown.push({ message, buttons });
    return Promise.resolve(answer && buttons.includes(answer) ? answer : undefined);
  };
  return Object.assign(show, { shown });
}

export function fakeAsk(answers: (string | undefined)[]): ((options: vscode.InputBoxOptions) => Promise<string | undefined>) & { asked: vscode.InputBoxOptions[] } {
  const asked: vscode.InputBoxOptions[] = [];
  const ask = (options: vscode.InputBoxOptions) => {
    asked.push(options);
    return Promise.resolve(answers.shift());
  };
  return Object.assign(ask, { asked });
}

export interface Project {
  root: string;
  uri(uid: string): vscode.Uri;
  dispose(): void;
}

const ITEM = 'active: true\nderived: false\nheader: \'\'\nlevel: 1.0\nlinks: []\nnormative: true\nref: \'\'\nreviewed: null\ntext: |\n  Some text.\n';

/** A temp Doorstop project (document `reqs/`, prefix REQ, items REQ-001 and REQ-002) whose `origin` is `originUrl`. */
export function makeProject(originUrl: string | undefined, options: { worktree?: boolean } = {}): Project {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'doorstop-040-'));
  fs.mkdirSync(path.join(root, 'reqs'));
  fs.writeFileSync(path.join(root, 'reqs', '.doorstop.yml'), 'settings:\n  digits: 3\n  prefix: REQ\n  sep: \'-\'\n');
  for (const uid of ['REQ-001', 'REQ-002', 'REQ-003']) {
    fs.writeFileSync(path.join(root, 'reqs', `${uid}.yml`), ITEM);
  }
  const config = `[core]\n\tbare = false\n` + (originUrl ? `[remote "origin"]\n\turl = ${originUrl}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n` : '');
  if (options.worktree) {
    const common = path.join(root, 'common.git');
    const gitDir = path.join(common, 'worktrees', 'w');
    fs.mkdirSync(gitDir, { recursive: true });
    fs.writeFileSync(path.join(common, 'config'), config);
    fs.writeFileSync(path.join(gitDir, 'commondir'), '../..\n');
    fs.writeFileSync(path.join(root, '.git'), `gitdir: ${gitDir}\n`);
  } else {
    fs.mkdirSync(path.join(root, '.git'));
    fs.writeFileSync(path.join(root, '.git', 'config'), config);
  }
  return {
    root,
    uri: uid => vscode.Uri.file(path.join(root, 'reqs', `${uid}.yml`)),
    dispose: () => fs.rmSync(root, { recursive: true, force: true })
  };
}
