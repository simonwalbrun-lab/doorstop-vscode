import * as assert from 'assert';
import * as fs from 'node:fs';
import * as path from 'node:path';

import * as vscode from 'vscode';

import { fenced, IssueComments, IssueCommentsDeps, titleMatcher } from '../issueComments';
import { setProgressForTest } from '../progress';
import { fakeAsk, fakeAuth, fakeFetch, fakeShow, makeProject, Project, Route, TOKEN } from './issueFakes';

// Spec 040: comment threads in item files, fed by a fake sign-in and a fake
// fetch on a temp Doorstop project. No workspace, no network, no child process.

const GH = 'https://api.github.com/repos/acme/reqs/issues';
const GL = 'https://gitlab.example.org/api/v4/projects/grp%2Fsub%2Frepo/issues';
const GL_ORIGIN = 'https://gitlab.example.org/grp/sub/repo.git';
const GL_ACCOUNTS = { gitlab: [{ id: 'u', label: 'u - https://gitlab.example.org' }] };
const SETTINGS = ['enabled', 'titleTemplate', 'labels', 'state', 'filterLabels'];

function ghIssue(number: number, title: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    number, title, body: `body ${number}`, state: 'open', labels: [], user: { login: 'octo' },
    created_at: '2026-01-01T00:00:00Z', html_url: `https://github.com/acme/reqs/issues/${number}`, ...extra
  };
}
const ghComment = (body: string, login = 'ann', day = 2): Record<string, unknown> =>
  ({ body, user: { login }, created_at: `2026-01-0${day}T00:00:00Z` });

interface RigOptions {
  origin?: string;
  routes?: Record<string, Route | (() => Route)>;
  auth?: ReturnType<typeof fakeAuth>;
  show?: ReturnType<typeof fakeShow>;
  ask?: ReturnType<typeof fakeAsk>;
  trusted?: boolean;
  hasExtension?: boolean;
}

interface Rig {
  project: Project;
  fetch: ReturnType<typeof fakeFetch>;
  auth: ReturnType<typeof fakeAuth>;
  show: ReturnType<typeof fakeShow>;
  ask: ReturnType<typeof fakeAsk>;
  exec: string[];
  opened: vscode.Uri[];
  handle: IssueComments;
  sessions: vscode.EventEmitter<vscode.AuthenticationSessionsChangeEvent>;
  open(uid: string): Promise<vscode.TextDocument>;
  threads(uid: string): vscode.CommentThread[];
  gets(url: string): number;
}

const rigs: Rig[] = [];

function rig(options: RigOptions = {}): Rig {
  const project = makeProject(options.origin ?? 'https://github.com/acme/reqs.git');
  const fetch = fakeFetch(options.routes ?? {});
  const auth = options.auth ?? fakeAuth({ accounts: GL_ACCOUNTS });
  const show = options.show ?? fakeShow();
  const ask = options.ask ?? fakeAsk([]);
  const exec: string[] = [];
  const opened: vscode.Uri[] = [];
  const sessions = new vscode.EventEmitter<vscode.AuthenticationSessionsChangeEvent>();
  const deps: IssueCommentsDeps = {
    onDidChangeSessions: sessions.event,
    auth, fetch, show, ask,
    isTrusted: () => options.trusted ?? true,
    readFile: file => fs.promises.readFile(file, 'utf8'),
    hasExtension: () => options.hasExtension ?? true,
    enterpriseUris: () => [],
    exec: command => { exec.push(command); return Promise.resolve(); },
    openExternal: uri => { opened.push(uri); return Promise.resolve(true); },
    // path.relative: Uri.fsPath lowercases the Windows drive letter, so no startsWith.
    rootFor: uri => (path.relative(project.root, uri.fsPath).startsWith('..') ? undefined : project.root)
  };
  const handle = new IssueComments(deps);
  const created: Rig = {
    project, fetch, auth, show, ask, exec, opened, handle, sessions,
    open: async uid => {
      const document = await vscode.workspace.openTextDocument(project.uri(uid));
      await handle.idle();
      return document;
    },
    threads: uid => handle.threadsFor(project.uri(uid)),
    gets: url => fetch.calls.filter(call => call.method === 'GET' && call.url === url).length
  };
  rigs.push(created);
  return created;
}

async function set(key: string, value: unknown): Promise<void> {
  await vscode.workspace.getConfiguration('doorstop.issueComments').update(key, value, vscode.ConfigurationTarget.Global);
}

const bodyText = (comment: vscode.Comment): string => (typeof comment.body === 'string' ? comment.body : comment.body.value);
const reply = (thread: vscode.CommentThread, text: string): vscode.CommentReply => ({ thread, text });
/** What a new issue's text must be: the saved item file in a yaml fence (FR-006). */
const itemText = (test: Rig, uid: string): string => '```yaml\n' + fs.readFileSync(test.project.uri(uid).fsPath, 'utf8') + '```';
const posts = (test: Rig): unknown[] => test.fetch.calls.filter(call => call.method === 'POST').map(call => [call.url, call.body]);

