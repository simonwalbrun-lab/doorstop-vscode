import * as fs from 'node:fs';

import * as vscode from 'vscode';

import {
  addComment, closeIssue, Comment, createIssue, getToken, Issue, IssueState, listComments, listIssues, resolveTarget,
  TrackerDeps, TrackerError, TrackerTarget
} from './issueTracker';
import { inDoorstopDocument, uidFromItemPath } from './itemFile';
import { withDelayedProgress } from './progress';
import { registerCommand } from './timing';

/**
 * Item comments via GitHub / GitLab issues (spec 040): every issue whose title
 * matches the naming template for an item is a native comment thread on line 0
 * of that item's file. Replies become issue comments; a new thread creates an
 * issue. Tracker access, sign-in and errors live in ./issueTracker.
 */

const SECTION = 'doorstop.issueComments';
export const CONTROLLER_ID = 'doorstop-issues';
const SIGN_IN_PROVIDERS = ['github', 'github-enterprise', 'gitlab'];

export interface IssueCommentsDeps extends TrackerDeps {
  show(message: string, ...buttons: string[]): Thenable<string | undefined>;
  ask(options: vscode.InputBoxOptions): Thenable<string | undefined>;
  exec(command: string): Thenable<unknown>;
  openExternal(uri: vscode.Uri): Thenable<boolean>;
  onDidChangeSessions: vscode.Event<vscode.AuthenticationSessionsChangeEvent>;
  /** The folder whose `.git/config` names the tracker; undefined: no comments for this file. */
  rootFor(uri: vscode.Uri): string | undefined;
}

interface Settings {
  enabled: boolean;
  template: string;
  labels: string[];
  state: IssueState;
  filterLabels: string[];
}

// shortcut: settings are read per window, not per folder; pass the item URI if multi-root folders need their own.
function settings(): Settings {
  const config = vscode.workspace.getConfiguration(SECTION);
  return {
    enabled: config.get<boolean>('enabled', true),
    template: config.get<string>('titleTemplate', '{uid}:{summary}'),
    labels: config.get<string[]>('labels', []),
    state: config.get<IssueState>('state', 'open'),
    filterLabels: config.get<string[]>('filterLabels', [])
  };
}

/** Matches the titles of an item's issues: the template with `{uid}` → the UID and `{summary}` → any text. */
export function titleMatcher(template: string, uid: string): RegExp | undefined {
  if (!template.includes('{uid}')) {
    return undefined;
  }
  const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = template.split(/(\{uid\}|\{summary\})/)
    .map(part => (part === '{uid}' ? escape(uid) : part === '{summary}' ? '.*' : escape(part)))
    .join('');
  return new RegExp(`^${pattern}$`, 's');
}

/** A Doorstop item file on disk: named like an item and inside a document folder. */
function isItemFile(uri: vscode.Uri): boolean {
  const uid = uri.scheme === 'file' ? uidFromItemPath(uri.fsPath) : undefined;
  return !!uid && !uid.startsWith('.') && inDoorstopDocument(uri.fsPath);
}

/** The item file as a Markdown code block; the fence is longer than any backtick run inside (FR-006). */
export function fenced(text: string, fsPath: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  const language = fsPath.toLowerCase().endsWith('.md') ? 'markdown' : 'yaml';
  return `${fence}${language}\n${text}${text.endsWith('\n') ? '' : '\n'}${fence}`;
}

function markdown(text: string): vscode.MarkdownString {
  // Tracker text is untrusted (FR-011): no command links, no HTML.
  const value = new vscode.MarkdownString(text);
  value.isTrusted = false;
  value.supportHtml = false;
  return value;
}

function toVsComment(comment: Comment): vscode.Comment {
  const date = new Date(comment.createdAt);
  return {
    author: { name: comment.author },
    body: markdown(comment.body),
    mode: vscode.CommentMode.Preview,
    timestamp: Number.isNaN(date.getTime()) ? undefined : date
  };
}

