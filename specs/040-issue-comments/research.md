# Research: Item Comments via Issue Tracker

## R1 — UI: VS Code Comments API

- **Decision**: One `vscode.comments.createCommentController('doorstop-issues', …)`.
  Each matching issue is a `CommentThread` on line 0 of the item file. A
  `commentingRangeProvider` offers the gutter "+" on item files only, so the user
  can start a new thread there (FR-006).
- **Rationale**: This is native UI, as required by constitution XII. It already
  handles reply boxes, author/time display, collapse and keyboard access, so no
  webview is needed.
- **Alternatives**: A webview panel was rejected because it is not native (XII)
  and duplicates the Comments UI. Hover or CodeLens can't take replies.

## R2 — Tracker access: REST calls with VS Code sign-in sessions

- **Decision**:
  - The token comes from `vscode.authentication.getSession(provider, scopes,
    { account, … })`.
  - Calls go to the trackers' REST APIs with Node's built-in `fetch` (no new
    package), using the headers and endpoints in
    [contracts/tracker-api.md](contracts/tracker-api.md).
  - Request bodies are JSON. Responses are read as JSON.
  - Every call has `AbortSignal.timeout(30000)`.
  - Pagination follows the `Link: rel="next"` header, which GitHub and GitLab
    both send, with `per_page=100`.
  - The token is never stored, cached past the call, or logged.
- **Token goes only to its host**:
  - The API base URL is built from the host the session belongs to (R3).
  - A `next` page link or a redirect is followed only if it has the same
    origin as that base. Calls use `redirect: 'manual'` and follow at most 3
    same-origin redirects. Anything else is an error, so the
    `Authorization` header never leaves the host.
- **Kept from before**:
  - GitHub `/issues` lists also contain pull requests; entries with a
    `pull_request` key are dropped.
  - GitLab state `opened` is mapped to `open`.
  - GitLab notes with `system: true` are dropped.
- **Rationale**:
  - The REST JSON is versioned and stable.
  - Sessions are the VS Code-native way to share sign-ins between
    extensions, so the user signs in once in the place they already use.
  - `fetch` ships with VS Code's Node runtime (Node ≥ 18 since well before
    `engines.vscode ^1.97`), so constitution IV holds.
- **Alternatives**:
  - `gh` / `glab` command line tools: replaced by this decision (spec
    Clarifications).
  - Our own token setting or SecretStorage entry: rejected because FR-002
    says the extension never stores a token.
  - Octokit or another GitLab client package: rejected under IV; there are
    only four endpoints per tracker.

## R3 — Finding the tracker and the sign-in provider (FR-001, FR-002)

### Remote

- Read `origin`'s URL from the repository's git config **file**, with no git
  process (the plan has no child processes):
  - `<root>/.git/config`.
  - If `.git` is a file (`gitdir: …`, used by worktrees and submodules),
    follow it, and then `commondir` if present.
  - Parse `[remote "origin"] url = …`.
- Parse `https://host[:port]/path(.git)`, `ssh://git@host[:port]/path` and
  `git@host:path` into `{host, project}`.
- No `origin` means no tracker.
- **shortcut**: only `origin` is used, and `[include]` / `includeIf` in git
  config are not followed. Upgrade if users ask for either.

### Provider (checked in this order; the result is cached per window)

1. Host `github.com` → provider `github`, scopes `['repo']`, API
   `https://api.github.com`.
2. Host listed in VS Code's GitHub Enterprise setting → provider
   `github-enterprise`, scopes `['repo']`:
   - The setting is `github-enterprise.uris` (VS Code ≥ 1.141, several
     hosts), or `github-enterprise.uri` when `uris` is not set (older VS
     Code, one host).
   - API is `https://api.<sub>.ghe.com` for `*.ghe.com`, else
     `https://<host>/api/v3`.
3. Host `gitlab.com`, or a GitLab Workflow account for that host (see
   "Account" below) → provider `gitlab`, scopes `['api']`, API
   `<instance URL>/api/v4`.
4. Otherwise → message (R8, "unknown self-hosted host"). No session is
   requested.

### Account

- GitHub Enterprise and GitLab can have accounts on several hosts under one
  provider id. The account for the remote's host is picked with
  `vscode.authentication.getAccounts(provider)`. Account labels end in
  `" - <host>"`:
  - GitHub Enterprise ≥ 1.141: `" - <authority><path>"`.
  - GitLab Workflow: `" - <instanceUrl>"`.
- That account is passed as `{ account }` to `getSession`.
- On VS Code before 1.141, GitHub Enterprise labels have no host suffix.
  There is only one host there, so any account of the provider belongs to
  `github-enterprise.uri`.
