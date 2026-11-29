# Document View

The Document View shows a whole document, a section of it, or a filter result as one Markdown file. You edit headers and text there; saving writes back to the individual item files.

![A document opened as one Markdown file, one heading per item](../images/15_document_view.png)

## How to use

1. In the Explorer, click **Open as document** on a document row (or on a section row to open only that section). From the Command Palette, use **Doorstop: Open Document View**. From a filter result, use **Open as document** (see [Filters](filters.md)).
2. Edit an item's heading or the text below it.
3. To add an item, click **+ New item below** above an item, type the heading and text, and save. **Cancel** removes the placeholder.
4. To delete an item, delete its block and save.
5. Press `Ctrl+S` to save.
6. Use **Review**, **Derive**, **Link**, problems, hover and `F12` inside the view as in an item file.
7. To edit other header fields (e.g. `status`, `ref`) in the view, list them in the setting `doorstop.documentView.fields`. They show up the next time a view opens.
8. If the files changed on disk, run **Doorstop: Reload Document View from Disk**.

## How it behaves

- The view is not a file; nothing is written until you save.
- On save, only items you changed are written, through Doorstop. Deleting items asks for confirmation first.
- If you break the block structure (e.g. remove an item's heading line), the problem is marked and the quick fix **Restore block structure** repairs it.
- Opening a document that is already open in a view switches to that view instead of opening a second one.
- Fields like `level`, `links` and `reviewed` cannot be edited in the view; a field listed in `doorstop.documentView.fields` is shown only for items that already have it.
- Undo, find/replace and the other editor features work as in any file.
