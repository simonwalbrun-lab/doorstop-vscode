import * as path from 'node:path';

import type * as vscode from 'vscode';

/**
 * Issue-tracker access for item comments (spec 040): finds GitHub / GitLab from
 * the `origin` remote, gets a VS Code sign-in session and talks REST with the
 * built-in `fetch`. Every side effect comes in through `TrackerDeps`, so tests
 * run without network or sign-in. A token is only a parameter: never stored,
 * never logged, and sent only to the API origin of its session's host.
 * Design: specs/040-issue-comments/research.md R2, R3, R8; contracts/tracker-api.md.
 */

export const GITLAB_EXTENSION = 'gitlab.gitlab-workflow';
const TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;

export interface TrackerTarget {
  kind: 'github' | 'gitlab';
  authProvider: 'github' | 'github-enterprise' | 'gitlab';
  scopes: string[];
  host: string;
  /** `owner/repo` or `group/sub/repo`. */
  project: string;
  /** The only origin a token is sent to. */
  apiBase: string;
  account?: vscode.AuthenticationSessionAccountInformation;
}

export interface Issue {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  labels: string[];
  author: string;
  createdAt: string;
  /** The issue's web page as the tracker reports it; untrusted, checked before opening (research R12). */
  url: string;
}

export interface Comment {
  author: string;
  body: string;
  createdAt: string;
}

export type IssueState = 'open' | 'closed' | 'all';

export interface TrackerDeps {
  auth: Pick<typeof vscode.authentication, 'getAccounts' | 'getSession'>;
  fetch: typeof fetch;
  isTrusted(): boolean;
  readFile(file: string): Promise<string>;
  hasExtension(id: string): boolean;
  /** VS Code's GitHub Enterprise hosts: `github-enterprise.uris`, else `[github-enterprise.uri]`. */
  enterpriseUris(): string[];
}

export type TrackerCause =
  | 'untrusted' | 'noRemote' | 'unknownHost' | 'gitlabMissing' | 'notSignedIn' | 'notAllowed' | 'denied'
  | 'expired' | 'rateLimit' | 'noPermission' | 'projectMissing' | 'issueGone' | 'issuesOff' | 'crossOrigin'
  | 'offline' | 'badTemplate' | 'other';

/** One row of research R8: the message names the cause and the way out. */
export class TrackerError extends Error {
  constructor(readonly cause: TrackerCause, message: string, readonly target?: TrackerTarget) {
    super(message);
  }
}

// --- remote -------------------------------------------------------------------

/** `origin`'s URL from the git config file; follows a worktree/submodule `.git` file. */
export async function readOriginUrl(root: string, deps: Pick<TrackerDeps, 'readFile'>): Promise<string | undefined> {
  // shortcut: only origin, no [include]/includeIf; upgrade if users need other remotes.
  const read = (file: string): Promise<string | undefined> => deps.readFile(file).catch(() => undefined);
  const dotGit = path.join(root, '.git');
  let config = await read(path.join(dotGit, 'config'));
  if (config === undefined) {
    const pointer = /^gitdir:\s*(.+)$/m.exec((await read(dotGit)) ?? '');
    if (!pointer) {
      return undefined;
    }
    const gitDir = path.resolve(root, pointer[1].trim());
    const common = await read(path.join(gitDir, 'commondir'));
    config = await read(path.join(common ? path.resolve(gitDir, common.trim()) : gitDir, 'config'));
  }
  let inOrigin = false;
  for (const raw of (config ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    const section = /^\[\s*([^\]\s"]+)(?:\s+"([^"]*)")?\s*\]$/.exec(line);
    if (section) {
      inOrigin = section[1].toLowerCase() === 'remote' && section[2] === 'origin';
    } else if (inOrigin) {
      const url = /^url\s*=\s*(.+)$/i.exec(line);
      if (url) {
        return url[1].trim().replace(/^"(.*)"$/, '$1');
      }
    }
  }
  return undefined;
}

/** `https://host/path(.git)`, `ssh://git@host:port/path` or `git@host:path` → host and project. */
export function parseRemote(url: string): { host: string; project: string } | undefined {
  const text = url.trim();
  let host: string;
  let pathname: string;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      const parsed = new URL(text);
      host = parsed.hostname;
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      return undefined;
    }
  } else {
    // scp-like `[user@]host:path`; a one-letter "host" is a Windows drive.
    const scp = /^(?:[^@/\s]+@)?([^:/\s]{2,}):(?!\/\/)(.+)$/.exec(text);
    if (!scp) {
      return undefined;
    }
    host = scp[1];
    pathname = scp[2];
  }
  const project = pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  return host && project.includes('/') ? { host: host.toLowerCase(), project } : undefined;
}

// --- provider and account (research R3) -----------------------------------------

function toUrl(text: string): URL | undefined {
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return undefined;
  }
}

