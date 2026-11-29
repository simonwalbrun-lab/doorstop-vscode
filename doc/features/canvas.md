# Canvas

The canvas places requirements on a board, shows their links and lets you edit links visually. A canvas is saved as a `*.doorstop.json` file.

![Canvas with items, their links and the ghost preview of linked items](../images/00_canvas_with_ghost.gif)

## How to use

1. Click **New Diagram** in the Commands view (or run **Doorstop: New Diagram**) and choose a file name. An existing `*.doorstop.json` opens in the canvas when you click it.
2. Add items: right-click an item in the Explorer and choose **Add to Diagram**, or drag a requirement onto the canvas.
3. Right-click an item on the canvas:
   - **Add Link to...** - then click the item it should link to.
   - **Add Linked Item...** - creates a new item in a document you pick, already linked.
   - **Remove from Diagram** - removes it from the canvas only.
4. Right-click a link and choose **Remove Link**.
5. Click **Ghost Preview** to see every item linked to the items on the canvas. Right-click a ghost item and choose **Add to Diagram** to keep it. **Exit Ghost Preview** hides the ghosts.
6. Use **Grid Layout** or **Hierarchical Layout** to arrange the items, **Show Headings** / **Hide Headings** for the labels, and **Legend** for the document colors.
7. Click an item to open its file in a preview tab beside the canvas; double-click to open it in a normal tab. Save the canvas with `Ctrl+S`.

## How it behaves

- **Add Link to...**, **Add Linked Item...** and **Remove Link** change the item files on disk immediately, through Doorstop. **Remove from Diagram** does not change any item.
- The `*.doorstop.json` file stores only which items are on the canvas and where. Items you place never move on their own; ghost items are arranged automatically around them.
- Items are colored by document. If an item file was moved, the canvas finds it by its UID and updates the stored path; items that no longer exist are kept and reported.
