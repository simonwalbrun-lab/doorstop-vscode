# Contract: Commands, menus and settings

## Commands (category `Doorstop`)

| Command | Title | Palette |
| --- | --- | --- |
| `doorstop.issueComments.refresh` | Refresh Issue Comments | shown when `config.doorstop.issueComments.enabled` |
| `doorstop.issueComments.reply` | Reply | hidden (`when: false`) |
| `doorstop.issueComments.create` | Create Issue | hidden (`when: false`) |
| `doorstop.issueComments.resend` | Resend (icon `$(sync)`) | hidden (`when: false`) |
| `doorstop.issueComments.close` | Close Issue (icon `$(pass)`) | hidden (`when: false`) |
| `doorstop.issueComments.openInBrowser` | Open in Browser (icon `$(link-external)`) | hidden (`when: false`) |

## Menus

| Menu | Command | `when` |
| --- | --- | --- |
| `comments/commentThread/context` | `doorstop.issueComments.create` | `commentController == doorstop-issues && commentThreadIsEmpty` |
| `comments/commentThread/context` | `doorstop.issueComments.reply` | `commentController == doorstop-issues && !commentThreadIsEmpty` |
| `comments/comment/title` (group `inline`) | `doorstop.issueComments.resend` | `commentController == doorstop-issues && comment == draft` |
| `comments/commentThread/title` (group `inline`) | `doorstop.issueComments.close` | `commentController == doorstop-issues && commentThread == issue.open` |
| `comments/commentThread/title` (group `inline`) | `doorstop.issueComments.openInBrowser` | `commentController == doorstop-issues && commentThread =~ /^issue\./` |

VS Code passes the `Comment` to `resend` and the `CommentThread` to `close`
and `openInBrowser`. When the feature is off the controller is disposed, so
none of these buttons can show (FR-015).

## Settings

See data-model.md, "Settings".

- When `enabled` is false, the controller is disposed: no threads, no gutter
  "+", no calls, no messages.
- When `enabled` becomes true, the controller is created again and the open
  item files are loaded.
- A `titleTemplate` without `{uid}` shows the R8 message once, and no threads
  are shown until it is fixed.
