---

description: "Task list for 040 Item Comments via Issue Tracker"
---

# Tasks: Item Comments via Issue Tracker

**Input**: Design documents from `specs/040-issue-comments/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/tracker-api.md](contracts/tracker-api.md), [contracts/commands-settings.md](contracts/commands-settings.md), [quickstart.md](quickstart.md)

**Tests**: Required. Constitution VI and VIII: every FR has a test with a
`// Spec 040 FR-…` trace comment directly above the test function. Write the
tests first; they must fail before the implementation task they cover.

**Organization**: by user story. Each story phase can ship on its own once
Phase 2 is done.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: touches a different file than the other open tasks and doesn't
  depend on an unfinished task.
- **[Story]**: US1 see comments, US2 reply, US3 create issue, US4 filter and
  off switch.

## Conventions used by every task

- **Modules**:
  - `src/issueTracker.ts` holds the tracker code: remote, provider, session,
    REST and mapping. It imports `vscode` only for types, and gets every side
    effect through `TrackerDeps` (T004).
  - `src/issueComments.ts` holds the VS Code side: controller, caches,
    commands and settings.
- **Test files** (both run under the vscode-test label `issueComments`,
  glob `out/test/issue*.test.js`, no workspace):
  - `src/test/issueTracker.test.ts` covers the tracker module.
  - `src/test/issueComments.test.ts` covers the controller.
- **Fakes** come from `src/test/issueFakes.ts` (T003):
  - `fakeAuth`: sessions carry token `t0k`; it records every call.
  - `fakeFetch`: routes by URL and records every call.
  - `fakeShow` and `fakeAsk`: replace the notification and the input box.
  - `makeProject(originUrl)` creates the temp Doorstop project and its
    `.git/config`.
- **Session rules**:
  - A token is never stored, cached past one call, or logged.
  - `Authorization: Bearer <token>` goes only to the target's `apiBase`
    origin (research R2).
- **No child processes.** The remote is read from the git config file
  (research R3).
- **User-triggered work** runs through `withDelayedProgress` from
  `src/progress.ts`.
- **Messages** go through the once-per-window-per-cause helper (T013) and use
  the texts in research R8.

---

## Phase 1: Setup

- [X] T001 [P] Contribute to package.json, following [contracts/commands-settings.md](contracts/commands-settings.md):
  - **Settings**, all with `"scope": "resource"`:
    - `doorstop.issueComments.enabled`: boolean, default `true`.
    - `doorstop.issueComments.titleTemplate`: string, default `"{uid}:{summary}"`. Description: "Issue title for an item; must contain `{uid}`, may contain `{summary}`".
    - `doorstop.issueComments.labels`: array of string, default `[]`.
    - `doorstop.issueComments.state`: enum `open`, `closed`, `all`, default `open`.
    - `doorstop.issueComments.filterLabels`: array of string, default `[]`. Description: "Show only issues with at least one of these labels; empty shows all".
  - **Commands**, all with `"category": "Doorstop"`:
    - `doorstop.issueComments.refresh` "Refresh Issue Comments".
    - `doorstop.issueComments.reply` "Reply".
    - `doorstop.issueComments.create` "Create Issue".
  - **Menus**:
    - `commandPalette`: refresh `when: config.doorstop.issueComments.enabled`; reply and create `when: false`.
    - `comments/commentThread/context`: create `when: commentController == doorstop-issues && commentThreadIsEmpty`; reply `when: commentController == doorstop-issues && !commentThreadIsEmpty`.
- [X] T002 [P] Add the label `issueComments` with `files: 'out/test/issue*.test.js'` (no workspace) to .vscode-test.mjs. Add a comment saying it is spec 040, using a fake auth and fetch, with no network.
- [X] T003 [P] Create the test fakes in src/test/issueFakes.ts:
  - `fakeAuth({accounts, sessions, reject})`:
    - `getAccounts(id)` returns `accounts[id] ?? []`.
    - `getSession(id, scopes, opts)` records `{id, scopes, opts}` and returns `{accessToken: 't0k', account, scopes, id}`, `undefined`, or rejects with `Error('User did not consent')`.
  - `fakeFetch(routes)`:
    - Routes are keyed by `METHOD url` and give `{status, json, headers}`.
    - Each call is recorded as `{url, method, headers, body}`.
    - An unknown route answers 599.
    - A route may be set to reject with `TypeError('fetch failed')`.
  - `fakeShow()` records `(message, buttons)` and resolves to a preset button.
  - `fakeAsk(answers[])` returns the answers in order, `undefined` meaning cancel.
  - `makeProject(originUrl, {worktree?})`:
    - Creates a temp folder with document folder `reqs/` (`.doorstop.yml` with prefix `REQ`), `REQ-001.yml`, `REQ-002.yml`, and `.git/config` holding `[remote "origin"]\n\turl = <originUrl>`.
    - With `worktree`, `.git` is instead a file `gitdir: <common>/worktrees/w`, that folder contains `commondir` = `../..`, and the config sits in `<common>/config`.
    - Returns `{root, uri(uid), dispose()}`; `dispose()` deletes the folder.

