import * as assert from 'assert';
import * as fs from 'node:fs';

import {
  addComment, closeIssue, createIssue, getToken, listComments, listIssues, parseRemote, readOriginUrl, request,
  resolveTarget, TrackerDeps, TrackerError, TrackerTarget
} from '../issueTracker';
import { fakeAuth, fakeFetch, makeProject, Project, TOKEN } from './issueFakes';

// Spec 040: the tracker module (remote, provider, session, REST, mapping) with a
// fake sign-in and a fake fetch. No network, no child process.

const GITHUB: TrackerTarget = {
  kind: 'github', authProvider: 'github', scopes: ['repo'], host: 'github.com', project: 'acme/reqs',
  apiBase: 'https://api.github.com'
};
const GITLAB: TrackerTarget = {
  kind: 'gitlab', authProvider: 'gitlab', scopes: ['api'], host: 'gitlab.example.org', project: 'grp/sub/repo',
  apiBase: 'https://gitlab.example.org/api/v4', account: { id: 'u', label: 'u - https://gitlab.example.org' }
};
const GL_ISSUES = 'https://gitlab.example.org/api/v4/projects/grp%2Fsub%2Frepo/issues';
const GH_ISSUES = 'https://api.github.com/repos/acme/reqs/issues';

function deps(overrides: Partial<TrackerDeps> = {}): TrackerDeps {
  return {
    auth: fakeAuth(),
    fetch: fakeFetch({}),
    isTrusted: () => true,
    readFile: file => fs.promises.readFile(file, 'utf8'),
    hasExtension: () => true,
    enterpriseUris: () => [],
    ...overrides
  };
}

async function rejectsWith(promise: Promise<unknown>, cause: string): Promise<TrackerError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof TrackerError, `expected TrackerError, got ${String(error)}`);
    assert.strictEqual(error.cause, cause, error.message);
    return error;
  }
  assert.fail(`expected ${cause}`);
}

