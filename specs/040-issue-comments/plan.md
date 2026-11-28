# Implementation Plan: Item Comments via Issue Tracker

**Branch**: `040-issue-comments` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/040-issue-comments/spec.md`

## Summary

Issues on GitHub or GitLab are shown as native VS Code comment threads on line
0 of the item file whose UID the issue title names, according to a configurable
template. All tracker access is direct REST calls with Node's built-in
`fetch`. The token comes from a VS Code sign-in session (`vscode.authentication`):
built-in `github` / `github-enterprise`, or GitLab Workflow's `gitlab`. The
extension never stores a token and sends it only to the session's host. The
tracker and sign-in provider are worked out from the `origin` remote in the
git config file and from the available sign-in accounts. No command line tool
or child process is used. Issues are listed once per
window and filtered by state and labels; comments are loaded per matched issue.
Replying adds a comment. The gutter "+" creates a new issue whose text is the
item file in a code block, then adds the typed text as its first comment. A reply or
issue that could not be sent stays as a "Not sent" draft with a Resend button.
An issue thread has Close Issue (open issues only) and Open in Browser buttons
in its title bar. The whole
feature lives in the extension: it reads no Doorstop data except the UID in the
file name and, when creating an issue, the item file's raw text; it makes no
server request.

## Technical Context

**Language/Version**: TypeScript on the VS Code Extension API (`engines.vscode
^1.97.0`). No server change.

**Primary Dependencies**:

- VS Code Comments API and `vscode.authentication` (`getAccounts`,
  `getSession`).
- Node's global `fetch`.
- Built-in GitHub sign-in.
- For GitLab, the user-installed GitLab Workflow extension (sign-in only; not
  declared as an `extensionDependency`, because GitHub users don't need it).

No new packages.

**Storage**: none. In-memory caches only (data-model.md).

**Testing**: vscode-test label `issueComments` (new,
`src/test/issueTracker.test.ts`, `src/test/issueComments.test.ts`), using a fake `auth`, a fake `fetch`, and a
`.git/config` written by the test (research R9).

**Target Platform**: VS Code desktop, Windows and Linux CI.

**Project Type**: VS Code extension.

**Performance Goals**: SC-003, 50 comments in under 2 s. With the fake `fetch`
this is dominated by thread rendering, measured in the test with a 50-comment
canned issue. The real network time is outside our control.

**Constraints**: no stored token; a token only goes to its session's host; no
child process; untrusted workspace or feature off means 0 sign-in and 0 HTTP
calls; at most one message per cause per window.

**Scale/Scope**: 2 new modules:

- `src/issueTracker.ts` (~220 lines): git-config remote parsing, provider and
  account choice, `fetch` calls with pagination, JSON and error mapping.
- `src/issueComments.ts` (~220 lines): controller, matching, caches, commands,
  settings.

Changes elsewhere: `extension.ts` (register), `package.json` (5 settings,
6 commands, 5 menu entries), `.vscode-test.mjs` (label), README and CHANGELOG.

## Constitution Check

| Principle | Status | How |
| --- | --- | --- |
| I. Server is source of truth | PASS | No Doorstop parsing or mutation. The item's UID comes from the file name inside a document folder (`uidFromItemPath` + `inDoorstopDocument`), the rule the extension already uses. A new issue copies the item file's text as saved, unparsed (R6). Issue data is not Doorstop data. No server request, so no lock and no cancellation point. |
| II. No reinvention | PASS | Doorstop has no comments or issue-tracker feature. |
| III. Error handling | PASS | Every sign-in failure (GitLab Workflow missing, not signed in, access not granted or denied, unknown self-hosted host) and every HTTP failure (401, 403, rate limit, 404/410, cross-origin redirect, offline) maps to a message with a way out (research R8). Failed reply or create keeps the text as a "Not sent" draft with Resend (R7); a failed close leaves the thread unchanged (R11). The item file stays usable. |
| IV. No unjustified dependencies | PASS | No npm or Python package. HTTP uses Node's built-in `fetch`; sign-in uses the VS Code API. GitLab Workflow is a VS Code extension the user installs for GitLab sign-in (spec FR-002), not a package dependency, and is not declared in `extensionDependencies`. |
| V. Typed, linted, tested | PASS | `npm run compile`. No server change, so pylint and pytest are untouched. |
| VI. CI-runnable test | PASS | `issueComments` suite: fake `auth`, fake `fetch`, `.git/config` written by the fixture, temp project, no network, no child process. |
| VII. Visible long operations | PASS | Refresh, reply, create, Resend and close run in `withDelayedProgress` ("Loading issue comments…", "Sending comment…", "Creating issue…", "Closing issue…"); sign-in and prompts happen before the progress starts. Open in Browser makes no request. Loading on file open is untriggered background work and is exempt. |
| VIII. Traceable tests | PASS | Every FR-001…FR-016 has a test with `// Spec 040 FR-…` (quickstart table). |
| IX. Untrusted content | PASS | Comment Markdown is never trusted (FR-011). No webview. Open in Browser opens the tracker's issue URL only if it is `https` on the remote's hostname (R12). Credentials: the extension stores no token (no settings, no `context.secrets`, no logs) and reads it from the VS Code session for each call. A token is sent only to the API origin of the host its session belongs to, because the account is matched on the remote's host, and cross-origin `next` links and redirects are refused. So a hostile `origin` can name a host but can't receive another host's token. No new setting selects an endpoint or credential; GitHub Enterprise hosts come from VS Code's own `github-enterprise.uris` / `.uri`. `vscode.workspace.isTrusted` is checked before reading git config, requesting a session or sending a request. Known violation unchanged: `package.json` lacks `capabilities.untrustedWorkspaces`; it is extension-wide and out of this spec's scope. |
| X. Activation never blocks | PASS | The controller and commands are registered synchronously. No session is requested and nothing is fetched during activation; that starts on the first item-file open. Every disposable (controller, listeners for configuration, `authentication.onDidChangeSessions` and documents) goes into `context.subscriptions`. No child process is started. Every `fetch` has a 30 s abort timeout, so no request outlives its call. |
| XI. Fast on large projects | PASS | Call counts are in contracts/tracker-api.md and are independent of the item count. Opening a file makes 0 Doorstop-server requests and uses the cached issue list. |
| XII. Native UX | PASS | Native Comments API, input boxes, notifications. Commands are in category `Doorstop`; reply, create, resend, close and open-in-browser are hidden from the palette on purpose, because they need a thread or comment; they appear as inline buttons on the thread or draft. No new logging: messages go to the user. Known violation (no `LogOutputChannel`) unchanged. |

Post-design re-check (also after the Resend / Close / Open in Browser
additions): still PASS. The design added no dependency, webview, server
endpoint, timer or child process.

## Project Structure

### Documentation (this feature)

```text
specs/040-issue-comments/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tracker-api.md
│   └── commands-settings.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── issueTracker.ts      # new: remote → TrackerTarget, sessions, fetch calls, JSON + error mapping
├── issueComments.ts     # new: CommentController, matching, caches, commands, settings
├── extension.ts         # register issueComments in activate()
└── test/
    ├── issueTracker.test.ts    # new, label issueComments (tracker module)
    ├── issueComments.test.ts   # new, label issueComments (controller)
    └── issueFakes.ts           # new, fake auth / fetch / prompts / project
package.json             # settings, commands, menus
.vscode-test.mjs         # label issueComments
README.md, CHANGELOG.md
```

**Structure Decision**: two flat modules in `src/`, like `statusReport.ts`.
`issueTracker.ts` takes `TrackerDeps` (research R9)
as a parameter, so it can be tested without network or sign-in.

## Complexity Tracking

No violations to justify.