const BUTTONS: Partial<Record<TrackerError['cause'], string>> = {
  notSignedIn: 'Sign in',
  notAllowed: 'Allow',
  expired: 'Sign in again'
};

/** What Resend sends again (research R7); `title` is set once the create prompts were answered. */
interface Draft {
  thread: vscode.CommentThread;
  body: string;
  title?: string;
  labels?: string[];
}

interface Repo {
  target?: Promise<TrackerTarget>;
  issues?: Promise<Issue[]>;
  comments: Map<number, Promise<Comment[]>>;
}

/** Caches a promise; a rejected one is dropped so the next call tries again. */
function remember<T>(promise: Promise<T>, forget: () => void): Promise<T> {
  return promise.catch(error => {
    forget();
    throw error;
  });
}

export class IssueComments implements vscode.Disposable {
  private controller: vscode.CommentController | undefined;
  private readonly repos = new Map<string, Repo>();
  private readonly threads = new Map<string, vscode.CommentThread[]>();
  private readonly issueOf = new WeakMap<vscode.CommentThread, { root: string; issue: Issue }>();
  private readonly drafts = new WeakMap<vscode.Comment, Draft>();
  private readonly sending = new Set<vscode.Comment>();
  /** Causes already reported in this window (R8); Refresh clears it. */
  private readonly shown = new Set<string>();
  private readonly pending = new Set<Promise<void>>();
  private readonly disposables: vscode.Disposable[];