/** The URL at the end of an account label `"<name> - <host or URL>"`. */
function labelUrl(label: string): URL | undefined {
  const at = label.lastIndexOf(' - ');
  return at < 0 ? undefined : toUrl(label.slice(at + 3).trim());
}

const baseOf = (url: URL): string => `${url.origin}${url.pathname.replace(/\/+$/, '')}`;

function hostAccount(
  accounts: readonly vscode.AuthenticationSessionAccountInformation[],
  host: string
): vscode.AuthenticationSessionAccountInformation | undefined {
  return accounts.find(account => labelUrl(account.label)?.hostname.toLowerCase() === host);
}

export async function resolveTarget(root: string, deps: TrackerDeps): Promise<TrackerTarget> {
  if (!deps.isTrusted()) {
    throw new TrackerError('untrusted', 'Issue comments need a trusted workspace.');
  }
  const url = await readOriginUrl(root, deps);
  const remote = url ? parseRemote(url) : undefined;
  if (!remote) {
    throw new TrackerError('noRemote', 'No GitHub or GitLab remote `origin` found; issue comments are off for this folder.');
  }
  const { host, project } = remote;
  if (host === 'github.com') {
    return { kind: 'github', authProvider: 'github', scopes: ['repo'], host, project, apiBase: 'https://api.github.com', account: undefined };
  }
  const configured = deps.enterpriseUris().map(toUrl).filter((entry): entry is URL => !!entry);
  const enterprise = configured.find(entry => entry.hostname.toLowerCase() === host);
  if (enterprise) {
    const accounts = await deps.auth.getAccounts('github-enterprise');
    // Before VS Code 1.141 there is one host and its labels carry no " - host" suffix.
    const legacy = configured.length === 1 && accounts.every(account => !account.label.includes(' - ')) ? accounts[0] : undefined;
    return {
      kind: 'github', authProvider: 'github-enterprise', scopes: ['repo'], host, project,
      apiBase: host.endsWith('.ghe.com') ? `https://api.${host}` : `${baseOf(enterprise)}/api/v3`,
      account: hostAccount(accounts, host) ?? legacy
    };
  }
  const hasGitLab = deps.hasExtension(GITLAB_EXTENSION);
  if (host === 'gitlab.com' && !hasGitLab) {
    throw new TrackerError('gitlabMissing', `GitLab needs the GitLab Workflow extension (${GITLAB_EXTENSION}). Install it and sign in.`);
  }
  if (hasGitLab) {
    const account = hostAccount(await deps.auth.getAccounts('gitlab'), host);
    const instance = account ? labelUrl(account.label) : undefined;
    if (instance || host === 'gitlab.com') {
      return {
        kind: 'gitlab', authProvider: 'gitlab', scopes: ['api'], host, project,
        apiBase: `${instance ? baseOf(instance) : 'https://gitlab.com'}/api/v4`, account
      };
    }
  }
  throw new TrackerError('unknownHost',
    `${host} is not set up for sign-in. For GitHub Enterprise add \`https://${host}\` to \`github-enterprise.uris\`; ` +
    'for GitLab sign in to it with GitLab Workflow (GitLab: Authenticate).');
}

// --- sessions -----------------------------------------------------------------

export type TokenMode = 'silent' | 'interactive' | 'force';

