# Data Model: Item Comments via Issue Tracker

Everything here lives in memory in the extension. Nothing is written to the
repository or to settings.

## TrackerTarget

Resolved once per window (research R3).

| Field | Type | Notes |
| --- | --- | --- |
| kind | `'github' \| 'gitlab'` | REST dialect (contracts/tracker-api.md) |
| authProvider | `'github' \| 'github-enterprise' \| 'gitlab'` | VS Code sign-in provider id (research R3) |
| scopes | string[] | `['repo']` for GitHub, `['api']` for GitLab |
| host | string | from the `origin` remote, e.g. `github.com`, `gitlab.example.org` |
| project | string | `owner/repo` or `group/sub/repo` (GitLab: URL-encoded in calls) |
| apiBase | string | built from the session's host; the only origin a token is sent to |
| account | `AuthenticationSessionAccountInformation \| undefined` | the account whose label ends in `" - {host}"`; undefined for `github` |

There is no token field. A token is read from the session for each call and
is not kept.

## Issue

| Field | Type | GitHub source | GitLab source |
| --- | --- | --- | --- |
| number | number | `number` | `iid` |
| title | string | `title` | `title` |
| body | string | `body` (null → "") | `description` (null → "") |
| state | `'open' \| 'closed'` | `state` | `state` (`opened` → open) |
| labels | string[] | `labels[].name` | `labels` |
| author | string | `user.login` | `author.username` |
| createdAt | string (ISO) | `created_at` | `created_at` |
| url | string | `html_url` | `web_url` |

`url` is opened only if it is `https` on the remote's hostname (research
R12). GitHub list entries that have `pull_request` are dropped.

## Comment

| Field | Type | GitHub | GitLab |
| --- | --- | --- | --- |
| author | string | `user.login` | `author.username` |
| body | string | `body` | `body` |
| createdAt | string | `created_at` | `created_at` |

GitLab notes with `system: true` (label changes and other events) are dropped.

## Thread (VS Code `CommentThread`)

- One thread per matching issue on line 0 of the item file.
- Comments: the issue body first, then the comments oldest first.
- Each comment is shown as untrusted Markdown (FR-011).
- `label` = issue title, a space, then `#number`.
- `state` = Resolved when the issue is closed. This is display only; closing
  goes through the Close Issue button (FR-013, research R11).
- `contextValue` = `issue.open` or `issue.closed` for a thread with an issue;
  unset for a thread still being created.

## Draft ("Not sent" comment)

A comment with `contextValue: 'draft'` and label "Not sent", in Preview mode
(research R7). A `WeakMap` from the draft comment to what Resend sends:

| Field | Type | Notes |
| --- | --- | --- |
| thread | CommentThread | the thread the draft sits in |
| body | string | the typed text; for a create draft it becomes the first comment, not the issue text |
| title | string \| undefined | create only; set once the prompts were answered |
| labels | string[] \| undefined | create only; as chosen in the prompt |

A reply draft is recognised by its thread having an issue. Drafts live only
in memory and disappear when the file is closed.

## Settings (all `resource` scope; none selects an endpoint or credential)

The GitHub Enterprise hosts are read from VS Code's own
`github-enterprise.uris` / `github-enterprise.uri` (research R3). This
extension adds no host setting.

| Key | Type | Default | FR |
| --- | --- | --- | --- |
| `doorstop.issueComments.enabled` | boolean | `true` | FR-015 |
| `doorstop.issueComments.titleTemplate` | string, must contain `{uid}` | `"{uid}:{summary}"` | FR-003 |
| `doorstop.issueComments.labels` | string[], defaults that pre-fill the label prompt | `[]` | FR-007 |
| `doorstop.issueComments.state` | `open \| closed \| all` | `open` | FR-008 |
| `doorstop.issueComments.filterLabels` | string[] (any-of; empty = all) | `[]` | FR-008 |

## Caches (cleared by Refresh, by a setting change, or when the extension is disabled)

- `target`: TrackerTarget, an error, or not resolved yet.
- `issues`: Issue[] for the current state filter.
- `comments`: Map from issue number to Comment[].
- `shownMessages`: Set of message causes already shown in this window.

## Matching rule (FR-003)

An issue belongs to item `U` when its title matches
`^escape(template)$`, with `{uid}` replaced by `escape(U)` and `{summary}`
replaced by `.*`.