- For `github` (github.com only), no account is passed, and VS Code picks or
  asks.

### Sessions

- Loading on file open is background work, so it calls `getSession` with
  `{ silent: true }`. If it returns `undefined`, one message offers a
  button:
  - GitHub: **Sign in** calls `getSession(…, { createIfNone: true })`.
  - GitLab: **Sign in** runs GitLab Workflow's `gl.authenticate` command,
    because its provider's `createSession` refuses calls from other
    extensions. If an account exists but access was not granted yet, the
    button calls `getSession(…, { account, createIfNone: true })`, which
    shows VS Code's consent dialog.
- Refresh, reply and create are user-triggered and call with
  `createIfNone: true` (GitHub) or `{ account, createIfNone: true }`
  (GitLab, only when an account exists).

### Rationale

- No new setting.
- Self-hosted hosts are configured where VS Code and GitLab Workflow already
  expect them.
- A hostile remote can at most name a host. A token goes only to the host its
  session belongs to, because the account is matched on that host, so a
  remote can't redirect another host's token.

### Alternatives

- The `authorizationServer` option of `getSession`, which the built-in GitHub
  Enterprise provider uses to choose a host: rejected because it is not in
  the stable API (`@types/vscode` 1.146 lacks it). Matching the account label
  works with the stable API.
- A provider setting: rejected because nobody asked for it.

## R4 — Matching issues to items (FR-003, FR-014)

- **Decision**: Turn the template into a regex: escape it, replace `{uid}` with
  the escaped UID and `{summary}` with `.*`, and anchor it with `^…$`. The
  issue list for the repository (FR-008 state as an API parameter) is loaded
  once and cached. Each open item file filters the cached list with its own
  regex. Comments are loaded per matched issue and cached until refresh.
- **Rationale**: Opening N files costs one list call plus k comment calls
  (k = matched issues), not a search per file. The GitHub search API allows
  only 30 calls a minute.
- **Item identity**: the UID comes from the file name (`uidFromItemPath`) and
  the file must be inside a document (`inDoorstopDocument`). This is the same
  rule the extension already uses, and it needs no server call. An issue for a
  UID that has no file is never shown (spec edge case).
- **GitHub detail**: `/issues` also returns pull requests, so entries with a
  `pull_request` key are dropped.

## R5 — Filters (FR-008)

- **Decision**: State is sent as an API parameter: GitHub `state=open|closed|all`,
  GitLab `state=opened|closed`, or omitted for all. Labels are filtered locally
  with "any of" semantics, because the GitHub API `labels=` parameter means
  "all of". When the state setting changes, the cache is dropped and the list
  is loaded again; when the label setting changes, the cached list is filtered
  again.

## R6 — Creating issues (FR-006, FR-007)

- **Decision**: The user starts a thread from the gutter "+" and submits the
  first comment. The extension then:
  1. Asks for the summary with `showInputBox`, only if the template contains
     `{summary}`.
  2. Asks for labels with `showInputBox`, prefilled with
     `doorstop.issueComments.labels` joined by `, `, so labels can be added or
     removed.
  3. Creates the issue: GitHub body `{title, body, labels[]}`, GitLab
     `{title, description, labels: "a,b"}`. The issue text is the item file
     as saved, read with `deps.readFile`, in a code fence one backtick longer
     than the longest backtick run in the file (at least three), with
     language `yaml` for `.yml` and `markdown` for `.md`. It is a snapshot and
     never updated (spec Clarifications).
  4. Adds the typed text as the issue's first comment, the same call as a
     reply (R4). If only this call fails, the new thread is shown and the text
     stays in it as a reply draft (R7), so Resend creates no second issue.

  Cancelling either input box creates nothing. The configured labels are
  defaults only: the user can change or remove them per issue (spec
  Clarifications).
- **Alternatives**: A quick pick of the configured labels was rejected because
  it can only remove labels, not add one.

## R7 — Keeping typed text on failure, and Resend (FR-010)

- **Decision**: If a reply or create call fails, or a create prompt is
  cancelled, the text goes back into the thread as a draft comment labelled
  "Not sent" (`contextValue: 'draft'`). Our command does not throw, so VS Code
  shows no second error toast. A successful send removes only its own draft.
- **Resend**: each draft carries a **Resend** button
  (`comments/comment/title`, `comment == draft`). VS Code passes the comment
  to the command, so a `WeakMap` from the draft comment to
  `{thread, body, title?, labels?}` holds what to send:
  - Reply draft: the same `addComment` with the same body. On success the
    draft is replaced by the posted comment.
  - Create draft whose title and labels were already chosen (the create
    call failed): `createIssue` with the same title and labels and the item
    file read again, then the comment, without prompts.
  - Create draft from a cancelled prompt: no title yet, so Resend runs the
    prompts of R6 again.
  - A failed Resend keeps the draft and shows the message again (always,
    not deduplicated, because the user asked for it).
  - Sign-in happens before the progress toast, as for reply (VII).