---

## Phase 2: Foundational (blocks every story)

- [X] T004 Create the types in src/issueTracker.ts:
  - **`TrackerTarget`**: `{kind: 'github'|'gitlab', authProvider: 'github'|'github-enterprise'|'gitlab', scopes: string[], host, project, apiBase, account?: vscode.AuthenticationSessionAccountInformation}`, with "no token field" (data-model.md).
  - **`Issue`**: `{number, title, body, state: 'open'|'closed', labels: string[], author, createdAt}`.
  - **`Comment`**: `{author, body, createdAt}`.
  - **`TrackerDeps`**: `{auth: Pick<typeof vscode.authentication,'getAccounts'|'getSession'>, fetch: typeof fetch, isTrusted(): boolean, readFile(path): Promise<string>, hasExtension(id): boolean, enterpriseUris(): string[]}`.
    - Production `enterpriseUris` returns `github-enterprise.uris` when it is set, else `[github-enterprise.uri]` when that is non-empty, else `[]`.
  - **`TrackerError extends Error`**: `{cause: 'untrusted'|'noRemote'|'unknownHost'|'gitlabMissing'|'notSignedIn'|'notAllowed'|'denied'|'expired'|'rateLimit'|'noPermission'|'projectMissing'|'issueGone'|'issuesOff'|'crossOrigin'|'offline'|'badTemplate'|'other', host?, project?, issue?}`. The causes are exactly the rows of research R8.
- [X] T005 [P] Write the tests for `readOriginUrl` and `parseRemote` in src/test/issueTracker.test.ts (`// Spec 040 FR-001`). Cases:
  - `https://github.com/acme/reqs.git` → `{host: 'github.com', project: 'acme/reqs'}`.
  - `git@gitlab.example.org:grp/sub/repo.git` → `grp/sub/repo`.
  - `ssh://git@ghe.example.com:2222/acme/reqs` → host `ghe.example.com`.
  - A URL without `.git`.
  - A worktree `.git` file with `commondir`.
  - No `origin` section → `undefined`.
  - An unparsable URL → `undefined`.
- [X] T006 Implement `readOriginUrl(root, deps)` and `parseRemote(url)` in src/issueTracker.ts:
  - Read `<root>/.git/config`. If `.git` is a file, follow `gitdir:` and then `commondir`.
  - Parse the `url` of `[remote "origin"]`.
  - Add the comment `// shortcut: only origin, no [include]/includeIf; upgrade if users need other remotes.`
- [X] T007 Write the tests for `resolveTarget` in src/test/issueTracker.test.ts (`// Spec 040 FR-001, FR-002`):
  - github.com → `authProvider: 'github'`, scopes `['repo']`, `apiBase: 'https://api.github.com'`, no account.
  - `ghe.example.com` with `enterpriseUris() = ['https://ghe.example.com']` and accounts `a - ghe.example.com` and `b - other.example.com` → `github-enterprise`, account `a`, apiBase `https://ghe.example.com/api/v3`.
  - `octo.ghe.com` → apiBase `https://api.octo.ghe.com`.
  - One configured host and one account label without a ` - ` suffix (VS Code before 1.141) → that account.
  - gitlab.com, and `gitlab.example.org` with account `u - https://gitlab.example.org` → `gitlab`, scopes `['api']`, apiBase `https://gitlab.example.org/api/v4`.
  - An unknown host → `TrackerError('unknownHost')`, with 0 `getSession` calls.
  - gitlab.com while `hasExtension('gitlab.gitlab-workflow')` is false → `gitlabMissing`.
  - `isTrusted()` false → `untrusted`, with 0 reads, 0 auth calls and 0 fetches.
- [X] T008 Implement `resolveTarget(root, deps)` in src/issueTracker.ts. Follow the order in research R3, "Provider", and pick the account per R3, "Account". Check `isTrusted()` first.
- [X] T009 Write the tests for `getToken` and `request` in src/test/issueTracker.test.ts (`// Spec 040 FR-002, FR-010`).
  - **Sessions**:
    - Silent mode calls `getSession(provider, scopes, {account, silent: true})`; `undefined` → `notSignedIn` when there is no account, `notAllowed` when there is one.
    - Interactive GitHub uses `createIfNone: true`.
    - Interactive GitLab without an account → `notSignedIn` with no `getSession` call.
    - A rejection → `denied`.
  - **Headers** match contracts/tracker-api.md for GitHub and GitLab.
  - **Pagination**: `Link: <apiBase/...page=2>; rel="next"` is followed; a `next` on another origin → `crossOrigin`, and the token never reaches that URL (check the recorded calls).
  - **Redirects**: a same-origin 301 is followed; a cross-origin 302 → `crossOrigin`; a 4th redirect → `crossOrigin`.
  - **Status mapping**:
    - 401 → `expired`.
    - 429, and 403 with `x-ratelimit-remaining: 0` → `rateLimit`.
    - Any other 403 → `noPermission`.
    - 404 on a list → `projectMissing`; 404 on an issue path → `issueGone`.
    - 410 on an issue list → `issuesOff`.
    - A rejected fetch and an `AbortSignal` timeout → `offline`.
    - 500 with `{"message":"x"}` → `other` with message `"{host} answered 500: x"`.
