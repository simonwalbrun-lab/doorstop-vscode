# Explorer

The Explorer shows every document and its items in the side bar, ordered by level, and the Commands view next to it holds the project-wide actions.

![Doorstop Explorer with documents and their items](../images/08_explorer_view.png)

![Commands view with Create, Reorder, Import, Export and Publish](../images/07_explorer_commands.png)

## How to use

1. Click an item to open its file. Expand a document or a section to see the items below it.
2. Use the buttons on a row (hover over it):
   - **Add Item** (`+`) adds a new item to the document, after the selected item.
   - **Open as document** opens the document or section in the [Document View](document-view.md).
   - **Show Call Hierarchy** shows what the item links to and what links to it (see [Navigation](editor.md#navigation-and-traceability)).
   - **Link Items** links the item to another item you pick.
   - The eye button on a document row disables or enables that document.
3. Right-click an item for **Add Item**, **Derive Requirement**, **Review**, **Clear Suspect**, **Link Items** and **Add to Diagram**. Right-click a document for **Review** of the whole document.
4. Use the buttons in the Explorer title bar:
   - **Refresh** reloads the project and checks it for problems.
   - **Disable/Enable Auto-Reveal** controls whether the tree jumps to the item you open in the editor.
   - The **Problems** button cycles **Automatic** / **On demand** / **Off** (see [Validation](validation.md)).
   - **Fold YAML header on open** switches header folding for Markdown items (see [Editor](editor.md)).
5. Click an entry in the **Commands** view:
   - **Create Document** - new document with prefix, parent and folder.
   - **Reorder Document** - automatic, or manual: you edit a generated index file and confirm **Apply Reorder**.
   - **Import** / **Export** - items from or to a file in a format Doorstop supports.
   - **Publish** - see [Publishing](publishing.md).
   - **Generate Status Report** - a Markdown report with charts of items, problems and changes.
   - **New Diagram** - see [Canvas](canvas.md).

![Navigating the Explorer: the tree follows the item opened in the editor](../images/06-treeview-navigation.gif)

## How it behaves

- **Add Item**, **Derive Requirement**, **Link Items**, **Review** and **Clear Suspect** write to the item files on disk; a new item opens in the editor.
- Disabling a document creates Doorstop's `.doorstop.skip` file in its folder. The document and all its child documents appear disabled; they are not checked for problems and the extension does not change them. Enabling removes the file for that document only - its children stay disabled. A child cannot be enabled while its parent is disabled.
- A `.doorstop.skip` file added or removed outside VS Code is picked up by the tree.
- With auto-reveal on, the tree selects the item of the file you open. The setting is kept across restarts.
- **Generate Status Report** checks the project, writes `doorstop-status.md` in the workspace root (overwriting an existing one) and opens it. It holds the generation time, items per document, problems per document and, in a git repository, how often requirements changed.
- Starting a command again while it is still running does not start a second run; you are told it is already running.