/** Silent for background loads; interactive (sign-in / consent) for user actions; force after a 401. */
export async function getToken(target: TrackerTarget, deps: Pick<TrackerDeps, 'auth'>, mode: TokenMode): Promise<string> {
  const { authProvider, scopes, account, host } = target;
  const base = account ? { account } : {};
  if (mode === 'silent') {
    const session = await deps.auth.getSession(authProvider, scopes, { ...base, silent: true }).then(found => found, () => undefined);
    if (!session) {
      throw account
        ? new TrackerError('notAllowed', `Allow Doorstop to use your ${host} sign-in.`, target)
        : new TrackerError('notSignedIn', `Sign in to ${host} to see issue comments.`, target);
    }
    return session.accessToken;
  }
  // GitLab Workflow refuses to create sessions for other extensions; sign-in is its own command.
  if (authProvider === 'gitlab' && !account) {
    throw new TrackerError('notSignedIn', `Sign in to ${host} to see issue comments.`, target);
  }
  try {
    const session = mode === 'force'
      ? await deps.auth.getSession(authProvider, scopes, { ...base, forceNewSession: true })
      : await deps.auth.getSession(authProvider, scopes, { ...base, createIfNone: true });
    return session.accessToken;
  } catch {
    throw new TrackerError('denied',
      `Access to the ${host} sign-in was denied. Run Doorstop: Refresh Issue Comments to be asked again.`, target);
  }
}

// --- REST ---------------------------------------------------------------------

export interface RequestOptions {
  body?: unknown;
  /** A list call: pages are followed; a 404 means the project, not an issue. */
  list?: 'issues' | 'comments';
  issue?: number;
}

/** One REST call, or all pages of a list. Redirects and pages stay on the API origin. */
export async function request(
  target: TrackerTarget,
  token: string,
  deps: Pick<TrackerDeps, 'fetch'>,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT',
  apiPath: string,
  options: RequestOptions = {}
): Promise<unknown> {
  const origin = new URL(target.apiBase).origin;
  const headers: Record<string, string> = target.kind === 'github'
    ? { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    : { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const fail = (cause: TrackerCause, message: string): TrackerError => new TrackerError(cause, message, target);
  const leftOrigin = (): TrackerError => fail('crossOrigin', `${target.host} redirected to another host; the request was stopped.`);

  const send = async (start: string): Promise<{ response: Response; url: string }> => {
    let url = start;
    for (let hops = 0; ; hops++) {
      let response: Response;
      try {
        response = await deps.fetch(url, {
          method,
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS)
        });
      } catch {
        throw fail('offline', `Can't reach ${target.host}. Check the connection, then refresh.`);
      }
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        const next = new URL(location, url);
        if (hops >= MAX_REDIRECTS || next.origin !== origin) {
          throw leftOrigin();
        }
        url = next.href;
        continue;
      }
      if (!response.ok) {
        throw await statusError(response);
      }
      return { response, url };
    }
  };

  const statusError = async (response: Response): Promise<TrackerError> => {
    const status = response.status;
    const json = await response.json().catch(() => undefined) as { message?: unknown; error?: unknown } | null | undefined;
    const detail = String(json?.message ?? json?.error ?? '');
    const rateLimited = status === 429 || (status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')));
    if (status === 401) {
      return fail('expired', `Your ${target.host} sign-in is no longer valid.`);
    }
    if (rateLimited) {
      return fail('rateLimit', `${target.host} rate limit reached. Try again in a few minutes.`);
    }
    if (status === 410 && options.list === 'issues') {
      return fail('issuesOff', `Issues are turned off for ${target.project}.`);
    }
    if (status === 403 && /disabled/i.test(detail)) {
      return fail('issuesOff', `Issues are turned off for ${target.project}.`);
    }
    if (status === 403) {
      return fail('noPermission', `Your account can't read or comment on ${target.project}.`);
    }
    if (status === 404 && options.list === 'issues') {
      return fail('projectMissing', `Project ${target.project} not found on ${target.host}, or your sign-in has no access to it.`);
    }
    if (status === 404 || status === 410) {
      return fail('issueGone', `Issue #${options.issue ?? '?'} no longer exists. Refresh to update the threads.`);
    }
    return fail('other', `${target.host} answered ${status}${detail ? `: ${detail}` : ''}`);
  };

  let { response, url } = await send(`${target.apiBase}${apiPath}`);
  if (!options.list) {
    return response.json().catch(() => undefined);
  }
  const items: unknown[] = [];
  for (;;) {
    const page = await response.json().catch(() => []);
    items.push(...(Array.isArray(page) ? page : []));
    const next = /<([^>]+)>\s*;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1];
    if (!next) {
      return items;
    }
    const nextUrl = new URL(next, url);
    if (nextUrl.origin !== origin) {
      throw leftOrigin();
    }
    ({ response, url } = await send(nextUrl.href));
  }
}