  constructor(private readonly deps: IssueCommentsDeps) {
    this.disposables = [
      vscode.workspace.onDidOpenTextDocument(document => this.track(this.load(document))),
      vscode.workspace.onDidCloseTextDocument(document => this.clear(document.uri)),
      vscode.workspace.onDidGrantWorkspaceTrust(() => this.track(this.reloadOpen())),
      // A sign-in elsewhere (e.g. GitLab: Authenticate) shows the threads without a Refresh.
      deps.onDidChangeSessions(event => {
        if (this.controller && SIGN_IN_PROVIDERS.includes(event.provider.id)) {
          this.repos.clear();
          this.shown.clear();
          this.track(this.reloadOpen());
        }
      }),
      vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration(SECTION)) {
          this.track(this.onSettings(event));
        }
      })
    ];
    this.syncEnabled();
  }

  /** Threads currently shown for `uri` (tests). */
  threadsFor(uri: vscode.Uri): vscode.CommentThread[] {
    return this.threads.get(uri.toString()) ?? [];
  }

  /** The controller while enabled (tests create a "+" thread with it). */
  get controllerForTest(): vscode.CommentController | undefined {
    return this.controller;
  }

  /** Resolves once background loads started so far (and any they start) are done (tests). */
  async idle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 20));
    while (this.pending.size) {
      await Promise.all([...this.pending]);
    }
  }

  rangesFor(document: vscode.TextDocument): vscode.Range[] {
    return this.controller && this.deps.isTrusted() && isItemFile(document.uri)
      ? [new vscode.Range(0, 0, Math.max(document.lineCount - 1, 0), 0)]
      : [];
  }

  async refresh(): Promise<void> {
    if (!this.controller) {
      return;
    }
    this.repos.clear();
    this.shown.clear();
    // Sign-in and consent come first, so no progress toast covers them (constitution VII).
    const skipped = new Set<string>();
    const roots = new Set(vscode.workspace.textDocuments.map(document => this.deps.rootFor(document.uri)));
    for (const root of roots) {
      if (!root) {
        continue;
      }
      try {
        await getToken(await this.target(root), this.deps, 'interactive');
      } catch (error) {
        skipped.add(root);
        this.track(this.report(error, false));
      }
    }
    await withDelayedProgress('Loading issue comments…', () => this.reloadOpen(skipped));
  }

  reply(reply: vscode.CommentReply): Promise<void> {
    return this.sendReply(reply.thread, reply.text);
  }

  create(reply: vscode.CommentReply): Promise<void> {
    return this.startIssue(reply.thread, reply.text);
  }

  /** Sends a "Not sent" draft again, the way it was meant to be sent (FR-010, research R7). */
  async resend(comment: vscode.Comment): Promise<void> {
    const draft = this.drafts.get(comment);
    const root = draft && this.deps.rootFor(draft.thread.uri);
    // A second click while the first send runs would post a duplicate.
    if (!this.controller || !draft || !root || this.sending.has(comment)) {
      return;
    }
    this.sending.add(comment);
    try {
      if (this.issueOf.has(draft.thread)) {
        await this.sendReply(draft.thread, draft.body, comment);
      } else if (draft.title !== undefined) {
        await this.sendIssue(draft.thread, root, draft.title, draft.labels ?? [], draft.body, comment);
      } else {
        await this.startIssue(draft.thread, draft.body, comment);
      }
    } finally {
      this.sending.delete(comment);
    }
  }

  /** Closes the issue of an open thread in the tracker (FR-013, research R11). */
  async close(thread: vscode.CommentThread): Promise<void> {
    const known = this.issueOf.get(thread);
    if (!this.controller || !known || known.issue.state === 'closed') {
      return;
    }
    const { root, issue } = known;
    try {
      const target = await this.target(root);
      const token = await getToken(target, this.deps, 'interactive');
      await withDelayedProgress('Closing issue…', () => closeIssue(target, token, issue.number, this.deps));
      issue.state = 'closed'; // the cached issue list holds the same object
      if (settings().state === 'open') {
        thread.dispose();
        this.threads.set(thread.uri.toString(), this.threadsFor(thread.uri).filter(entry => entry !== thread));
      } else {
        this.dress(thread, root, issue);
      }
    } catch (error) {
      this.track(this.report(error, true));
    }
  }

  /** Opens the issue page, only over https on the remote's host: the URL comes from the tracker (FR-016, research R12). */
  async openInBrowser(thread: vscode.CommentThread): Promise<void> {
    const known = this.issueOf.get(thread);
    if (!this.controller || !known) {
      return;
    }
    try {
      const target = await this.target(known.root);
      const host = new URL(`https://${target.host}`).hostname;
      let link: URL | undefined;
      try {
        link = new URL(known.issue.url);
      } catch {
        link = undefined;
      }
      if (link?.protocol !== 'https:' || link.hostname !== host) {
        throw new TrackerError('other', `The link of issue #${known.issue.number} does not point to ${target.host}; it was not opened.`);
      }
      await this.deps.openExternal(vscode.Uri.parse(link.href, true));
    } catch (error) {
      this.track(this.report(error, true));
    }
  }

  dispose(): void {
    this.controller?.dispose();
    this.controller = undefined;
    this.disposables.forEach(disposable => disposable.dispose());
  }

  // --- loading ------------------------------------------------------------------

  private track(work: Promise<void>): void {
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }

  private repo(root: string): Repo {
    let repo = this.repos.get(root);
    if (!repo) {
      repo = { comments: new Map() };
      this.repos.set(root, repo);
    }
    return repo;
  }

  private target(root: string): Promise<TrackerTarget> {
    const repo = this.repo(root);
    repo.target ??= remember(resolveTarget(root, this.deps), () => { repo.target = undefined; });
    return repo.target;
  }

  /** Background work: silent sign-in only; interactive sign-in happens before, outside any progress. */
  private async load(document: vscode.TextDocument): Promise<void> {
    const uid = uidFromItemPath(document.uri.fsPath);
    const root = this.deps.rootFor(document.uri);
    if (!this.controller || !uid || !root || !isItemFile(document.uri)) {
      return;
    }
    const { template, state, filterLabels } = settings();
    // An issue closed from VS Code stays in the cached list, now with state closed (research R11).
    const wanted = (issue: Issue): boolean => state === 'all' || issue.state === state;
    try {
      const matcher = titleMatcher(template, uid);
      if (!matcher) {
        throw badTemplate();
      }
      const target = await this.target(root);
      const token = await getToken(target, this.deps, 'silent');
      const repo = this.repo(root);
      repo.issues ??= remember(listIssues(target, token, state, this.deps), () => { repo.issues = undefined; });
      const matched = (await repo.issues).filter(issue =>
        wanted(issue) && matcher.test(issue.title) && (filterLabels.length === 0 || issue.labels.some(label => filterLabels.includes(label))));
      const loaded = await Promise.all(matched.map(async issue => {
        let comments = repo.comments.get(issue.number);
        if (!comments) {
          comments = remember(listComments(target, token, issue.number, this.deps), () => repo.comments.delete(issue.number));
          repo.comments.set(issue.number, comments);
        }
        return { issue, comments: await comments };
      }));
      this.render(document.uri, root, loaded);
    } catch (error) {
      // Not awaited: an unanswered message must not hold up other files or a progress toast.
      this.track(this.report(error, false));
    }
  }

  private async reloadOpen(skipped: ReadonlySet<string> = new Set()): Promise<void> {
    for (const document of vscode.workspace.textDocuments) {
      const root = this.deps.rootFor(document.uri);
      if (root && !skipped.has(root)) {
        await this.load(document);
      }
    }
  }

  private async sendReply(thread: vscode.CommentThread, body: string, draft?: vscode.Comment): Promise<void> {
    const known = this.issueOf.get(thread);
    if (!this.controller || !known) {
      return;
    }
    const { root, issue } = known;
    try {
      const target = await this.target(root);
      const token = await getToken(target, this.deps, 'interactive');
      const comment = await withDelayedProgress('Sending comment…', () => addComment(target, token, issue.number, body, this.deps));
      // A Refresh during the send may have moved the draft to a rebuilt thread (render()).
      const home = (draft && this.drafts.get(draft)?.thread) ?? thread;
      home.comments = [...home.comments.filter(entry => entry !== draft), toVsComment(comment)];
      if (draft) {
        this.drafts.delete(draft);
      }
      const repo = this.repo(root);
      const cached = repo.comments.get(issue.number);
      if (cached) {
        repo.comments.set(issue.number, cached.then(list => [...list, comment]));
      }
    } catch (error) {
      this.keepDraft(thread, body, draft);
      this.track(this.report(error, true));
    }
  }

  /** Asks for the summary (if the template has one) and the labels, then creates the issue. */
  private async startIssue(thread: vscode.CommentThread, body: string, draft?: vscode.Comment): Promise<void> {
    const root = this.deps.rootFor(thread.uri);
    const uid = uidFromItemPath(thread.uri.fsPath);
    if (!this.controller || !root || !uid || !isItemFile(thread.uri)) {
      return;
    }
    const { template, labels } = settings();
    if (!template.includes('{uid}')) {
      this.keepDraft(thread, body, draft);
      this.track(this.report(badTemplate(), true));
      return;
    }
    let summary = '';
    if (template.includes('{summary}')) {
      const answer = await this.deps.ask({ prompt: 'Issue summary', ignoreFocusOut: true });
      if (answer === undefined) {
        this.keepDraft(thread, body, draft);
        return;
      }
      summary = answer;
    }
    // The configured labels are defaults: the user may change or remove them (FR-007).
    const labelAnswer = await this.deps.ask({ prompt: 'Labels (comma-separated)', value: labels.join(', '), ignoreFocusOut: true });
    if (labelAnswer === undefined) {
      this.keepDraft(thread, body, draft);
      return;
    }
    const chosen = labelAnswer.split(',').map(label => label.trim()).filter(Boolean);
    const title = template.split('{uid}').join(uid).split('{summary}').join(summary);
    await this.sendIssue(thread, root, title, chosen, body, draft);
  }

  private async sendIssue(
    thread: vscode.CommentThread, root: string, title: string, labels: string[], body: string, draft?: vscode.Comment
  ): Promise<void> {
    try {
      const target = await this.target(root);
      const token = await getToken(target, this.deps, 'interactive');
      const item = fenced(await this.deps.readFile(thread.uri.fsPath), thread.uri.fsPath);
      const issue = await withDelayedProgress('Creating issue…', () => createIssue(target, token, title, item, labels, this.deps));
      thread.comments = [toVsComment({ author: issue.author, body: issue.body, createdAt: issue.createdAt })];
      this.dress(thread, root, issue);
      const repo = this.repo(root);
      repo.issues = repo.issues?.then(list => [...list, issue]);
      repo.comments.set(issue.number, Promise.resolve([]));
      this.threads.set(thread.uri.toString(), [...this.threadsFor(thread.uri), thread]);
    } catch (error) {
      this.keepDraft(thread, body, draft, title, labels);
      this.track(this.report(error, true));
      return;
    }
    // The typed text is the first comment (FR-006). The old draft left with the comments above,
    // so a failure here keeps the text as a new reply draft and Resend creates no second issue.
    await this.sendReply(thread, body);
  }

  private render(uri: vscode.Uri, root: string, loaded: { issue: Issue; comments: Comment[] }[]): void {
    if (!this.controller) {
      return;
    }
    // "Not sent" drafts move to the rebuilt thread of their issue, so a reload keeps typed text (FR-010).
    const kept = new Map<number, vscode.Comment[]>();
    for (const old of this.threadsFor(uri)) {
      const number = this.issueOf.get(old)?.issue.number;
      if (number !== undefined) {
        kept.set(number, old.comments.filter(comment => this.drafts.has(comment)));
      }
    }
    this.clear(uri);
    this.threads.set(uri.toString(), loaded.map(({ issue, comments }) => {
      const drafts = kept.get(issue.number) ?? [];
      const thread = this.controller!.createCommentThread(uri, new vscode.Range(0, 0, 0, 0), [
        toVsComment({ author: issue.author, body: issue.body, createdAt: issue.createdAt }),
        ...comments.map(toVsComment),
        ...drafts
      ]);
      drafts.forEach(comment => { this.drafts.get(comment)!.thread = thread; });
      this.dress(thread, root, issue);
      return thread;
    }));
  }

  private dress(thread: vscode.CommentThread, root: string, issue: Issue): void {
    thread.label = `${issue.title} #${issue.number}`;
    thread.contextValue = `issue.${issue.state}`;
    thread.canReply = true;
    // Display only: closing goes through Close Issue, reopening through the tracker (FR-013).
    thread.state = issue.state === 'closed' ? vscode.CommentThreadState.Resolved : vscode.CommentThreadState.Unresolved;
    thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
    this.issueOf.set(thread, { root, issue });
  }

  private clear(uri: vscode.Uri): void {
    this.threads.get(uri.toString())?.forEach(thread => thread.dispose());
    this.threads.delete(uri.toString());
  }

  /**
   * The typed text stays in the thread as "Not sent" with a Resend button (FR-010, research R7).
   * A draft being resent stays the same entry; it only learns the title and labels once chosen.
   */
  private keepDraft(thread: vscode.CommentThread, body: string, existing?: vscode.Comment, title?: string, labels?: string[]): void {
    const known = existing && this.drafts.get(existing);
    if (known) {
      if (title !== undefined) {
        Object.assign(known, { title, labels });
      }
      return;
    }
    const comment: vscode.Comment = {
      author: { name: 'You' },
      body,
      mode: vscode.CommentMode.Preview,
      label: 'Not sent',
      contextValue: 'draft'
    };
    this.drafts.set(comment, { thread, body, title, labels });
    thread.comments = [...thread.comments, comment];
  }

  // --- settings and messages ----------------------------------------------------

  private syncEnabled(): void {
    const enabled = settings().enabled;
    if (enabled && !this.controller) {
      this.controller = vscode.comments.createCommentController(CONTROLLER_ID, 'Doorstop Issues');
      this.controller.commentingRangeProvider = { provideCommentingRanges: document => this.rangesFor(document) };
      this.track(this.reloadOpen());
    } else if (!enabled && this.controller) {
      this.controller.dispose();
      this.controller = undefined;
      this.threads.clear();
      this.repos.clear();
      this.shown.clear();
    }
  }

  private async onSettings(event: vscode.ConfigurationChangeEvent): Promise<void> {
    if (event.affectsConfiguration(`${SECTION}.enabled`)) {
      // syncEnabled() already reloads (or clears) the open item files.
      this.syncEnabled();
      return;
    }
    if (!this.controller) {
      return;
    }
    if (event.affectsConfiguration(`${SECTION}.state`) || event.affectsConfiguration(`${SECTION}.titleTemplate`)) {
      for (const repo of this.repos.values()) {
        repo.issues = undefined;
        repo.comments.clear();
      }
      this.shown.delete('badTemplate');
    }
    // filterLabels alone re-filters the cached issues.
    await this.reloadOpen();
  }

  /** Background causes once per window; user actions (`always`) every time. */
  private async report(error: unknown, always: boolean): Promise<void> {
    const failure = error instanceof TrackerError
      ? error
      : new TrackerError('other', error instanceof Error ? error.message : String(error));
    if (!always) {
      if (this.shown.has(failure.cause)) {
        return;
      }
      this.shown.add(failure.cause);
    }
    const button = BUTTONS[failure.cause];
    const choice = await this.deps.show(failure.message, ...(button ? [button] : []));
    const target = failure.target;
    if (!choice || !target) {
      return;
    }
    // GitLab Workflow signs in only through its own command (research R3).
    if (target.authProvider === 'gitlab' && choice !== 'Allow') {
      await this.deps.exec('gl.authenticate');
      return;
    }
    try {
      await getToken(target, this.deps, choice === 'Sign in again' ? 'force' : 'interactive');
      // The shown set stays: a still-failing silent session must not prompt again in a loop.
      await this.reloadOpen();
    } catch (retry) {
      await this.report(retry, true);
    }
  }
}