- [X] T010 Implement `getToken(target, deps, interactive)` and `request(target, token, method, path, body?)` in src/issueTracker.ts:
  - Every fetch uses `fetch(url, {method, headers, body: JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(30000)})`.
  - Follow at most 3 same-origin redirects, then follow `Link: rel="next"` for pagination.
  - Map errors per research R8.
  - The token is a parameter and is never kept.
- [X] T011 Write the mapping tests in src/test/issueTracker.test.ts (`// Spec 040 FR-004`):
  - GitHub issues:
    - Entries with `pull_request` are dropped.
    - `labels[].name` → `labels`.
    - `body: null` → `""`.
    - `user.login` → author.
  - GitLab issues:
    - `state: 'opened'` → `open`.
    - `description` → body.
    - `author.username` → author.
    - `iid` → number.
  - GitLab notes with `system: true` are dropped.
  - The request URLs and bodies of `listIssues`, `listComments`, `addComment` and `createIssue` equal the tables in contracts/tracker-api.md for both kinds.
- [X] T012 Implement `listIssues(target, token, state)`, `listComments(target, token, n)`, `addComment(target, token, n, text)` and `createIssue(target, token, title, body, labels)` in src/issueTracker.ts:
  - Use the endpoints and bodies in contracts/tracker-api.md.
  - Map fields per the tables in data-model.md.
  - GitLab bodies are `{"title", "description", "labels": "a,b"}`; GitHub bodies are `{"title", "body", "labels": [..]}`.
- [X] T013 Create src/issueComments.ts with:
  - `registerIssueComments(context, deps = productionDeps())`, returning `{threadsFor(uri): vscode.CommentThread[], dispose()}` for tests.
  - `productionDeps()`, built from `vscode.authentication`, global `fetch`, `vscode.workspace.isTrusted`, `fs.promises.readFile`, `vscode.extensions.getExtension`, the `github-enterprise` configuration, `vscode.window.showWarningMessage` (show) and `vscode.window.showInputBox` (ask).
  - `notifyOnce(cause, message, ...buttons)`, backed by a `Set` of shown causes that Refresh clears.
  - `isItemFile(doc)`: `doc.uri.scheme === 'file' && uidFromItemPath(fsPath) && inDoorstopDocument(fsPath)`, reusing src/itemFile.ts.

---

## Phase 3: User Story 1 - See an item's issue comments in VS Code (Priority: P1) 🎯 MVP

**Goal**: opening an item file shows every matching issue as a thread with
its comments.

**Independent Test**: on `makeProject('https://github.com/acme/reqs.git')`,
with a fake issue `REQ-001: wording` and 2 comments, open `REQ-001.yml`.
Expect 1 thread on line 0 with 3 comments in order.

### Tests for User Story 1 (cover FR-001, FR-002, FR-003, FR-004, FR-009, FR-010, FR-011, FR-012)

- [X] T014 [US1] Write the `titleMatcher` tests in src/test/issueComments.test.ts (`// Spec 040 FR-003`):
  - `{uid}:{summary}` matches `REQ-001: x` and `REQ-001: ` but not `REQ-0012: x` or `xREQ-001: y`.
  - `Review {uid}` matches only `Review REQ-001`.
  - Regex characters in the template (`[{uid}] (x)`) are literal.
  - A template without `{uid}` → `notifyOnce('badTemplate')` once, and 0 threads.
- [X] T015 [US1] Write the thread tests in src/test/issueComments.test.ts (`// Spec 040 FR-001, FR-004`):
  - Open `REQ-001.yml`:
    - 1 thread with range line 0.
    - `label` is `REQ-001: wording #1`.
    - Comments are the issue body first, then the comments oldest first.
    - Each comment has `author.name` and a `timestamp`.
  - `REQ-002.yml` → 0 threads.
  - An issue `REQ-999: x` with no file → shown nowhere.
  - A `.yml` outside any document (no `.doorstop.yml` above it) → 0 threads and 0 fetches.
  - A closed issue under `state: all` → thread `state` is `Resolved`.
  - Opening a second item file doesn't fetch the issue list again (one `GET …/issues` recorded).
- [X] T016 [US1] Write the load-error message tests in src/test/issueComments.test.ts (`// Spec 040 FR-002, FR-010`):
  - Untrusted → one message "Issue comments need a trusted workspace.", 0 auth calls, 0 fetches.
  - Silent session `undefined` → "Sign in to github.com to see issue comments." with button `Sign in`, 0 fetches. Choosing `Sign in` calls `getSession` with `createIfNone: true`.
  - GitLab without an account: the `Sign in` button runs `gl.authenticate` (stub `vscode.commands.executeCommand` through deps or check the recorded call).
  - Denied → the "denied … Refresh" text.
  - Unknown host and `gitlabMissing` → their R8 texts.
  - Fetch 401 → `Sign in again`.
  - Fetch rejects → "Can't reach github.com …".
  - The same cause on two file opens → shown once.
  - The item file stays editable in every case.