// --- endpoints and mapping (contracts/tracker-api.md, data-model.md) ------------

type Json = Record<string, unknown>;
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const projectPath = (target: TrackerTarget): string =>
  target.kind === 'github' ? `/repos/${target.project}` : `/projects/${encodeURIComponent(target.project)}`;

function toIssue(target: TrackerTarget, raw: Json): Issue {
  const github = target.kind === 'github';
  const labels = (raw.labels as unknown[] | undefined) ?? [];
  return {
    number: Number(github ? raw.number : raw.iid),
    title: str(raw.title),
    body: str(github ? raw.body : raw.description),
    state: raw.state === 'closed' ? 'closed' : 'open',
    labels: labels.map(label => (typeof label === 'string' ? label : str((label as Json).name))),
    author: str(((github ? raw.user : raw.author) as Json | undefined)?.[github ? 'login' : 'username']),
    createdAt: str(raw.created_at),
    url: str(github ? raw.html_url : raw.web_url)
  };
}

function toComment(target: TrackerTarget, raw: Json): Comment {
  const github = target.kind === 'github';
  return {
    author: str(((github ? raw.user : raw.author) as Json | undefined)?.[github ? 'login' : 'username']),
    body: str(raw.body),
    createdAt: str(raw.created_at)
  };
}

export async function listIssues(target: TrackerTarget, token: string, state: IssueState, deps: Pick<TrackerDeps, 'fetch'>): Promise<Issue[]> {
  const query = target.kind === 'github'
    ? `?state=${state}&per_page=100`
    : `?per_page=100${state === 'all' ? '' : `&state=${state === 'open' ? 'opened' : 'closed'}`}`;
  const raw = await request(target, token, deps, 'GET', `${projectPath(target)}/issues${query}`, { list: 'issues' }) as Json[];
  return raw.filter(entry => !('pull_request' in entry)).map(entry => toIssue(target, entry));
}

export async function listComments(target: TrackerTarget, token: string, issue: number, deps: Pick<TrackerDeps, 'fetch'>): Promise<Comment[]> {
  const suffix = target.kind === 'github' ? `/issues/${issue}/comments?per_page=100` : `/issues/${issue}/notes?sort=asc&per_page=100`;
  const raw = await request(target, token, deps, 'GET', `${projectPath(target)}${suffix}`, { list: 'comments', issue }) as Json[];
  return raw.filter(entry => entry.system !== true).map(entry => toComment(target, entry));
}

export async function addComment(target: TrackerTarget, token: string, issue: number, text: string, deps: Pick<TrackerDeps, 'fetch'>): Promise<Comment> {
  const suffix = target.kind === 'github' ? `/issues/${issue}/comments` : `/issues/${issue}/notes`;
  return toComment(target, await request(target, token, deps, 'POST', `${projectPath(target)}${suffix}`, { body: { body: text }, issue }) as Json);
}

export async function createIssue(
  target: TrackerTarget, token: string, title: string, body: string, labels: string[], deps: Pick<TrackerDeps, 'fetch'>
): Promise<Issue> {
  const payload = target.kind === 'github'
    ? { title, body, labels }
    : { title, description: body, labels: labels.join(',') };
  return toIssue(target, await request(target, token, deps, 'POST', `${projectPath(target)}/issues`, { body: payload }) as Json);
}

export async function closeIssue(target: TrackerTarget, token: string, issue: number, deps: Pick<TrackerDeps, 'fetch'>): Promise<Issue> {
  const [method, body] = target.kind === 'github'
    ? ['PATCH', { state: 'closed' }] as const
    : ['PUT', { state_event: 'close' }] as const;
  return toIssue(target, await request(target, token, deps, method, `${projectPath(target)}/issues/${issue}`, { body, issue }) as Json);
}