function badTemplate(): TrackerError {
  return new TrackerError('badTemplate', '`doorstop.issueComments.titleTemplate` must contain `{uid}`.');
}

function enterpriseUris(): string[] {
  const config = vscode.workspace.getConfiguration('github-enterprise');
  const uris = config.inspect<string[]>('uris');
  if (uris && (uris.globalValue !== undefined || uris.workspaceValue !== undefined || uris.workspaceFolderValue !== undefined)) {
    return config.get<string[]>('uris') ?? [];
  }
  const uri = config.get<string>('uri');
  return uri ? [uri] : [];
}

export function productionDeps(): IssueCommentsDeps {
  return {
    auth: vscode.authentication,
    fetch: (input, init) => fetch(input, init),
    isTrusted: () => vscode.workspace.isTrusted,
    readFile: file => fs.promises.readFile(file, 'utf8'),
    hasExtension: id => !!vscode.extensions.getExtension(id),
    enterpriseUris,
    show: (message, ...buttons) => vscode.window.showWarningMessage(message, ...buttons),
    ask: options => vscode.window.showInputBox(options),
    exec: command => vscode.commands.executeCommand(command),
    openExternal: uri => vscode.env.openExternal(uri),
    onDidChangeSessions: vscode.authentication.onDidChangeSessions,
    rootFor: uri => vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath
  };
}

/** Registered synchronously in activate(); loading starts on the first item file, never during activation. */
export function registerIssueComments(context: vscode.ExtensionContext): IssueComments {
  const comments = new IssueComments(productionDeps());
  context.subscriptions.push(
    comments,
    registerCommand('doorstop.issueComments.refresh', () => comments.refresh()),
    registerCommand('doorstop.issueComments.reply', (reply: vscode.CommentReply) => comments.reply(reply)),
    registerCommand('doorstop.issueComments.create', (reply: vscode.CommentReply) => comments.create(reply)),
    registerCommand('doorstop.issueComments.resend', (comment: vscode.Comment) => comments.resend(comment)),
    registerCommand('doorstop.issueComments.close', (thread: vscode.CommentThread) => comments.close(thread)),
    registerCommand('doorstop.issueComments.openInBrowser', (thread: vscode.CommentThread) => comments.openInBrowser(thread))
  );
  return comments;
}