- [X] T017 [US1] Write the trust-and-views tests in src/test/issueComments.test.ts:
  - `// Spec 040 FR-011`: a comment body `[x](command:workbench.action.quit)` is a `MarkdownString` with `isTrusted` not `true` and `supportHtml` not `true`.
  - `// Spec 040 FR-012`: a `doorstop-document:` URI (DOCUMENT_VIEW_SCHEME from src/documentViewModel.ts) gets 0 threads, and the commenting range provider returns no ranges for it.
- [X] T018 [US1] Write the refresh tests in src/test/issueComments.test.ts (`// Spec 040 FR-009`):
  - After the first load, the fake adds a comment.
  - Running `doorstop.issueComments.refresh`:
    - Fetches the issue list and comments again.
    - Shows the new comment.
    - Clears the shown-message set.
    - Runs inside `withDelayedProgress` titled "Loading issue comments…" (use `setProgressForTest` from src/progress.ts).

### Implementation for User Story 1

- [X] T019 [US1] Implement `titleMatcher(template, uid)` in src/issueComments.ts per the data-model.md matching rule: `^escape(template)$`, with `{uid}` → `escape(uid)` and `{summary}` → `.*`. A template without `{uid}` → `badTemplate`.
- [X] T020 [US1] Implement the controller in src/issueComments.ts:
  - Create it with `vscode.comments.createCommentController('doorstop-issues', 'Doorstop Issues')`.
  - Give it a `commentingRangeProvider` that returns `[new Range(0, 0, doc.lineCount - 1, 0)]` only for `isItemFile(doc)` while the feature is enabled and the workspace is trusted, and `[]` otherwise.
  - Push it to `context.subscriptions`.
- [X] T021 [US1] Implement loading in src/issueComments.ts:
  - **Triggers**: `onDidOpenTextDocument`, plus the documents already open after registration. Don't await this in activate.
  - **Caches**: the `target` once per window, `issues` for the current state, and `comments` per issue number (data-model.md, Caches).
  - **Session**: background loads call `getToken(…, interactive = false)`.
  - **Thread per matching issue**:
    - `label` = `${title} #${number}`.
    - `state` is `Resolved` when the issue is closed.
    - `canReply = true`, `contextValue = 'issue'`.
    - Comments are `{author: {name}, body: new vscode.MarkdownString(text) with isTrusted false and supportHtml false, mode: Preview, timestamp: new Date(createdAt)}`.
  - Dispose a document's threads in `onDidCloseTextDocument`.
  - Map every `TrackerError` to `notifyOnce` with the R8 text and buttons. `Sign in` and `Allow` call `getToken(…, true)`. GitLab `Sign in` runs `vscode.commands.executeCommand('gl.authenticate')`. `Sign in again` uses `forceNewSession: true` for GitHub and `gl.authenticate` for GitLab.
- [X] T022 [US1] Implement the `doorstop.issueComments.refresh` command in src/issueComments.ts:
  - Clear the `issues` and `comments` caches and the shown-message set. Keep `target` unless the error was `noRemote` or `unknownHost`.
  - Reload the threads of every open item file inside `withDelayedProgress('Loading issue comments…')` with `getToken(…, true)`.
- [X] T023 [US1] Call `registerIssueComments(context)` synchronously in `activate()` in src/extension.ts, after the existing registrations, so that nothing awaits the network or sign-in during activation (constitution X).

**Checkpoint**: US1 tests pass. Item files show threads from github.com, GitHub Enterprise, gitlab.com and self-hosted GitLab.

---

## Phase 4: User Story 2 - Reply in VS Code, read in the tracker (Priority: P1)

**Goal**: replying in a thread posts a comment to the issue.

**Independent Test**: reply "ok" in the `REQ-001` thread. Expect
`POST https://api.github.com/repos/acme/reqs/issues/1/comments` with
`{"body":"ok"}`, and "ok" shown in the thread.

### Tests for User Story 2 (cover FR-005, FR-010, FR-013)

- [X] T024 [US2] Write the reply tests in src/test/issueComments.test.ts (`// Spec 040 FR-005`):
  - GitHub: replying "ok" through `doorstop.issueComments.reply` with `{thread, text: 'ok'}` records one POST to `…/issues/1/comments`, with body `{"body":"ok"}` and `Authorization: Bearer t0k`. The thread then ends with "ok".
  - GitLab (self-hosted target): one POST to `https://gitlab.example.org/api/v4/projects/grp%2Fsub%2Frepo/issues/1/notes`.
  - The reply runs in `withDelayedProgress('Sending comment…')`.