suite('Issue tracker (040)', () => {
  const projects: Project[] = [];
  const project = (url: string | undefined, options?: { worktree?: boolean }): Project => {
    const created = makeProject(url, options);
    projects.push(created);
    return created;
  };
  suiteTeardown(() => projects.forEach(created => created.dispose()));

  suite('remote', () => {
    // Spec 040 FR-001
    test('remote URLs of every form give host and project', () => {
      assert.deepStrictEqual(parseRemote('https://github.com/acme/reqs.git'), { host: 'github.com', project: 'acme/reqs' });
      assert.deepStrictEqual(parseRemote('git@gitlab.example.org:grp/sub/repo.git'), { host: 'gitlab.example.org', project: 'grp/sub/repo' });
      assert.deepStrictEqual(parseRemote('ssh://git@ghe.example.com:2222/acme/reqs'), { host: 'ghe.example.com', project: 'acme/reqs' });
      assert.deepStrictEqual(parseRemote('https://user@GitHub.com/acme/reqs'), { host: 'github.com', project: 'acme/reqs' });
      assert.strictEqual(parseRemote('not a url'), undefined);
      assert.strictEqual(parseRemote('C:/repos/local'), undefined);
      assert.strictEqual(parseRemote('https://github.com/'), undefined);
    });

    // Spec 040 FR-001
    test('origin is read from .git/config, also through a worktree .git file', async () => {
      const plain = project('https://github.com/acme/reqs.git');
      assert.strictEqual(await readOriginUrl(plain.root, deps()), 'https://github.com/acme/reqs.git');
      const worktree = project('git@gitlab.com:grp/repo.git', { worktree: true });
      assert.strictEqual(await readOriginUrl(worktree.root, deps()), 'git@gitlab.com:grp/repo.git');
      assert.strictEqual(await readOriginUrl(project(undefined).root, deps()), undefined);
    });
  });

  suite('provider and account', () => {
    // Spec 040 FR-001, FR-002
    test('github.com uses the built-in GitHub sign-in without an account', async () => {
      const target = await resolveTarget(project('https://github.com/acme/reqs.git').root, deps());
      assert.deepStrictEqual(target, { ...GITHUB, account: undefined });
    });

    // Spec 040 FR-001, FR-002
    test('a GitHub Enterprise host picks the account of that host', async () => {
      const auth = fakeAuth({ accounts: { 'github-enterprise': [
        { id: 'b', label: 'b - other.example.com' }, { id: 'a', label: 'a - ghe.example.com' }
      ] } });
      const target = await resolveTarget(project('git@ghe.example.com:acme/reqs.git').root,
        deps({ auth, enterpriseUris: () => ['https://other.example.com', 'https://ghe.example.com/'] }));
      assert.strictEqual(target.authProvider, 'github-enterprise');
      assert.deepStrictEqual(target.scopes, ['repo']);
      assert.strictEqual(target.account?.id, 'a');
      assert.strictEqual(target.apiBase, 'https://ghe.example.com/api/v3');

      const ghe = await resolveTarget(project('https://octo.ghe.com/acme/reqs').root, deps({ enterpriseUris: () => ['https://octo.ghe.com'] }));
      assert.strictEqual(ghe.apiBase, 'https://api.octo.ghe.com');
    });

    // Spec 040 FR-002
    test('before VS Code 1.141 the one enterprise host takes the account without a host suffix', async () => {
      const auth = fakeAuth({ accounts: { 'github-enterprise': [{ id: 'old', label: 'octocat' }] } });
      const target = await resolveTarget(project('https://ghe.example.com/acme/reqs').root,
        deps({ auth, enterpriseUris: () => ['https://ghe.example.com'] }));
      assert.strictEqual(target.account?.id, 'old');
    });

    // Spec 040 FR-001, FR-002
    test('gitlab.com and self-hosted GitLab use the GitLab Workflow sign-in', async () => {
      const auth = fakeAuth({ accounts: { gitlab: [{ id: 'u', label: 'u - https://gitlab.example.org' }] } });
      const own = await resolveTarget(project('https://gitlab.example.org/grp/sub/repo.git').root, deps({ auth }));
      assert.deepStrictEqual(own, GITLAB);
      const com = await resolveTarget(project('git@gitlab.com:grp/repo.git').root, deps());
      assert.strictEqual(com.authProvider, 'gitlab');
      assert.strictEqual(com.apiBase, 'https://gitlab.com/api/v4');
    });

    // Spec 040 FR-001, FR-002
    test('unknown host, missing GitLab Workflow, no remote and untrusted are errors', async () => {
      const auth = fakeAuth();
      const unknown = await rejectsWith(resolveTarget(project('https://git.example.net/a/b').root, deps({ auth })), 'unknownHost');
      assert.match(unknown.message, /github-enterprise\.uris/);
      assert.match(unknown.message, /GitLab Workflow/);
      assert.strictEqual(auth.calls.length, 0);
      await rejectsWith(resolveTarget(project('https://gitlab.com/a/b').root, deps({ hasExtension: () => false })), 'gitlabMissing');
      await rejectsWith(resolveTarget(project(undefined).root, deps()), 'noRemote');
      let reads = 0;
      const fresh = fakeAuth();
      const untrusted = deps({ auth: fresh, isTrusted: () => false, readFile: () => { reads++; return Promise.resolve(''); } });
      await rejectsWith(resolveTarget(project('https://github.com/a/b').root, untrusted), 'untrusted');
      assert.strictEqual(reads, 0);
      assert.strictEqual(fresh.calls.length + fresh.accountCalls.length, 0);
    });
  });

  suite('sessions', () => {
    // Spec 040 FR-002
    test('silent, interactive and denied sessions', async () => {
      const auth = fakeAuth();
      assert.strictEqual(await getToken(GITHUB, deps({ auth }), 'silent'), TOKEN);
      assert.deepStrictEqual(auth.calls[0], { id: 'github', scopes: ['repo'], opts: { silent: true } });
      await getToken(GITHUB, deps({ auth }), 'interactive');
      assert.deepStrictEqual(auth.calls[1].opts, { createIfNone: true });
      await getToken(GITLAB, deps({ auth }), 'force');
      assert.deepStrictEqual(auth.calls[2].opts, { account: GITLAB.account, forceNewSession: true });

      const none = fakeAuth({ silentNone: true });
      await rejectsWith(getToken(GITHUB, deps({ auth: none }), 'silent'), 'notSignedIn');
      await rejectsWith(getToken(GITLAB, deps({ auth: none }), 'silent'), 'notAllowed');
      const before = none.calls.length;
      await rejectsWith(getToken({ ...GITLAB, account: undefined }, deps({ auth: none }), 'interactive'), 'notSignedIn');
      assert.strictEqual(none.calls.length, before, 'GitLab cannot create a session for us');
      await rejectsWith(getToken(GITHUB, deps({ auth: fakeAuth({ reject: true }) }), 'interactive'), 'denied');
    });
  });

  suite('requests', () => {
    // Spec 040 FR-002
    test('headers follow the contract and the token goes only to the API host', async () => {
      const fetch = fakeFetch({
        [`GET ${GH_ISSUES}?state=open&per_page=100`]: { json: [], headers: { link: '<https://evil.example.com/x?page=2>; rel="next"' } }
      });
      await rejectsWith(listIssues(GITHUB, TOKEN, 'open', deps({ fetch })), 'crossOrigin');
      assert.deepStrictEqual(fetch.calls.map(call => call.url), [`${GH_ISSUES}?state=open&per_page=100`]);
      assert.deepStrictEqual(fetch.calls[0].headers, {
        Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'
      });

      const gitlab = fakeFetch({ [`POST ${GL_ISSUES}/1/notes`]: { status: 201, json: { body: 'x', author: { username: 'u' }, created_at: 't' } } });
      await addComment(GITLAB, TOKEN, 1, 'x', deps({ fetch: gitlab }));
      assert.deepStrictEqual(gitlab.calls[0].headers, {
        Authorization: `Bearer ${TOKEN}`, Accept: 'application/json', 'Content-Type': 'application/json'
      });
    });

    // Spec 040 FR-002
    test('pages and same-origin redirects are followed, cross-origin ones are not', async () => {
      const fetch = fakeFetch({
        [`GET ${GH_ISSUES}?state=all&per_page=100`]: { json: [issue(1)], headers: { link: `<${GH_ISSUES}?state=all&page=2>; rel="next"` } },
        [`GET ${GH_ISSUES}?state=all&page=2`]: { status: 301, headers: { location: '/repos/acme/reqs/issues?state=all&page=2b' } },
        [`GET ${GH_ISSUES}?state=all&page=2b`]: { json: [issue(2)] }
      });
      const issues = await listIssues(GITHUB, TOKEN, 'all', deps({ fetch }));
      assert.deepStrictEqual(issues.map(entry => entry.number), [1, 2]);

      const away = fakeFetch({ [`GET ${GH_ISSUES}/1/comments?per_page=100`]: { status: 302, headers: { location: 'https://evil.example.com/' } } });
      await rejectsWith(listComments(GITHUB, TOKEN, 1, deps({ fetch: away })), 'crossOrigin');
      assert.strictEqual(away.calls.length, 1);

      const loop = fakeFetch({ [`GET ${GH_ISSUES}/1/comments?per_page=100`]: { status: 301, headers: { location: `${GH_ISSUES}/1/comments?per_page=100` } } });
      await rejectsWith(listComments(GITHUB, TOKEN, 1, deps({ fetch: loop })), 'crossOrigin');
      assert.strictEqual(loop.calls.length, 4);
    });

    // Spec 040 FR-010
    test('HTTP status and network failures map to causes with a way out', async () => {
      const cases: [Parameters<typeof fakeFetch>[0][string], string, boolean][] = [
        [{ status: 401 }, 'expired', true],
        [{ status: 429 }, 'rateLimit', true],
        [{ status: 403, headers: { 'x-ratelimit-remaining': '0' } }, 'rateLimit', true],
        [{ status: 403 }, 'noPermission', true],
        [{ status: 404 }, 'projectMissing', true],
        [{ status: 404 }, 'issueGone', false],
        [{ status: 410 }, 'issuesOff', true],
        [{ fail: true }, 'offline', true]
      ];
      for (const [route, cause, list] of cases) {
        const fetch = fakeFetch({ 'GET https://api.github.com/x': route });
        await rejectsWith(request(GITHUB, TOKEN, deps({ fetch }), 'GET', '/x', { list: list ? 'issues' : undefined, issue: 7 }), cause);
      }
      const other = fakeFetch({ 'GET https://api.github.com/x': { status: 500, json: { message: 'x' } } });
      const error = await rejectsWith(request(GITHUB, TOKEN, deps({ fetch: other }), 'GET', '/x'), 'other');
      assert.strictEqual(error.message, 'github.com answered 500: x');
      const timeout: typeof fetch = () => Promise.reject(new DOMException('timed out', 'TimeoutError'));
      await rejectsWith(request(GITHUB, TOKEN, deps({ fetch: timeout }), 'GET', '/x'), 'offline');
    });
  });

  suite('mapping', () => {
    // Spec 040 FR-004, FR-016
    test('GitHub issues drop pull requests and map fields', async () => {
      const fetch = fakeFetch({ [`GET ${GH_ISSUES}?state=open&per_page=100`]: { json: [
        { ...issue(1), body: null, labels: [{ name: 'review' }] },
        { ...issue(2), pull_request: {} }
      ] } });
      assert.deepStrictEqual(await listIssues(GITHUB, TOKEN, 'open', deps({ fetch })), [
        {
          number: 1, title: 'REQ-001: t1', body: '', state: 'open', labels: ['review'], author: 'octo', createdAt: '2026-01-01T00:00:00Z',
          url: 'https://github.com/acme/reqs/issues/1'
        }
      ]);
    });

    // Spec 040 FR-004, FR-016
    test('GitLab issues and notes map fields and drop system notes', async () => {
      const fetch = fakeFetch({
        [`GET ${GL_ISSUES}?per_page=100&state=opened`]: { json: [
          {
            iid: 4, title: 'REQ-001: x', description: 'd', state: 'opened', labels: ['a'], author: { username: 'u' }, created_at: 't',
            web_url: 'https://gitlab.example.org/grp/sub/repo/-/issues/4'
          }
        ] },
        [`GET ${GL_ISSUES}/4/notes?sort=asc&per_page=100`]: { json: [
          { body: 'changed label', system: true, author: { username: 'u' }, created_at: 't1' },
          { body: 'hi', system: false, author: { username: 'v' }, created_at: 't2' }
        ] }
      });
      assert.deepStrictEqual(await listIssues(GITLAB, TOKEN, 'open', deps({ fetch })), [
        { number: 4, title: 'REQ-001: x', body: 'd', state: 'open', labels: ['a'], author: 'u', createdAt: 't', url: 'https://gitlab.example.org/grp/sub/repo/-/issues/4' }
      ]);
      assert.deepStrictEqual(await listComments(GITLAB, TOKEN, 4, deps({ fetch })), [{ author: 'v', body: 'hi', createdAt: 't2' }]);
    });

    // Spec 040 FR-004, FR-005, FR-006
    test('request URLs and bodies match the contract for both trackers', async () => {
      const fetch = fakeFetch({
        [`POST ${GH_ISSUES}`]: { status: 201, json: issue(9) },
        [`POST ${GH_ISSUES}/9/comments`]: { status: 201, json: { body: 'ok', user: { login: 'octo' }, created_at: 't' } },
        [`POST ${GL_ISSUES}`]: { status: 201, json: { iid: 5, title: 'T', description: 'b', state: 'opened', labels: ['a', 'b'], author: { username: 'u' }, created_at: 't' } },
        [`GET ${GL_ISSUES}?per_page=100`]: { json: [] },
        [`GET ${GL_ISSUES}?per_page=100&state=closed`]: { json: [] }
      });
      const d = deps({ fetch });
      assert.strictEqual((await createIssue(GITHUB, TOKEN, 'T', 'b', ['a', 'b'], d)).number, 9);
      assert.deepStrictEqual(fetch.calls[0].body, { title: 'T', body: 'b', labels: ['a', 'b'] });
      assert.deepStrictEqual(await addComment(GITHUB, TOKEN, 9, 'ok', d), { author: 'octo', body: 'ok', createdAt: 't' });
      assert.deepStrictEqual(fetch.calls[1].body, { body: 'ok' });
      assert.strictEqual((await createIssue(GITLAB, TOKEN, 'T', 'b', ['a', 'b'], d)).number, 5);
      assert.deepStrictEqual(fetch.calls[2].body, { title: 'T', description: 'b', labels: 'a,b' });
      await listIssues(GITLAB, TOKEN, 'all', d);
      await listIssues(GITLAB, TOKEN, 'closed', d);
      assert.deepStrictEqual(fetch.calls.slice(3).map(call => call.url), [`${GL_ISSUES}?per_page=100`, `${GL_ISSUES}?per_page=100&state=closed`]);
    });

    // Spec 040 FR-013
    test('closing an issue: PATCH state on GitHub, PUT state_event on GitLab, 404 means gone', async () => {
      const fetch = fakeFetch({
        [`PATCH ${GH_ISSUES}/1`]: { json: { ...issue(1), state: 'closed' } },
        [`PUT ${GL_ISSUES}/4`]: { json: { iid: 4, title: 'T', state: 'closed', labels: [], author: { username: 'u' }, created_at: 't' } },
        [`PATCH ${GH_ISSUES}/2`]: { status: 404 }
      });
      const d = deps({ fetch });
      assert.strictEqual((await closeIssue(GITHUB, TOKEN, 1, d)).state, 'closed');
      assert.strictEqual((await closeIssue(GITLAB, TOKEN, 4, d)).state, 'closed');
      assert.deepStrictEqual(fetch.calls.map(call => [call.method, call.body, call.headers['Content-Type']]), [
        ['PATCH', { state: 'closed' }, 'application/json'],
        ['PUT', { state_event: 'close' }, 'application/json']
      ]);
      const gone = await rejectsWith(closeIssue(GITHUB, TOKEN, 2, d), 'issueGone');
      assert.strictEqual(gone.message, 'Issue #2 no longer exists. Refresh to update the threads.');
    });
  });
});

function issue(number: number): Record<string, unknown> {
  return {
    number, title: `REQ-00${number}: t${number}`, body: `b${number}`, state: 'open', labels: [],
    user: { login: 'octo' }, created_at: '2026-01-01T00:00:00Z', html_url: `https://github.com/acme/reqs/issues/${number}`
  };
}