- **No automatic retry** (spec Clarifications): no timer, no listener.
- **Implementation finding (T027)**: whether VS Code keeps the reply-box text
  after a command throws can't be observed in a headless test, so the
  extension doesn't rely on it. The draft is shown in `Preview` mode, not
  `Editing`, because an editing comment needs extra save/cancel commands
  nobody asked for. Tested in "a failed reply names the cause and keeps the
  text as "Not sent"" and "a failed create … keeps the text".

## R8 — Error mapping (FR-002, FR-010)

### Sign-in and setup (before any HTTP request)

| Cause | Detected by | Message (cause + way out) |
| --- | --- | --- |
| Untrusted workspace | `!vscode.workspace.isTrusted` | "Issue comments need a trusted workspace." |
| No supported remote | R3, no `origin` or unparsable URL | "No GitHub or GitLab remote `origin` found; issue comments are off for this folder." |
| Unknown self-hosted host | R3 step 4 | "{host} is not set up for sign-in. For GitHub Enterprise add `https://{host}` to `github-enterprise.uris`; for GitLab sign in to it with GitLab Workflow (GitLab: Authenticate)." |
| GitLab Workflow missing | `vscode.extensions.getExtension('gitlab.gitlab-workflow')` is undefined and the host is gitlab.com | "GitLab needs the GitLab Workflow extension (gitlab.gitlab-workflow). Install it and sign in." |
| Not signed in | silent `getSession` returns `undefined` with no account for the host | "Sign in to {host} to see issue comments." with a [Sign in] button (R3, Sessions) |
| Access not granted yet | silent `getSession` returns `undefined`, but an account exists | "Allow Doorstop to use your {host} sign-in." with an [Allow] button (consent dialog) |
| User denied access | `getSession` with `createIfNone` rejects (consent declined or sign-in cancelled) | "Access to the {host} sign-in was denied. Run Doorstop: Refresh Issue Comments to be asked again." |
| Template without `{uid}` | settings read | "`doorstop.issueComments.titleTemplate` must contain `{uid}`." |

### HTTP (`fetch` result)

| Cause | Detected by | Message (cause + way out) |
| --- | --- | --- |
| Session expired or revoked | `401` | "Your {host} sign-in is no longer valid." with a [Sign in again] button: GitHub uses `forceNewSession`; GitLab runs `gl.authenticate` |
| Rate limit | `429`, or `403` with `x-ratelimit-remaining: 0` or `retry-after` | "{host} rate limit reached. Try again in a few minutes." |
| No permission | `403` otherwise | "Your account can't read or comment on {project}." |
| Project missing or hidden | `404` on the issue list (GitHub also answers 404 when there is no access) | "Project {project} not found on {host}, or your sign-in has no access to it." |
| Issue gone | `404` or `410` on comments, reply or close | "Issue #n no longer exists. Refresh to update the threads." |
| Issues turned off | `410` on the issue list (GitHub) / `403` "issues disabled" (GitLab) | "Issues are turned off for {project}." |
| Cross-origin redirect or next link | R2 rule | "{host} redirected to another host; the request was stopped." |
| Offline or timeout | `fetch` rejects (`TypeError`, `TimeoutError`) | "Can't reach {host}. Check the connection, then refresh." |
| Anything else | other status | "{host} answered {status}: <message field of the JSON body, if any>." |

Each window-level message (untrusted, no remote, unknown host, GitLab
Workflow missing, not signed in, access, bad template) is shown once per
window per cause, not on every file open. Refresh clears this memory, so the
user sees the message again after acting on it.

## R9 — Tests without network

- **Decision**: `issueTracker.ts` takes its dependencies as one parameter:
  `TrackerDeps` = `{ auth, fetch, isTrusted, readFile, hasExtension, enterpriseUris }`,
  and `issueComments.ts` additionally takes `show` (warning message), `ask`
  (input box), `exec` (command) and `openExternal` (browser).
  - `auth` is `{ getAccounts, getSession }`, the shape of
    `vscode.authentication`.
  - `fetch` is the global's signature.
  - Production passes the real objects; tests pass fakes.
- **What the fakes do**:
  - The fake `auth` returns sessions with a known token and records
    `(provider, scopes, options)`. It can return `undefined`, reject (denied
    access), or list accounts with host-suffixed labels.
  - The fake `fetch` answers by URL with canned JSON, a status, and `Link` /
    rate-limit headers, and it records the URL, method, headers and body of
    each call.
