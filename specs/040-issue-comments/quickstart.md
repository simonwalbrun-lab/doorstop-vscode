# Quickstart: Item Comments via Issue Tracker

## Automated (CI)

```text
npm run compile
npm test -- --label issueComments
```

The `issueComments` label (`src/test/issueTracker.test.ts`,
`src/test/issueComments.test.ts`) builds a
temporary Doorstop project with a `.git/config` whose `origin` the test sets.
It drives the feature through a fake `auth` (sessions with token `t0k`) and a
fake `fetch` returning canned REST JSON (research R9). There is no network,
no sign-in, and no child process.

| Scenario | Expect |
| --- | --- |
| `origin = https://github.com/acme/reqs.git`; open `REQ-001.yml`; fake returns the issue `REQ-001: wording` with 2 comments | 1 thread, 3 comments in order, with author and time; `getSession('github', ['repo'], …)` |
| Open `REQ-002.yml`, no matching issue | 0 threads |
| Two matching issues for `REQ-001` | 2 threads (FR-014) |
| GitHub list contains a pull request | not shown |
| Reply "ok" | `POST https://api.github.com/repos/acme/reqs/issues/1/comments` with `{"body":"ok"}` and `Authorization: Bearer t0k`; thread shows it |
| Create on `REQ-002` with summary "check" and labels `review` | `POST …/issues` with title `REQ-002: check`, labels `["review"]` and body = `REQ-002.yml` in a `yaml` fence; then `POST …/issues/7/comments` with the typed text (FR-006) |
| Create succeeds, first comment fails, then Resend | one `POST …/issues`; the thread shows the issue and a "Not sent" reply; Resend posts only the comment (FR-010) |
| state = open, one closed issue | closed issue not shown |
| filterLabels = `["review"]` | only issues labelled `review` are shown |
| Two pages (`Link: rel="next"`) | both pages shown |
| `next` link to another origin | not followed; token never sent there; message |
| `origin = git@ghe.example.com:acme/reqs.git`, `github-enterprise.uris = ["https://ghe.example.com"]`, accounts `a - ghe.example.com`, `b - other.example.com` | `getSession('github-enterprise', ['repo'], {account: a…})`; calls go to `https://ghe.example.com/api/v3/…` |
| `origin = https://gitlab.example.org/grp/sub/repo.git`, GitLab account `u - https://gitlab.example.org` | `getSession('gitlab', ['api'], {account})`; `GET https://gitlab.example.org/api/v4/projects/grp%2Fsub%2Frepo/issues…`; `opened` → open; system notes dropped |
| Self-hosted host in neither the GitHub Enterprise setting nor the GitLab accounts | 0 sessions requested, 0 fetches; one message naming both ways out |
| GitLab remote, GitLab Workflow not installed | message names `gitlab.gitlab-workflow` |
| Silent `getSession` returns `undefined` | message with [Sign in]; 0 fetches |
| `getSession` rejects (access denied) | message says Refresh asks again |
| Fetch answers 401 | message "sign-in is no longer valid" with [Sign in again]; typed reply kept |
| Fetch answers 403 with `x-ratelimit-remaining: 0` | rate-limit message |
| Fetch rejects (offline) | "Can't reach {host}" |
| Same cause twice on two file opens | message shown once |
| enabled = false | 0 threads, 0 `auth` calls, 0 `fetch` calls |
| Untrusted workspace | 0 `auth` calls, 0 `fetch` calls, one message |
| Comment body `[x](command:workbench.action.quit)` | Markdown `isTrusted` is not true |
| `.git` is a file `gitdir: …/worktrees/w` with `commondir` | remote read from the common `config` |
| Change `state` / `filterLabels` while a file is open | threads update without reload (FR-008) |
| Fake adds a comment, then run Refresh | issue list and comments fetched again; new comment shown (FR-009) |
| Open the same item in the document view | no thread and no commenting range there (FR-012) |
| Registered commands | no `doorstop.issueComments.*` command reopens or relabels an issue (FR-013) |
| Reply fails offline, then Resend with the fake online | same `POST …/comments` body; draft replaced by the comment (FR-010) |
| Create fails offline, then Resend | `POST …/issues` with the same title and labels, no prompt asked (FR-010) |
| Resend fails again | draft stays "Not sent"; message shown again |
| Close Issue on an open thread, state = open | `PATCH …/issues/1` `{"state":"closed"}` (GitLab: `PUT …/issues/1` `{"state_event":"close"}`); thread gone (FR-013) |
| Close Issue, state = all | thread shown Resolved, no Close button (`issue.closed`) |
| Close fails (403) | message; thread unchanged |
| Open in Browser | `openExternal(https://github.com/acme/reqs/issues/1)`; 0 fetches (FR-016) |
| `html_url` on another host or `http:` | not opened; message |

## Manual (needs real accounts) `[manual]`

For each target below:

1. Open a Doorstop repo whose `origin` is on that host, with a project where
   you can create issues.
2. Do the target's sign-in setup.
3. Open an item file. Accept the sign-in or access prompt.
4. Click the gutter "+", type "first", and submit. Enter a summary and labels.
5. Expect an issue `{uid}:{summary}` with those labels in the tracker.
6. Comment on that issue in the browser, then run **Doorstop: Refresh Issue
   Comments**. Expect the new comment in VS Code.
7. Close the issue in the browser and refresh. Expect the thread to
   disappear (default filter: open).
8. Create another issue, click **Open in Browser**, and expect its page.
   Then click **Close Issue**; expect it closed in the browser.
9. Go offline, reply "later", expect "Not sent". Go online, click
   **Resend**; expect the comment in the browser.

| Target | Setup |
| --- | --- |
| github.com | none; VS Code asks to sign in to GitHub (scope `repo`) |
| GitHub Enterprise (GHE.com or Server) | add `https://{host}` to `github-enterprise.uris` (or `github-enterprise.uri` on VS Code < 1.141); VS Code asks to sign in to GitHub Enterprise |
| gitlab.com | install GitLab Workflow, run **GitLab: Authenticate**, sign in to gitlab.com; then allow Doorstop access when asked |
| Self-hosted GitLab | install GitLab Workflow, run **GitLab: Authenticate** with the instance URL and a personal access token with scope `api`; then allow Doorstop access |

Also check:

- Sign out in the Accounts menu and refresh. Expect the sign-in message.
- Deny the access prompt. Expect the "denied" message, and that Refresh asks
  again.
