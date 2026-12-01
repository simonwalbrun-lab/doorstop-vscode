# Contract: Actions and Observations

Used identically by scripted tests, the MCP server and replay (FR-009). Module:
`e2e/harness/api.ts`, exporting `perform(run, action)` and
`observe(run, observation)`.

Every action waits up to 5 s for its target. After an action, the next
observation of any area waits until that area has settled (research R4).

## Actions

| `kind` | Parameters | Does |
|---|---|---|
| `tree.expand` | `path: string[]` (row labels from the root) | Expands the row in `doorstop.treeView` |
| `tree.select` | `path` | Clicks the row |
| `tree.contextMenu` | `path`, `entry?: string` | Opens the row's context menu; with `entry`, picks that entry |
| `menu.pick` | `entry` | Picks an entry in the open context menu |
| `command.run` | `id: string` | Runs a command through the Command Palette; only IDs contributed in this repo's `package.json` |
| `quickpick.pick` | `label: string` | Picks an item of the open quick pick |
| `input.type` | `text: string` | Types into the open input box or quick pick filter and presses Enter |
| `dialog.pick` | `button: string` | Clicks a button of the open modal dialog |
| `key.press` | `key`: `Enter`, `Escape`, `Tab`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` | Presses the key in the focused element |
| `editor.open` | `path: string` | Opens a workspace file via Quick Open; path must stay inside the workspace copy |
| `editor.type` | `text: string`, `line?: number`, `column?: number` | Moves the cursor (1-based) if given, then types |
| `editor.save` | — | Saves the active editor |
| `codelens.click` | `title: string`, `line?: number` | Without `line`: clicks the only CodeLens with that title (several: error). With `line`: runs that line's lens through "Show CodeLens Commands for Current Line" |
| `hover.open` | `line: number`, `column: number` | Puts the cursor there and runs "Show Hover" (Ctrl+K Ctrl+I): no mouse coordinates |
| `webview.click` | `title: string` (tab title), `role: string`, `name: string` | Clicks the element with that ARIA role and accessible name |
| `webview.type` | `title`, `role`, `name`, `text: string` | Fills the element |
| `notebook.editCell` | `cell: number`, `text: string` | Replaces the cell's text; cells are reached by keyboard (the list is virtualized), confirmed by the status bar's "Cell n of m" |
| `notebook.runCell` | `cell: number` | Runs the cell ("Notebook: Execute Cell"; Ctrl+Enter would insert a cell in command mode) |

Errors (the action's result, recorded as `error`):

- `not allowed: <reason>`: the parameters break a restriction above.
- `target not found: <what>`: no matching element within 5 s.
- `crashed: <message>`: the window or extension host died.

## Observations

| `area` | Parameters | Value |
|---|---|---|
| `tree` | — | One line per row of `doorstop.treeView`: two spaces per level, the row's name, `[expanded]`, `[selected]` |
| `editor` | — | Visible lines of the active editor |
| `codelens` | — | One CodeLens title per line, top to bottom |
| `hover` | — | ARIA snapshot of the visible hover, or empty |
| `notifications` | — | ARIA snapshot of visible toasts, or empty |
| `quickInput` | — | ARIA snapshot of the open quick input, or empty |
| `menu` | — | ARIA snapshot of the open context menu, or empty |
| `webview` | `title` | ARIA snapshot of the webview's body |
| `notebookOutput` | — | ARIA snapshots of all outputs of the visible notebook, in screen order |
| `file` | `path` | File content, or the sorted entry names of a folder (one per line, folders end with `/`) |

An observation that does not settle within 10 s fails with
`<area> did not settle within 10 s`.

## Scripted test helpers

`e2e/harness/fixture.ts` extends Playwright's `test` with a `run` fixture
(launches on use, closes after the test). A check in a scripted test is
`await expectObservation(run, observation, expected)` (`expected`: exact string or RegExp). Like
Playwright's assertions it re-observes until the value matches or 10 s pass. Its failure message
names the step (the test's own counter), the expected and the actual value
(FR-007).