- [X] T025 [US2] Write the reply-failure tests in src/test/issueComments.test.ts (`// Spec 040 FR-010`):
  - 401 → a message with `Sign in again`, and the text "ok" is still in the thread (as a "Not sent" draft in Editing mode, or in the reply box; per research R7, assert the behaviour that is real).
  - 404 → "Issue #1 no longer exists. Refresh to update the threads."
  - 429 → the rate-limit text.
- [X] T026 [US2] Write the command test in src/test/issueComments.test.ts (`// Spec 040 FR-013`): `vscode.commands.getCommands(true)` filtered to `doorstop.issueComments.` is exactly `refresh`, `reply` and `create`, so no command closes, reopens or relabels an issue.

### Implementation for User Story 2

- [X] T027 [US2] Implement the `doorstop.issueComments.reply` command in src/issueComments.ts:
  - Take a `vscode.CommentReply` `{thread, text}`.
  - Inside `withDelayedProgress('Sending comment…')`, call `getToken(…, true)` and then `addComment`.
  - Append the returned comment to `thread.comments`.
  - On a `TrackerError`, show the R8 message, then keep the text per research R7:
    - First check whether VS Code keeps the reply-box text after the command throws.
    - If it doesn't, append a draft comment `{body: text, mode: Editing, label: 'Not sent'}`.
    - Record the finding in research.md R7.

**Checkpoint**: US1 and US2 tests pass, so a discussion works both ways.

---

## Phase 5: User Story 3 - Start a discussion on an item (Priority: P2)

**Goal**: the gutter "+" on an item creates an issue named per the template,
with the labels from the settings.

**Independent Test**: with template `{uid}:{summary}` and labels `review`,
create on `REQ-002` with summary "check". Expect a POST of issue
`REQ-002: check` with labels `["review"]`, and a new thread.

### Tests for User Story 3 (cover FR-006, FR-007, FR-014)

- [X] T028 [US3] Write the create tests in src/test/issueComments.test.ts (`// Spec 040 FR-006, FR-007, FR-014`):
  - GitHub, with `fakeAsk(['check', 'review'])` → `POST …/issues` with `{"title":"REQ-002: check","body":"please check","labels":["review"]}`.
  - GitLab → `{"title":"REQ-002: check","description":"please check","labels":"review"}`.
  - Template `Review {uid}` → no summary prompt; the labels prompt is prefilled with `labels.join(', ')`.
  - Labels answer `"a, ,b "` → `["a","b"]`.
  - Cancelling either prompt → 0 POSTs, and the draft thread keeps the text.
  - Creating on `REQ-001`, which already has an issue → a new issue and 2 threads.
  - Runs in `withDelayedProgress('Creating issue…')`.
  - A 403 → the "can't read or comment" text, with the text kept.

### Implementation for User Story 3

- [X] T029 [US3] Implement the `doorstop.issueComments.create` command in src/issueComments.ts. It takes a `vscode.CommentReply` on an empty thread.
  - If the template contains `{summary}`, ask for it with `deps.ask({prompt: 'Issue summary'})`.
  - Ask for labels with `deps.ask({prompt: 'Labels (comma-separated)', value: labels.join(', ')})`.
  - Cancelling either prompt keeps the text and creates nothing.
  - Inside `withDelayedProgress('Creating issue…')`, run `createIssue` with the title from the template.
  - Turn the thread into an issue thread: `label`, `contextValue = 'issue'`, body comment.
  - Add the issue to the `issues` cache.
  - On failure, follow the same R8/R7 handling as T027.

**Checkpoint**: US1, US2 and US3 tests pass.

---

## Phase 6: User Story 4 - Filter which issues are shown, and the off switch (Priority: P2)

**Goal**: state and label filters apply without a reload, and turning the
feature off stops everything.

**Independent Test**: with one open and one closed matching issue, the
default `state: open` shows only the open one. Setting `filterLabels:
["review"]` shows only labelled issues. Setting `enabled: false` gives 0
threads and 0 calls.

### Tests for User Story 4 (cover FR-008, FR-015)

- [X] T030 [US4] Write the filter tests in src/test/issueComments.test.ts (`// Spec 040 FR-008`):
  - **Default state**: the recorded GitHub list URL has `state=open`, and the closed issue isn't shown.
  - **State `all`**: GitHub sends `state=all`; GitLab omits `state`.
  - **State `closed`**: GitLab sends `state=closed`.
  - **filterLabels `["review","x"]`**: only issues with `review` or `x` are shown (any-of), and an empty list shows all.
  - **Changing `state` while a file is open**: the issue list is fetched again and the threads update.
  - **Changing `filterLabels`**: threads update without a new list fetch.
  - No window reload in any case (`workspace.getConfiguration().update(…, Global)`, then wait for the change event).
- [X] T031 [US4] Write the off-switch tests in src/test/issueComments.test.ts (`// Spec 040 FR-015`):
  - **`enabled: false` before opening `REQ-001.yml`**:
    - 0 `getAccounts` and `getSession` calls, and 0 fetches.
    - 0 threads and 0 messages.
    - The commenting range provider returns no ranges.
    - Running `doorstop.issueComments.refresh` makes 0 calls.
  - **Setting `enabled: true` again**: the open file gets its threads without a reload.
  - **Setting `enabled: false` while threads are shown**: they are disposed.

