# Editor

Help while editing an item file, and navigation along the links between items in both directions.

![Autocompletion of links in an item file](../images/05_autocomplete.gif)

## How to use

1. **Derive**: in an item with a `derived:` field, click **+ Derive Requirement** above it and pick the target document. The same is available as **Derive Requirement** in the Explorer context menu.
2. **Link autocomplete**: inside `links:`, start typing or press `Ctrl+Space`. Recently viewed items come first.
3. **Quick entry**: after a header field name (e.g. `status:`), press `Ctrl+Space` for values:
   - from a value list in `doorstop.quickEntry.valueLists`, e.g. `{"status": ["Draft", "Approved"]}`,
   - the current date and time for fields in `doorstop.quickEntry.dateTimeFields`,
   - values other items already use (`doorstop.quickEntry.suggestUsedValues`).
   Put these settings in the **Workspace** tab (`.vscode/settings.json`) to share them with your team. Quick entry also works in the Document View and filter notebooks.
4. **Fold the YAML header** of Markdown items with the fold arrow, or turn on **Fold YAML header on open** in the Explorer title bar.

## How it behaves

- Derive creates a new item in the chosen document, linked to the current one, and writes it to disk.
- Completion only inserts text into the editor; nothing is saved until you save.
- A field with a value list is offered only those values. Values with characters YAML treats specially are quoted.
- With folding on open, headers are folded also in the peek editor of references and the call hierarchy; a header you unfolded stays unfolded when you switch tabs.

## Navigation and traceability

![Peek references of a requirement](../images/10_editor_in_editor_references.png)

### How to use

1. Put the cursor on a UID (e.g. in `links:`) and press `F12` to open that item. `Alt+Left` takes you back.
2. In an item file, press `Shift+F12` to list every item that links to it.
3. Hover over a UID to preview that item, including its links.
4. To trace up- and downstream, click **Show Call Hierarchy** on an item in the Explorer, or right-click in an item file and choose **Show Call Hierarchy**. Expand entries to follow the chain further; click an entry to open it.

![Show Call Hierarchy on an item in the Explorer](../images/11_reference_call_entry_point.png)

![Call hierarchy of a requirement, upstream and downstream](../images/12_refence_call.png)

### How it behaves

- Navigation, hover and the call hierarchy only read; they change nothing on disk.
- A UID-shaped text that does not name an existing item is not a link; `F12` does nothing there.
- With auto-reveal on, the Explorer follows the item you navigate to.
