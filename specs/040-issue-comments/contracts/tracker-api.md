# Contract: Tracker REST API calls

Every call uses Node's global `fetch` with:

- `signal: AbortSignal.timeout(30000)`
- `redirect: 'manual'`. At most 3 redirects are followed, and only to the
  same origin (research R2).

The token comes from the VS Code session (research R3) and is used only for
that call. `{api}` is the API base for the session's host. `{owner}/{repo}`
and `{P}` (GitLab project path, URL-encoded, e.g. `group%2Fsub%2Frepo`) come
from the `origin` remote.

## Sign-in sessions

| Tracker | Provider id | Scopes | Account chosen by | `{api}` |
| --- | --- | --- | --- | --- |
| github.com | `github` | `['repo']` | VS Code (no account passed) | `https://api.github.com` |
| GHE.com (`*.ghe.com`) | `github-enterprise` | `['repo']` | account label ending `" - {host}"` (any account before VS Code 1.141) | `https://api.{sub}.ghe.com` |
| GitHub Enterprise Server | `github-enterprise` | `['repo']` | as above | `https://{host}/api/v3` |
| gitlab.com and self-hosted GitLab | `gitlab` (GitLab Workflow) | `['api']` | account label ending `" - {instanceUrl}"` | `{instanceUrl}/api/v4` |

## Headers

| Tracker | Headers |
| --- | --- |
| GitHub, GHE | `Authorization: Bearer {token}`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, and `Content-Type: application/json` when a body is sent |
| GitLab | `Authorization: Bearer {token}`, `Accept: application/json`, and `Content-Type: application/json` when a body is sent |

## GitHub and GitHub Enterprise

| Action | Method and path | Body |
| --- | --- | --- |
| List issues | `GET {api}/repos/{owner}/{repo}/issues?state=open\|closed\|all&per_page=100` | — |
| List comments | `GET {api}/repos/{owner}/{repo}/issues/{n}/comments?per_page=100` | — |
| Reply | `POST {api}/repos/{owner}/{repo}/issues/{n}/comments` | `{"body": text}` |
| Create issue | `POST {api}/repos/{owner}/{repo}/issues` | `{"title", "body": fenced item file, "labels": [..]}`, then the Reply call with the typed text |
| Close issue | `PATCH {api}/repos/{owner}/{repo}/issues/{n}` | `{"state": "closed"}` |

List entries with a `pull_request` key are dropped.

## GitLab

| Action | Method and path | Body |
| --- | --- | --- |
| List issues | `GET {api}/projects/{P}/issues?per_page=100[&state=opened\|closed]` | — |
| List notes | `GET {api}/projects/{P}/issues/{iid}/notes?sort=asc&per_page=100` | — |
| Reply | `POST {api}/projects/{P}/issues/{iid}/notes` | `{"body": text}` |
| Create issue | `POST {api}/projects/{P}/issues` | `{"title", "description": fenced item file, "labels": "a,b"}`, then the Reply call with the typed text |
| Close issue | `PUT {api}/projects/{P}/issues/{iid}` | `{"state_event": "close"}` |

`opened` is mapped to `open`. Notes with `system: true` are dropped.

## Pagination

List calls follow `Link: <…>; rel="next"` until it is absent. A `next` URL
whose origin differs from `{api}` is not followed, and the call fails per
research R8.

## Requests per user action (constitution XI)

| Action | Calls |
| --- | --- |
| First item file opened in a window | 1 git-config file read, 1 `getAccounts` (GitHub Enterprise and GitLab only), 1 silent `getSession`, 1 issue list (all pages), k comment lists |
| Each later item file opened | k comment lists (k = matching issues not cached yet) |
| Refresh | 1 `getSession`, 1 issue list, plus k comment lists for open item files |
| Reply | 1 `getSession`, 1 POST |
| Create | 2 `getSession`, 1 file read, 2 POST (issue, then first comment) |
| Resend | as the reply or create it repeats (create from a cancelled prompt asks the prompts first) |
| Close | 1 `getSession`, 1 PATCH (GitHub) / PUT (GitLab) |
| Open in Browser | 0 (URL from the cached issue) |
| Feature off or workspace untrusted | 0 |

The number of calls never depends on how many items the project has. Opening
a file in a Doorstop document makes no Doorstop-server request. Nothing runs a
child process.

## Errors

Mapped as in research.md R8. A failed call never throws into VS Code
unhandled: the caller shows the message, and for reply or create it keeps the
typed text as a "Not sent" draft with Resend (research R7). A failed close
leaves the thread unchanged (research R11).