### Implementation for User Story 4

- [X] T032 [US4] Implement the filters in src/issueComments.ts and src/issueTracker.ts:
  - **State parameter** (research R5): GitHub `state=open|closed|all`; GitLab `state=opened|closed`, or omitted for `all`.
  - **Labels**: filter locally, any-of; an empty list shows all.
  - **On `onDidChangeConfiguration('doorstop.issueComments')`**:
    - `state` or `titleTemplate` changed → drop the `issues` and `comments` caches and reload the open item files.
    - `filterLabels` changed → re-filter the cached issues and rebuild the threads.
    - `enabled` became false → dispose the controller, the threads and the caches; all handlers return early.
    - `enabled` became true → create the controller again (T020) and load the open item files.
  - Push the listener to `context.subscriptions`.

**Checkpoint**: all stories pass.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T033 [P] Add a "Comments on items (GitHub / GitLab issues)" section to README.md covering:
  - What it does.
  - The naming template and the five settings.
  - Setup per target: github.com needs nothing; GitHub Enterprise needs `github-enterprise.uris`; gitlab.com and self-hosted GitLab need the GitLab Workflow extension and **GitLab: Authenticate**.
  - The scopes: `repo` for GitHub, `api` for GitLab.
  - The fact that it needs a trusted workspace and can be turned off.
- [X] T034 [P] Add a CHANGELOG.md "Unreleased" entry for spec 040.
- [X] T035 Add a timing test to src/test/issueComments.test.ts for SC-003: a canned issue with 50 comments renders its thread within 2000 ms of `openTextDocument`, measured with the fake fetch.
- [X] T036 Run `npm run compile` and `npm test -- --label issueComments`. Check that every FR-001…FR-015 appears in a `// Spec 040 FR-…` comment in src/test/issueTracker.test.ts or src/test/issueComments.test.ts, and that no trace names a missing FR.
- [ ] T037 [manual] Run the manual steps in quickstart.md for github.com, GitHub Enterprise, gitlab.com and self-hosted GitLab, including sign-out and denied access.
- [X] T038 Set `**Status**: Implemented` in specs/040-issue-comments/spec.md once T001–T036 are done.

---

## Dependencies & Execution Order

- **Phase 1** (T001–T003): no dependencies; all [P].
- **Phase 2** (T004–T013): T004 first. Then T005→T006, T007→T008, T009→T010 and T011→T012, in that order, because they share src/issueTracker.ts and its test file. T013 needs T004 only.
- **US1** (T014–T023): needs Phase 2. This is the MVP.
- **US2** (T024–T027): needs US1's threads (T021).
- **US3** (T028–T029): needs US1 (T020, T021); it doesn't need US2.
- **US4** (T030–T032): needs US1 (T021); independent of US2 and US3.
- **Polish** (T033–T038): after the stories they describe. T037 doesn't block T038.

### Within each story

The tests are written first and fail, then the implementation follows. The
story's checkpoint must pass before the next story starts if you're working
alone.

### Parallel opportunities

- T001, T002 and T003 are separate files.
- In Phase 2, the tests in src/test/issueTracker.test.ts (T005, T007, T009, T011) and T013 in src/issueComments.ts can run beside the implementation tasks in src/issueTracker.ts, once T004 is done.
- After US1, US3 and US4 can be built in parallel by different people. They all edit src/issueComments.ts and its test file, so merge them in order.
- T033 and T034 are separate files.

## Parallel Example: Setup and Foundational

```text
Task: "T001 Contribute settings, commands and menus in package.json"
Task: "T002 Add label issueComments in .vscode-test.mjs"
Task: "T003 Create fakes in src/test/issueFakes.ts"
# after T004:
Task: "T005 parseRemote tests in src/test/issueTracker.test.ts"
Task: "T013 registerIssueComments skeleton in src/issueComments.ts"
```

## Implementation Strategy

### MVP first

Phases 1 and 2, then US1 (T001–T023): issue comments are visible in item
files for all four tracker types. Stop and validate with the US1 Independent
Test.

### Incremental delivery

1. US2 (reply): the discussion works both ways.
2. US3 (create): discussions can start from VS Code.
3. US4 (filters and the off switch).
4. Polish: README, CHANGELOG, timing test, FR-trace check, manual run,
   status.

## Notes

- `[P]` is used only for tasks in different files. Tasks in the same test
  file run in order.
- No task adds an npm package, a child process, a webview or a server
  endpoint (plan, constitution check).
- Research R7 (reply text kept) and the account label format (R10) are
  verified in T027 and T037.

## Phase 8: Convergence