- **What the tests assert**:
  - The token appears only in calls to the session's host.
  - A cross-origin `next` link is not followed.
  - Disabled or untrusted means 0 `auth` and 0 `fetch` calls.
- **Fixtures**: the remote comes from a `.git/config` written by the test in
  a temporary folder, plus a worktree-style `.git` file case. Threads are
  checked through the controller's own `CommentThread` objects, which the
  module exposes for tests.
- **Rationale**: runtime behaviour, no network, no sign-in, no child
  process, and the same on Windows and Linux (VI).

## R10 — Verified facts (2026-11-28)

The design depends on these facts, which were checked in the installed code.
They aren't API guarantees, so the implementation must re-check them.

| Fact | Where checked |
| --- | --- |
| GitLab Workflow 7.7.1 registers the auth provider id `gitlab` in code (`registerAuthenticationProvider("gitlab","GitLab",…)`). It is **not** declared in `contributes.authentication`, so no scopes are documented there. | `~/.vscode/extensions/gitlab.gitlab-workflow-7.7.1/package.json`, `extension.js` |
| Its `getSessions(scopes)` returns every signed-in account (gitlab.com and self-managed) when `scopes` is empty or contains `api`; otherwise it returns none. Sessions have `scopes: ["api"]` and account label `"<username> - <instanceUrl>"`. | `extension.js` (class with `getSessions` / `createSession`) |
| Its `createSession` throws: "Creating … sessions from other extensions is not supported." Users sign in with its `gl.authenticate` command. Self-managed instances sign in with a personal access token. | `extension.js`, `package.json` walkthrough text |
| Built-in `github-authentication` declares providers `github` and `github-enterprise`. | VS Code 1.148 `extensions/github-authentication/package.json` |
| `github-enterprise.uris` (array, several hosts) exists from VS Code 1.141. Up to 1.140 only `github-enterprise.uri` (one host) exists. In ≥ 1.141 `uri` is deprecated and used only when `uris` is not set. | `.vscode-test` archives 1.137–1.145.2 and the installed 1.148 |
| In ≥ 1.141, GitHub Enterprise account labels end in `" - <authority><path>"`, and a session for a host is selected through `account` or the non-stable `authorizationServer` option. | 1.148 `github-authentication/dist/extension.js` |
| Scope `repo` gives read and write access to issues and comments in private and public repositories (GitHub OAuth scope docs). `public_repo` covers public repositories only. | GitHub documentation, from knowledge; not re-fetched this session |

## R11 — Closing an issue (FR-013)

- **Decision**: an open issue thread has a **Close Issue** button in the
  thread title bar (`comments/commentThread/title`,
  `commentThread == issue.open`). Thread `contextValue` is `issue.open` or
  `issue.closed`, so the button never appears on a closed issue or a draft.
  - GitHub: `PATCH {api}/repos/{owner}/{repo}/issues/{n}` with
    `{"state": "closed"}`.
  - GitLab: `PUT {api}/projects/{P}/issues/{iid}` with
    `{"state_event": "close"}`.
  - Sign-in first, then `withDelayedProgress('Closing issue…')` (VII).
  - On success the cached issue's state becomes `closed`. With the state
    filter `open` the thread is disposed (SC-004); otherwise it is re-dressed
    as Resolved / `issue.closed`.
  - On failure: message (R8, always shown), thread unchanged.
- **No confirmation dialog**: VS Code's own resolve actions don't ask, and a
  closed issue can be reopened in the tracker.
- **Alternatives**: using the thread's own resolve checkbox
  (`CommentThreadState` toggled by the user) was rejected: the stable API
  gives no event when the user toggles it.

## R12 — Open in Browser (FR-016)

- **Decision**: every issue thread (`commentThread =~ /^issue\./`) has an
  **Open in Browser** button in the thread title bar. It calls
  `vscode.env.openExternal` with the issue's web URL, read from the API
  (GitHub `html_url`, GitLab `web_url`) into `Issue.url`.
- **Check before opening**: the URL is opened only if it parses, its protocol
  is `https:` and its hostname equals the remote's hostname. Otherwise a
  message says the link was not opened. The tracker's answer is untrusted
  (constitution IX), so a tampered `html_url` can't send the user elsewhere.
- No sign-in and no request: the URL is already in the cached issue.
- **Alternatives**: building the URL from host and project was rejected
  because GitLab instances under a path (`https://host/gitlab/…`) and
  GHE.com would need special cases the API answer already solves.