/** A github.com project where REQ-001 has issue #1 with two comments. */
function oneIssue(options: RigOptions = {}): Rig {
  return rig({
    ...options,
    routes: {
      [`GET ${GH}?state=open&per_page=100`]: { json: [ghIssue(1, 'REQ-001: wording'), ghIssue(5, 'REQ-999: elsewhere')] },
      [`GET ${GH}/1/comments?per_page=100`]: { json: [ghComment('first', 'ann', 2), ghComment('second', 'bob', 3)] },
      [`GET ${GH}/5/comments?per_page=100`]: { json: [] },
      ...options.routes
    }
  });
}

suite('Issue comments (040)', () => {
  teardown(async () => {
    while (rigs.length) {
      const done = rigs.pop()!;
      done.handle.dispose();
      done.project.dispose();
    }
    setProgressForTest(undefined);
    for (const key of SETTINGS) {
      await set(key, undefined);
    }
  });

  suite('US1 - see comments', () => {
    // Spec 040 FR-003
    test('the naming template matches exactly the issues of one item', () => {
      const matcher = titleMatcher('{uid}:{summary}', 'REQ-001')!;
      assert.ok(matcher.test('REQ-001: x'));
      assert.ok(matcher.test('REQ-001: '));
      assert.ok(!matcher.test('REQ-0012: x'));
      assert.ok(!matcher.test('xREQ-001: y'));
      const review = titleMatcher('Review {uid}', 'REQ-001')!;
      assert.ok(review.test('Review REQ-001'));
      assert.ok(!review.test('Review REQ-001 again'));
      const literal = titleMatcher('[{uid}] (x)', 'REQ-001')!;
      assert.ok(literal.test('[REQ-001] (x)'));
      assert.ok(!literal.test('REQ-001 x'));
      assert.strictEqual(titleMatcher('Review', 'REQ-001'), undefined);
    });

    // Spec 040 FR-003
    test('a template without {uid} is reported once and shows nothing', async () => {
      await set('titleTemplate', 'Review');
      const test = oneIssue();
      await test.open('REQ-001');
      await test.open('REQ-002');
      assert.deepStrictEqual(test.show.shown.map(entry => entry.message), ['`doorstop.issueComments.titleTemplate` must contain `{uid}`.']);
      assert.strictEqual(test.fetch.calls.length, 0);
      assert.strictEqual(test.threads('REQ-001').length, 0);
    });

    // Spec 040 FR-001, FR-004
    test('an item file shows its issue as a thread: text first, comments oldest first', async () => {
      const test = oneIssue();
      await test.open('REQ-001');
      const [thread, ...others] = test.threads('REQ-001');
      assert.strictEqual(others.length, 0);
      assert.strictEqual(thread.range?.start.line, 0);
      assert.strictEqual(thread.label, 'REQ-001: wording #1');
      assert.deepStrictEqual(thread.comments.map(bodyText), ['body 1', 'first', 'second']);
      assert.deepStrictEqual(thread.comments.map(comment => comment.author.name), ['octo', 'ann', 'bob']);
      assert.ok(thread.comments.every(comment => comment.timestamp instanceof Date));
      assert.strictEqual(thread.state, vscode.CommentThreadState.Unresolved);

      await test.open('REQ-002');
      assert.strictEqual(test.threads('REQ-002').length, 0);
      assert.strictEqual(test.gets(`${GH}?state=open&per_page=100`), 1, 'the issue list is cached');
      assert.ok(test.fetch.calls.every(call => call.headers.Authorization === `Bearer ${TOKEN}` && call.url.startsWith('https://api.github.com/')));
    });

    // Spec 040 FR-001
    test('a file outside any document gets no thread and costs no request', async () => {
      const test = oneIssue();
      const loose = path.join(test.project.root, 'loose', 'REQ-001.yml');
      fs.mkdirSync(path.dirname(loose));
      fs.writeFileSync(loose, 'text: x\n');
      await vscode.workspace.openTextDocument(loose);
      await test.handle.idle();
      assert.strictEqual(test.handle.threadsFor(vscode.Uri.file(loose)).length, 0);
      assert.strictEqual(test.fetch.calls.length, 0);
    });

    // Spec 040 FR-014
    test('several issues for one item are several threads', async () => {
      const test = rig({ routes: {
        [`GET ${GH}?state=open&per_page=100`]: { json: [ghIssue(1, 'REQ-001: a'), ghIssue(2, 'REQ-001: b')] },
        [`GET ${GH}/1/comments?per_page=100`]: { json: [] },
        [`GET ${GH}/2/comments?per_page=100`]: { json: [] }
      } });
      await test.open('REQ-001');
      assert.deepStrictEqual(test.threads('REQ-001').map(thread => thread.label), ['REQ-001: a #1', 'REQ-001: b #2']);
    });

    // Spec 040 FR-002, FR-010
    test('untrusted workspace: one message, no sign-in, no request', async () => {
      const test = oneIssue({ trusted: false });
      await test.open('REQ-001');
      await test.open('REQ-002');
      assert.deepStrictEqual(test.show.shown.map(entry => entry.message), ['Issue comments need a trusted workspace.']);
      assert.strictEqual(test.auth.calls.length + test.auth.accountCalls.length + test.fetch.calls.length, 0);
    });

    // Spec 040 FR-002, FR-010
    test('not signed in: Sign in asks for the session, nothing is fetched before', async () => {
      const auth = fakeAuth({ silentNone: true });
      const test = oneIssue({ auth, show: fakeShow('Sign in') });
      await test.open('REQ-001');
      assert.deepStrictEqual(test.show.shown[0], { message: 'Sign in to github.com to see issue comments.', buttons: ['Sign in'] });
      assert.ok(auth.calls.some(call => call.opts?.createIfNone === true), 'Sign in asks interactively');
      assert.strictEqual(test.show.shown.length, 1, 'no prompt loop while the silent session is still missing');
    });

    // Spec 040 FR-002
    test('GitLab without an account: Sign in runs GitLab Workflow\'s Authenticate', async () => {
      const auth = fakeAuth({ silentNone: true });
      const test = rig({ origin: 'git@gitlab.com:grp/repo.git', auth, show: fakeShow('Sign in') });
      await test.open('REQ-001');
      assert.strictEqual(test.show.shown[0].message, 'Sign in to gitlab.com to see issue comments.');
      assert.deepStrictEqual(test.exec, ['gl.authenticate']);
    });

    // Spec 040 FR-002, FR-010
    test('denied access, unknown host and missing GitLab Workflow name their way out', async () => {
      const denied = oneIssue({ auth: fakeAuth({ silentNone: true, reject: true }), show: fakeShow('Sign in') });
      await denied.open('REQ-001');
      assert.match(denied.show.shown[1].message, /denied\. Run Doorstop: Refresh Issue Comments/);

      const unknown = rig({ origin: 'https://git.example.net/a/b.git' });
      await unknown.open('REQ-001');
      assert.match(unknown.show.shown[0].message, /git\.example\.net is not set up for sign-in.*github-enterprise\.uris.*GitLab Workflow/);

      const missing = rig({ origin: 'https://gitlab.com/a/b.git', hasExtension: false });
      await missing.open('REQ-001');
      assert.match(missing.show.shown[0].message, /gitlab\.gitlab-workflow/);
    });

    // Spec 040 FR-010
    test('expired session and offline tracker: messages once per cause, the file stays editable', async () => {
      const expired = oneIssue({ routes: { [`GET ${GH}?state=open&per_page=100`]: { status: 401 } } });
      await expired.open('REQ-001');
      assert.deepStrictEqual(expired.show.shown[0], { message: 'Your github.com sign-in is no longer valid.', buttons: ['Sign in again'] });

      const offline = oneIssue({ routes: { [`GET ${GH}?state=open&per_page=100`]: { fail: true } } });
      const document = await offline.open('REQ-001');
      await offline.open('REQ-002');
      assert.deepStrictEqual(offline.show.shown.map(entry => entry.message), ["Can't reach github.com. Check the connection, then refresh."]);
      const edit = new vscode.WorkspaceEdit();
      edit.insert(document.uri, new vscode.Position(0, 0), '# ');
      assert.ok(await vscode.workspace.applyEdit(edit));
    });

    // Spec 040 FR-011
    test('tracker text is untrusted Markdown', async () => {
      const test = oneIssue({ routes: {
        [`GET ${GH}/1/comments?per_page=100`]: { json: [ghComment('[x](command:workbench.action.quit) <img src=x>')] }
      } });
      await test.open('REQ-001');
      for (const comment of test.threads('REQ-001')[0].comments) {
        assert.ok(comment.body instanceof vscode.MarkdownString);
        assert.notStrictEqual(comment.body.isTrusted, true);
        assert.notStrictEqual(comment.body.supportHtml, true);
      }
    });

    // Spec 040 FR-012
    test('the document view gets no threads and no commenting range', async () => {
      const test = oneIssue();
      const itemDocument = await test.open('REQ-001');
      const view = { uri: vscode.Uri.from({ scheme: 'doorstop-document', path: '/reqs' }), lineCount: 10 } as vscode.TextDocument;
      assert.strictEqual(test.handle.threadsFor(view.uri).length, 0);
      assert.deepStrictEqual(test.handle.rangesFor(view), []);
      assert.strictEqual(test.handle.rangesFor(itemDocument).length, 1);
    });

    // Spec 040 FR-009
    test('Refresh fetches again and shows comments added in the tracker', async () => {
      let comments = [ghComment('first')];
      const test = oneIssue({ routes: { [`GET ${GH}/1/comments?per_page=100`]: () => ({ json: comments }) } });
      await test.open('REQ-001');
      comments = [ghComment('first'), ghComment('added in the browser', 'cat', 4)];
      await test.handle.refresh();
      assert.deepStrictEqual(test.threads('REQ-001')[0].comments.map(bodyText), ['body 1', 'first', 'added in the browser']);
      assert.strictEqual(test.gets(`${GH}?state=open&per_page=100`), 2);
    });

    // Spec 040 FR-009, FR-010
    test('an unanswered message holds up neither Refresh nor the other files', async () => {
      const never = Object.assign(() => new Promise<string | undefined>(() => undefined), { shown: [] });
      const test = oneIssue({ show: never, routes: { [`GET ${GH}?state=open&per_page=100`]: { fail: true } } });
      await vscode.workspace.openTextDocument(test.project.uri('REQ-001'));
      await vscode.workspace.openTextDocument(test.project.uri('REQ-002'));
      await new Promise(resolve => setTimeout(resolve, 50));
      const before = test.gets(`${GH}?state=open&per_page=100`);
      await test.handle.refresh();
      assert.strictEqual(test.gets(`${GH}?state=open&per_page=100`) - before, 2, 'both files were loaded');
    });

    // Spec 040 FR-002, FR-009
    test('a sign-in change of a tracker provider reloads the threads without Refresh', async () => {
      let online = false;
      const test = oneIssue({ routes: { [`GET ${GH}?state=open&per_page=100`]: () => (online ? { json: [ghIssue(1, 'REQ-001: wording')] } : { status: 401 }) } });
      await test.open('REQ-001');
      assert.strictEqual(test.threads('REQ-001').length, 0);
      online = true;
      test.sessions.fire({ provider: { id: 'microsoft', label: 'Microsoft' } });
      await test.handle.idle();
      assert.strictEqual(test.threads('REQ-001').length, 0, 'other providers are ignored');
      test.sessions.fire({ provider: { id: 'github', label: 'GitHub' } });
      await test.handle.idle();
      assert.strictEqual(test.threads('REQ-001').length, 1);
    });

    // Spec 040 FR-005, FR-006, FR-009
    test('refresh, reply and create show progress once they run longer than a second', async function () {
      this.timeout(10_000);
      const titles: string[] = [];
      setProgressForTest((options, task) => {
        titles.push(options.title ?? '');
        return task({ report: () => undefined }, new vscode.CancellationTokenSource().token);
      });
      let slow = false;
      const test = oneIssue({ ask: fakeAsk(['s', '']), routes: {
        [`GET ${GH}/1/comments?per_page=100`]: () => ({ json: [], delayMs: slow ? 1100 : 0 }),
        [`POST ${GH}/1/comments`]: { status: 201, json: ghComment('ok'), delayMs: 1100 },
        [`POST ${GH}`]: { status: 201, json: ghIssue(7, 'REQ-002: s'), delayMs: 1100 },
        [`POST ${GH}/7/comments`]: { status: 201, json: ghComment('x'), delayMs: 1100 }
      } });
      await test.open('REQ-001');
      slow = true;
      await test.handle.refresh();
      await test.handle.reply(reply(test.threads('REQ-001')[0], 'ok'));
      await test.handle.create(reply(test.handle.controllerForTest!.createCommentThread(test.project.uri('REQ-002'), new vscode.Range(0, 0, 0, 0), []), 'x'));
      assert.deepStrictEqual(titles, ['Loading issue comments…', 'Sending comment…', 'Creating issue…', 'Sending comment…']);
    });

    // SC-003
    test('a thread with 50 comments shows within two seconds', async () => {
      const many = Array.from({ length: 50 }, (_, index) => ghComment(`comment ${index}`));
      const test = oneIssue({ routes: { [`GET ${GH}/1/comments?per_page=100`]: { json: many } } });
      const started = Date.now();
      await test.open('REQ-001');
      assert.strictEqual(test.threads('REQ-001')[0].comments.length, 51);
      assert.ok(Date.now() - started < 2000, `took ${Date.now() - started} ms`);
    });
  });

  suite('US1 - open in browser', () => {
    // Spec 040 FR-016
    test('Open in Browser opens the issue page and makes no request', async () => {
      const test = oneIssue();
      await test.open('REQ-001');
      const before = test.fetch.calls.length;
      await test.handle.openInBrowser(test.threads('REQ-001')[0]);
      assert.deepStrictEqual(test.opened.map(String), ['https://github.com/acme/reqs/issues/1']);
      assert.strictEqual(test.fetch.calls.length, before);
    });

    // Spec 040 FR-016
    test('a link to another host, over http or unparsable is not opened', async () => {
      for (const url of ['https://evil.example.com/acme/reqs/issues/1', 'http://github.com/acme/reqs/issues/1', 'not a url']) {
        const test = oneIssue({ routes: { [`GET ${GH}?state=open&per_page=100`]: { json: [ghIssue(1, 'REQ-001: wording', { html_url: url })] } } });
        await test.open('REQ-001');
        await test.handle.openInBrowser(test.threads('REQ-001')[0]);
        await test.handle.idle();
        assert.deepStrictEqual(test.opened, [], url);
        assert.strictEqual(test.show.shown.at(-1)?.message, 'The link of issue #1 does not point to github.com; it was not opened.');
      }
    });
  });

  suite('US2 - reply', () => {
    // Spec 040 FR-005
    test('a reply becomes a comment on the GitHub issue', async () => {
      const test = oneIssue({ routes: { [`POST ${GH}/1/comments`]: { status: 201, json: ghComment('ok', 'me', 5) } } });
      await test.open('REQ-001');
      const thread = test.threads('REQ-001')[0];
      await test.handle.reply(reply(thread, 'ok'));
      const posts = test.fetch.calls.filter(call => call.method === 'POST');
      assert.deepStrictEqual(posts.map(call => [call.url, call.body, call.headers.Authorization]), [[`${GH}/1/comments`, { body: 'ok' }, `Bearer ${TOKEN}`]]);
      assert.strictEqual(bodyText(thread.comments.at(-1)!), 'ok');
    });

    // Spec 040 FR-005
    test('a reply on self-hosted GitLab becomes a note', async () => {
      const test = rig({ origin: GL_ORIGIN, routes: {
        [`GET ${GL}?per_page=100&state=opened`]: { json: [
          { iid: 1, title: 'REQ-001: x', description: 'd', state: 'opened', labels: [], author: { username: 'u' }, created_at: 't' }
        ] },
        [`GET ${GL}/1/notes?sort=asc&per_page=100`]: { json: [] },
        [`POST ${GL}/1/notes`]: { status: 201, json: { body: 'ok', author: { username: 'u' }, created_at: 't' } }
      } });
      await test.open('REQ-001');
      await test.handle.reply(reply(test.threads('REQ-001')[0], 'ok'));
      assert.deepStrictEqual(test.fetch.calls.filter(call => call.method === 'POST').map(call => call.url), [`${GL}/1/notes`]);
      assert.deepStrictEqual(test.auth.calls.at(-1)?.opts, { account: GL_ACCOUNTS.gitlab[0], createIfNone: true });
    });

    // Spec 040 FR-010
    test('a failed reply names the cause and keeps the text as "Not sent"', async () => {
      const cases: [Route, string][] = [
        [{ status: 401 }, 'Your github.com sign-in is no longer valid.'],
        [{ status: 404 }, 'Issue #1 no longer exists. Refresh to update the threads.'],
        [{ status: 429 }, 'github.com rate limit reached. Try again in a few minutes.']
      ];
      for (const [route, message] of cases) {
        const test = oneIssue({ routes: { [`POST ${GH}/1/comments`]: route } });
        await test.open('REQ-001');
        const thread = test.threads('REQ-001')[0];
        await test.handle.reply(reply(thread, 'ok'));
        assert.strictEqual(test.show.shown.at(-1)?.message, message);
        const draft = thread.comments.at(-1)!;
        assert.deepStrictEqual([draft.label, bodyText(draft), draft.contextValue], ['Not sent', 'ok', 'draft']);
      }
    });

    // Spec 040 FR-010
    test('Resend sends a failed reply again and replaces its draft', async () => {
      let online = false;
      const test = oneIssue({ routes: {
        [`POST ${GH}/1/comments`]: () => (online ? { status: 201, json: ghComment('ok', 'me', 5) } : { fail: true })
      } });
      await test.open('REQ-001');
      const thread = test.threads('REQ-001')[0];
      await test.handle.reply(reply(thread, 'ok'));
      const draft = thread.comments.at(-1)!;
      await test.handle.resend(draft);
      await test.handle.idle();
      assert.deepStrictEqual(thread.comments.filter(comment => comment.contextValue === 'draft'), [draft], 'a failed Resend keeps one draft');
      assert.deepStrictEqual(test.show.shown.map(entry => entry.message), Array(2).fill("Can't reach github.com. Check the connection, then refresh."));
      online = true;
      await test.handle.resend(draft);
      assert.deepStrictEqual(test.fetch.calls.filter(call => call.method === 'POST').map(call => call.body), Array(3).fill({ body: 'ok' }));
      assert.deepStrictEqual(thread.comments.map(bodyText), ['body 1', 'first', 'second', 'ok']);
      assert.ok(!thread.comments.some(comment => comment.contextValue === 'draft'));
    });

    // Spec 040 FR-010
    test('a Refresh while Resend runs leaves the sent comment and no draft', async () => {
      let online = false;
      const test = oneIssue({ routes: {
        [`POST ${GH}/1/comments`]: () => (online ? { status: 201, json: ghComment('ok', 'me', 5), delayMs: 100 } : { fail: true })
      } });
      await test.open('REQ-001');
      await test.handle.reply(reply(test.threads('REQ-001')[0], 'ok'));
      const draft = test.threads('REQ-001')[0].comments.at(-1)!;
      online = true;
      await Promise.all([test.handle.resend(draft), test.handle.refresh()]);
      const [thread] = test.threads('REQ-001');
      assert.deepStrictEqual(thread.comments.map(bodyText), ['body 1', 'first', 'second', 'ok']);
      assert.ok(!thread.comments.some(comment => comment.contextValue === 'draft'));
    });

    // Spec 040 FR-010
    test('a "Not sent" reply survives Refresh and can still be resent', async () => {
      let online = false;
      const test = oneIssue({ routes: {
        [`POST ${GH}/1/comments`]: () => (online ? { status: 201, json: ghComment('ok', 'me', 5) } : { fail: true })
      } });
      await test.open('REQ-001');
      await test.handle.reply(reply(test.threads('REQ-001')[0], 'ok'));
      const draft = test.threads('REQ-001')[0].comments.at(-1)!;
      await test.handle.refresh();
      const [thread] = test.threads('REQ-001');
      assert.deepStrictEqual(thread.comments.at(-1), draft);
      online = true;
      await test.handle.resend(draft);
      assert.deepStrictEqual(thread.comments.map(bodyText), ['body 1', 'first', 'second', 'ok']);
      assert.ok(!thread.comments.some(comment => comment.contextValue === 'draft'));
    });

    // Spec 040 FR-013
    test('Close Issue closes it in the tracker; under the open filter the thread goes', async () => {
      const test = oneIssue({ routes: { [`PATCH ${GH}/1`]: { json: ghIssue(1, 'REQ-001: wording', { state: 'closed' }) } } });
      await test.open('REQ-001');
      const thread = test.threads('REQ-001')[0];
      assert.strictEqual(thread.contextValue, 'issue.open');
      await test.handle.close(thread);
      assert.deepStrictEqual(test.fetch.calls.filter(call => call.method === 'PATCH').map(call => [call.url, call.body]), [[`${GH}/1`, { state: 'closed' }]]);
      assert.deepStrictEqual(test.threads('REQ-001'), []);
    });

    // Spec 040 FR-013
    test('Close Issue on GitLab sends state_event; under state all the thread stays resolved', async () => {
      await set('state', 'all');
      const test = rig({ origin: GL_ORIGIN, routes: {
        [`GET ${GL}?per_page=100`]: { json: [
          { iid: 1, title: 'REQ-001: x', description: 'd', state: 'opened', labels: [], author: { username: 'u' }, created_at: 't' }
        ] },
        [`GET ${GL}/1/notes?sort=asc&per_page=100`]: { json: [] },
        [`PUT ${GL}/1`]: { json: {} }
      } });
      await test.open('REQ-001');
      const thread = test.threads('REQ-001')[0];
      await test.handle.close(thread);
      assert.deepStrictEqual(test.fetch.calls.find(call => call.method === 'PUT')?.body, { state_event: 'close' });
      assert.deepStrictEqual([thread.state, thread.contextValue], [vscode.CommentThreadState.Resolved, 'issue.closed']);
      assert.deepStrictEqual(test.threads('REQ-001'), [thread]);
    });

    // Spec 040 FR-013, FR-010
    test('a failed close names the cause and leaves the thread open', async () => {
      const test = oneIssue({ routes: { [`PATCH ${GH}/1`]: { status: 403 } } });
      await test.open('REQ-001');
      const thread = test.threads('REQ-001')[0];
      await test.handle.close(thread);
      await test.handle.idle();
      assert.strictEqual(test.show.shown.at(-1)?.message, "Your account can't read or comment on acme/reqs.");
      assert.deepStrictEqual([thread.contextValue, test.threads('REQ-001').length], ['issue.open', 1]);
    });

    // Spec 040 FR-013
    test('no command reopens or relabels an issue', async () => {
      const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', 'package.json'), 'utf8')) as { publisher: string; name: string };
      await vscode.extensions.getExtension(`${manifest.publisher}.${manifest.name}`)?.activate();
      const ours = (await vscode.commands.getCommands(true)).filter(id => id.startsWith('doorstop.issueComments.')).sort();
      assert.deepStrictEqual(ours, ['close', 'create', 'openInBrowser', 'refresh', 'reply', 'resend'].map(id => `doorstop.issueComments.${id}`));
    });
  });

  suite('US3 - create', () => {
    const newThread = (test: Rig, uid: string): vscode.CommentThread =>
      test.handle.controllerForTest!.createCommentThread(test.project.uri(uid), new vscode.Range(0, 0, 0, 0), []);

    // Spec 040 FR-006, FR-007
    test('a new thread creates an issue holding the item file; the typed text is its first comment', async () => {
      await set('labels', ['req']);
      const test = oneIssue({ ask: fakeAsk(['check', 'review']), routes: {
        [`POST ${GH}`]: { status: 201, json: ghIssue(7, 'REQ-002: check', { body: 'item', labels: [{ name: 'review' }] }) },
        [`POST ${GH}/7/comments`]: { status: 201, json: ghComment('please check') }
      } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'please check'));
      assert.deepStrictEqual(posts(test), [
        [GH, { title: 'REQ-002:check', body: itemText(test, 'REQ-002'), labels: ['review'] }],
        [`${GH}/7/comments`, { body: 'please check' }]
      ]);
      assert.deepStrictEqual(test.ask.asked.map(options => [options.prompt, options.value]),
        [['Issue summary', undefined], ['Labels (comma-separated)', 'req']]);
      assert.strictEqual(thread.label, 'REQ-002: check #7');
      assert.deepStrictEqual(thread.comments.map(bodyText), ['item', 'please check']);
      assert.ok(test.threads('REQ-002').includes(thread));
    });

    // Spec 040 FR-006
    test('the fence is longer than any backtick run in the item file', () => {
      assert.strictEqual(fenced('a: 1\n', 'x/REQ-1.yml'), '```yaml\na: 1\n```');
      assert.strictEqual(fenced('---\n---\n````js\nx\n````', 'x/REQ-1.md'), '`````markdown\n---\n---\n````js\nx\n````\n`````');
    });

    // Spec 040 FR-010
    test('a first comment that fails stays as a "Not sent" reply; Resend creates no second issue', async () => {
      let online = false;
      const test = oneIssue({ ask: fakeAsk(['check', '']), routes: {
        [`POST ${GH}`]: { status: 201, json: ghIssue(7, 'REQ-002: check', { body: 'item' }) },
        [`POST ${GH}/7/comments`]: () => (online ? { status: 201, json: ghComment('please check') } : { fail: true })
      } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'please check'));
      assert.strictEqual(thread.label, 'REQ-002: check #7');
      assert.deepStrictEqual(thread.comments.map(comment => comment.label), [undefined, 'Not sent']);
      online = true;
      await test.handle.resend(thread.comments[1]);
      assert.deepStrictEqual(posts(test).map(entry => (entry as string[])[0]), [GH, `${GH}/7/comments`, `${GH}/7/comments`]);
      assert.deepStrictEqual(thread.comments.map(bodyText), ['item', 'please check']);
    });

    // Spec 040 FR-006, FR-007
    test('GitLab gets description and comma labels; no summary prompt without {summary}', async () => {
      await set('titleTemplate', 'Review {uid}');
      await set('labels', ['a', 'b']);
      const test = rig({ origin: GL_ORIGIN, ask: fakeAsk(['a, ,b ']), routes: {
        [`GET ${GL}?per_page=100&state=opened`]: { json: [] },
        [`POST ${GL}`]: { status: 201, json: { iid: 3, title: 'Review REQ-002', description: 'item', state: 'opened', labels: ['a', 'b'], author: { username: 'u' }, created_at: 't' } },
        [`POST ${GL}/3/notes`]: { status: 201, json: { body: 'x', author: { username: 'u' }, created_at: 't' } }
      } });
      await test.open('REQ-002');
      await test.handle.create(reply(newThread(test, 'REQ-002'), 'x'));
      assert.deepStrictEqual(test.ask.asked.map(options => options.value), ['a, b']);
      assert.deepStrictEqual(posts(test), [
        [GL, { title: 'Review REQ-002', description: itemText(test, 'REQ-002'), labels: 'a,b' }],
        [`${GL}/3/notes`, { body: 'x' }]
      ]);
    });

    // Spec 040 FR-006
    test('cancelling a prompt creates nothing and keeps the text', async () => {
      const test = oneIssue({ ask: fakeAsk([undefined]) });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'keep me'));
      assert.strictEqual(test.fetch.calls.filter(call => call.method === 'POST').length, 0);
      assert.deepStrictEqual(thread.comments.map(bodyText), ['keep me']);
    });

    // Spec 040 FR-014
    test('starting a comment on an item with an issue creates another issue', async () => {
      const test = oneIssue({ ask: fakeAsk(['more', '']), routes: {
        [`POST ${GH}`]: { status: 201, json: ghIssue(8, 'REQ-001: more') },
        [`POST ${GH}/8/comments`]: { status: 201, json: ghComment('x') }
      } });
      await test.open('REQ-001');
      await test.handle.create(reply(newThread(test, 'REQ-001'), 'x'));
      assert.deepStrictEqual(test.threads('REQ-001').map(thread => thread.label), ['REQ-001: wording #1', 'REQ-001: more #8']);
    });

    // Spec 040 FR-010
    test('a failed create names the cause and keeps the text', async () => {
      const test = oneIssue({ ask: fakeAsk(['s', '']), routes: { [`POST ${GH}`]: { status: 403 } } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'x'));
      assert.strictEqual(test.show.shown.at(-1)?.message, "Your account can't read or comment on acme/reqs.");
      assert.deepStrictEqual(thread.comments.map(comment => comment.label), ['Not sent']);
    });

    // Spec 040 FR-010
    test('Resend creates a failed issue with the same title and labels, without asking again', async () => {
      let online = false;
      const test = oneIssue({ ask: fakeAsk(['check', 'review']), routes: {
        [`POST ${GH}`]: () => (online ? { status: 201, json: ghIssue(7, 'REQ-002: check', { body: 'item' }) } : { fail: true }),
        [`POST ${GH}/7/comments`]: { status: 201, json: ghComment('please check') }
      } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'please check'));
      online = true;
      await test.handle.resend(thread.comments[0]);
      const create = [GH, { title: 'REQ-002:check', body: itemText(test, 'REQ-002'), labels: ['review'] }];
      assert.deepStrictEqual(posts(test), [create, create, [`${GH}/7/comments`, { body: 'please check' }]]);
      assert.strictEqual(test.ask.asked.length, 2);
      assert.strictEqual(thread.label, 'REQ-002: check #7');
      assert.deepStrictEqual(thread.comments.map(bodyText), ['item', 'please check']);
      assert.ok(test.threads('REQ-002').includes(thread));
    });

    // Spec 040 FR-010
    test('clicking Resend twice while it runs creates the issue once', async () => {
      let online = false;
      const test = oneIssue({ ask: fakeAsk(['check', '']), routes: {
        [`POST ${GH}`]: () => (online ? { status: 201, json: ghIssue(7, 'REQ-002: check'), delayMs: 50 } : { fail: true }),
        [`POST ${GH}/7/comments`]: { status: 201, json: ghComment('x') }
      } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'x'));
      online = true;
      const draft = thread.comments[0];
      await Promise.all([test.handle.resend(draft), test.handle.resend(draft)]);
      assert.deepStrictEqual(posts(test).map(entry => (entry as string[])[0]), [GH, GH, `${GH}/7/comments`]);
    });

    // Spec 040 FR-010
    test('Resend after a cancelled prompt asks the prompts again', async () => {
      const test = oneIssue({ ask: fakeAsk([undefined, 'again', '']), routes: {
        [`POST ${GH}`]: { status: 201, json: ghIssue(9, 'REQ-002: again') },
        [`POST ${GH}/9/comments`]: { status: 201, json: ghComment('x') }
      } });
      await test.open('REQ-002');
      const thread = newThread(test, 'REQ-002');
      await test.handle.create(reply(thread, 'x'));
      await test.handle.resend(thread.comments[0]);
      assert.strictEqual(test.ask.asked.length, 3);
      assert.deepStrictEqual(posts(test), [
        [GH, { title: 'REQ-002:again', body: itemText(test, 'REQ-002'), labels: [] }],
        [`${GH}/9/comments`, { body: 'x' }]
      ]);
    });
  });

  suite('US4 - filters and off switch', () => {
    // Spec 040 FR-008
    test('the state filter is sent to the tracker; closed issues show as resolved', async () => {
      const open = oneIssue();
      await open.open('REQ-001');
      assert.strictEqual(open.gets(`${GH}?state=open&per_page=100`), 1);

      await set('state', 'all');
      const all = rig({ routes: {
        [`GET ${GH}?state=all&per_page=100`]: { json: [ghIssue(3, 'REQ-001: done', { state: 'closed' })] },
        [`GET ${GH}/3/comments?per_page=100`]: { json: [] }
      } });
      await all.open('REQ-001');
      assert.strictEqual(all.threads('REQ-001')[0].state, vscode.CommentThreadState.Resolved);

      const gitlab = rig({ origin: GL_ORIGIN, routes: { [`GET ${GL}?per_page=100`]: { json: [] } } });
      await gitlab.open('REQ-001');
      assert.strictEqual(gitlab.gets(`${GL}?per_page=100`), 1, 'GitLab: all omits state');
      await set('state', 'closed');
      await gitlab.handle.idle();
      assert.ok(gitlab.fetch.calls.some(call => call.url === `${GL}?per_page=100&state=closed`));
    });

    // Spec 040 FR-008
    test('label filter keeps issues with any listed label; changes apply without reload', async () => {
      const test = rig({ routes: {
        [`GET ${GH}?state=open&per_page=100`]: { json: [
          ghIssue(1, 'REQ-001: a', { labels: [{ name: 'review' }] }),
          ghIssue(2, 'REQ-001: b', { labels: [{ name: 'x' }] }),
          ghIssue(3, 'REQ-001: c')
        ] },
        [`GET ${GH}/1/comments?per_page=100`]: { json: [] },
        [`GET ${GH}/2/comments?per_page=100`]: { json: [] },
        [`GET ${GH}/3/comments?per_page=100`]: { json: [] },
        [`GET ${GH}?state=closed&per_page=100`]: { json: [] }
      } });
      await test.open('REQ-001');
      assert.strictEqual(test.threads('REQ-001').length, 3, 'empty filter shows all');
      await set('filterLabels', ['review', 'x']);
      await test.handle.idle();
      assert.deepStrictEqual(test.threads('REQ-001').map(thread => thread.label), ['REQ-001: a #1', 'REQ-001: b #2']);
      assert.strictEqual(test.gets(`${GH}?state=open&per_page=100`), 1, 'label changes re-filter the cached list');
      await set('state', 'closed');
      await test.handle.idle();
      assert.strictEqual(test.gets(`${GH}?state=closed&per_page=100`), 1, 'a state change fetches again');
      assert.strictEqual(test.threads('REQ-001').length, 0);
    });

    // Spec 040 FR-015
    test('turned off: no threads, no sign-in, no requests, no messages; back on without reload', async () => {
      await set('enabled', false);
      const test = oneIssue({ trusted: false });
      const document = await test.open('REQ-001');
      await test.handle.refresh();
      assert.strictEqual(test.threads('REQ-001').length, 0);
      assert.deepStrictEqual(test.handle.rangesFor(document), []);
      assert.strictEqual(test.auth.calls.length + test.auth.accountCalls.length + test.fetch.calls.length + test.show.shown.length, 0);

      const on = oneIssue();
      await set('enabled', false);
      await on.open('REQ-001');
      await set('enabled', true);
      await on.handle.idle();
      assert.strictEqual(on.threads('REQ-001').length, 1);
      await set('enabled', false);
      await on.handle.idle();
      assert.strictEqual(on.threads('REQ-001').length, 0);
    });
  });
});