- [X] T039 CRITICAL: In src/issueComments.ts `reply()`, `create()` and `refresh()`, get the session (`getToken(…, 'interactive')`) before `withDelayedProgress`, and wrap only the REST call (`addComment`, `createIssue`, and the silent reload of open item files) in the progress, so no toast covers the sign-in or consent prompt. For `refresh()`, resolve the target and an interactive token once per root of the open item files before the progress, then reload silently inside it, per Constitution VII (contradicts)
- [X] T040 CRITICAL: In src/issueComments.ts `load()`, `reply()` and `create()`, stop awaiting the user's answer to a message. Use `this.track(this.report(…))` so that `reloadOpen()` and the Refresh toast never wait for the user to click or dismiss a message, per Constitution VII and FR-009 (contradicts)
- [X] T041 Add a test to src/test/issueComments.test.ts (`// Spec 040 FR-009, FR-010`). A `show` that never resolves, two open item files, and a tracker that fails with `fail: true`: `handle.refresh()` resolves, and the issue list was requested for both files, per Constitution VI (missing)
- [X] T042 Subscribe to `vscode.authentication.onDidChangeSessions` in src/issueComments.ts (pushed to the class's disposables). On a change for `github`, `github-enterprise` or `gitlab`, clear the shown-message set and reload the open item files silently, so threads appear after GitLab: Authenticate or a VS Code sign-in without a manual Refresh. Cover it in src/test/issueComments.test.ts (`// Spec 040 FR-002, FR-009`) with an injectable session-change event in `IssueCommentsDeps`, per plan: Constitution X row (missing)
- [X] T043 In src/issueComments.ts `onSettings()`, return right after `syncEnabled()` when `enabled` changed, because `syncEnabled()` already reloads the open item files, per plan: Constitution XI row (partial)

## Phase 9: Resend, Close Issue, Open in Browser (spec clarifications 2026-11-28)

**Goal**: A "Not sent" draft can be resent with one click (FR-010), an open
issue can be closed from its thread (FR-013), and every issue thread opens
its issue page in the browser (FR-016). Default labels stay editable per
issue (FR-007, no code change). Design: research R7, R11, R12;
contracts/commands-settings.md; contracts/tracker-api.md.

**Independent Test**: In the `issueComments` suite, a reply that fails
offline is resent with the fake online; Close Issue sends the close request
and the thread disappears under the `open` filter; Open in Browser calls the
fake `openExternal` with the issue's `https` URL and makes no request.

### Tests (write first, expect them to fail)

- [X] T044 [P] [US2] In src/test/issueTracker.test.ts add `// Spec 040 FR-013, FR-016` tests: `closeIssue` sends `PATCH {api}/repos/acme/reqs/issues/1` `{"state":"closed"}` on GitHub and `PUT {api}/projects/grp%2Fsub%2Frepo/issues/1` `{"state_event":"close"}` on GitLab, maps 404 to `issueGone`; `listIssues` maps GitHub `html_url` and GitLab `web_url` to `Issue.url`
- [X] T045 [US2] In src/test/issueComments.test.ts (US2 suite) add `// Spec 040 FR-010` tests: a reply failing with `fail: true`, then the route answering 201 and `handle.resend(draft)` → the same `POST …/comments` body, the draft replaced by the posted comment; a Resend that fails again keeps exactly one "Not sent" draft and shows the message again
- [X] T046 [US3] In src/test/issueComments.test.ts (US3 suite) add a `// Spec 040 FR-010` test: a create failing offline, then `handle.resend(draft)` → `POST …/issues` with the same title, labels and body and no `ask` call; the thread becomes the issue thread
- [X] T047 [US2] In src/test/issueComments.test.ts replace the test "no command closes, reopens or relabels an issue" with `// Spec 040 FR-013` tests: `handle.close(thread)` sends the close request, with state `open` the thread is disposed and gone from `threadsFor`; with state `all` it stays Resolved with `contextValue` `issue.closed`; a 403 shows the message and leaves the thread `issue.open`; no registered `doorstop.issueComments.*` command reopens or relabels
- [X] T048 [US1] In src/test/issueComments.test.ts (US1 suite) add `// Spec 040 FR-016` tests: `handle.openInBrowser(thread)` calls the fake `openExternal` once with `https://github.com/acme/reqs/issues/1` and makes 0 fetches; an `html_url` on another host or with `http:` is not opened and shows a message

### Implementation

- [X] T049 [P] In src/issueTracker.ts add `url` to `Issue` (`html_url` / `web_url` in `toIssue`), widen `request()`'s method to `'GET' | 'POST' | 'PATCH' | 'PUT'`, and export `closeIssue(target, token, number, deps)` per contracts/tracker-api.md, passing `{ issue }` so 404/410 map to `issueGone`
- [X] T050 In src/issueComments.ts make `keepDraft(thread, body, title?, labels?)` record each draft in a `WeakMap<vscode.Comment, {thread, body, title?, labels?}>`; split the send parts of `reply()` and `create()` into `sendReply(thread, body, draft?)` and `sendIssue(thread, root, title, labels, body, draft?)` (sign-in before `withDelayedProgress`); on success remove only the resent draft; on failure keep the existing draft instead of adding a second one
- [X] T051 In src/issueComments.ts add `resend(comment)`: reply draft → `sendReply`; create draft with title → `sendIssue` without prompts; create draft without title (cancelled prompt) → the prompts of `create()` again; errors via `this.track(this.report(error, true))`
- [X] T052 In src/issueComments.ts set thread `contextValue` to `issue.open` / `issue.closed` in `dress()`, filter cached issues by the state setting in `load()`, and add `close(thread)`: target, interactive token, `withDelayedProgress('Closing issue…', closeIssue)`, set the cached issue to closed, then dispose the thread under state `open` or re-dress it otherwise; failures reported with `always`
- [X] T053 In src/issueComments.ts add `openExternal(uri)` to `IssueCommentsDeps` (production: `vscode.env.openExternal`) and `openInBrowser(thread)`: open `issue.url` only when it parses, is `https:` and its hostname equals the remote host's hostname; otherwise report "The link of issue #n does not point to {host}; it was not opened."
- [X] T054 Register `doorstop.issueComments.resend`, `.close`, `.openInBrowser` in `registerIssueComments` (src/issueComments.ts) and add them to package.json: commands with category `Doorstop` and icons `$(sync)`, `$(pass)`, `$(link-external)`; commandPalette `when: false`; menus `comments/comment/title` (resend, `comment == draft`) and `comments/commentThread/title` (close `commentThread == issue.open`, openInBrowser `commentThread =~ /^issue\./`), all with `commentController == doorstop-issues` and group `inline`, per contracts/commands-settings.md
- [X] T055 Add `openExternal` to the test rig in src/test/issueComments.test.ts (recording calls) and `html_url` to `ghIssue()`, so T045–T048 compile and run

### Polish

- [X] T056 [P] Update README.md (Comments on Items section: Resend, Close Issue, Open in Browser; labels are editable defaults) and the CHANGELOG.md Unreleased entry
- [X] T057 Run `npm run compile` and the `issueComments`, `unit` and `packageMenus` test labels; all pass. Set spec.md Status back to `Implemented`

## Phase 10: Item file as issue text (spec clarifications 2026-11-28)

**Goal**: A new issue's text is the commented item's whole file as saved, in a
code block; the comment typed in VS Code becomes the issue's first comment
(FR-006). If only the first comment fails, it stays as a "Not sent" reply on
the new thread (FR-010). Design: research R6, R7; contracts/tracker-api.md.

**Independent Test**: In the `issueComments` suite, create on `REQ-002` →
`POST …/issues` with body = `REQ-002.yml` in a `yaml` fence, then
`POST …/issues/7/comments` with the typed text; the thread shows the issue
text, then the comment.

### Tests (write first, expect them to fail)

- [X] T058 [US3] In src/test/issueComments.test.ts (US3 suite) update the `// Spec 040 FR-006` create tests (GitHub, GitLab, Resend, cancelled prompt, progress): the issue POST body/description is the item file in a fence, and a second POST to `…/{n}/comments` (GitLab `…/{iid}/notes`) carries the typed text; the thread shows issue text then the comment
- [X] T059 [US3] In src/test/issueComments.test.ts add `// Spec 040 FR-006` test: an item text containing a run of three backticks is wrapped in a four-backtick fence
- [X] T060 [US3] In src/test/issueComments.test.ts add `// Spec 040 FR-010` test: issue POST succeeds, comment POST fails → the thread is the new issue's thread with one "Not sent" reply; Resend posts only the comment (one issue POST in total)

### Implementation

- [X] T061 [US3] In src/issueComments.ts `sendIssue`: read the item file with `this.deps.readFile(thread.uri.fsPath)`, wrap it in a fence one backtick longer than its longest backtick run (min 3; `yaml` for `.yml`, `markdown` for `.md`), pass it to `createIssue`, dress the thread, then call `sendReply(thread, body)` without the old draft so a failed comment becomes a new reply draft
- [X] T062 Update the README.md Comments section and the CHANGELOG.md Unreleased entry: a new issue holds the item file; your text is its first comment
- [X] T063 Run `npm run compile`, lint, and the `issueComments`, `unit` and `packageMenus` test labels; all pass. Set spec.md Status back to `Implemented`

## Phase 11: Convergence

- [X] T064 In src/issueComments.ts `render()`, before `clear(uri)`, collect the "Not sent" drafts (`this.drafts`) of the old threads by issue number; append them to the new thread of the same issue and set their `draft.thread` to it, so Refresh, settings, sign-in and trust reloads keep the typed text; add a `// Spec 040 FR-010` test in src/test/issueComments.test.ts: reply fails offline → `handle.refresh()` → the new thread still has one "Not sent" draft → `resend` posts it per FR-010 (partial)
- [X] T065 In src/issueComments.ts guard `resend()` with a `private readonly sending = new Set<vscode.Comment>()`: return when the draft is already being sent, add it before sending and delete it in `finally`; add a `// Spec 040 FR-010` test in src/test/issueComments.test.ts: a create draft resent twice concurrently against a fake route with `delayMs` makes exactly one `POST …/issues` per FR-010 (partial)
