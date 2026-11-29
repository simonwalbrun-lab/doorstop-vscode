# Quickstart

After the [installation](installation.md):

1. Open the **Doorstop** view in the activity bar. It has two parts: **Explorer** (documents and items) and **Commands** (project-wide actions).
2. In an empty folder, click **Create Document** in the **Commands** view, enter a prefix (e.g. `REQ`), pick a parent document or none, and choose the folder for the document.
3. Click **Add Item** (`+`) on the document row. The new item opens in the editor.
4. Create a second document (e.g. `TST` with parent `REQ`), add an item and put the UID of the first item under `links:`. `F12` on the UID jumps to it.
5. Open the Problems panel (`Ctrl+Shift+M`) to see what Doorstop's validation reports.

From here, see the [features](../features/explorer.md).

## How it behaves

- In a folder that contains a Doorstop project (a `.doorstop.yml` file), the extension starts a local Doorstop server in the selected Python environment by itself. Every view reads and changes your requirements through this server, so all changes are made by Doorstop itself.
- In a folder without a project, nothing starts until you create the first document; then the extension connects without a window reload.
- **Create Document** refuses to run in a folder that is not under git version control and creates nothing.
- Any operation that takes longer than one second shows a progress notification. **Doorstop: Restart Extension** restarts the server if something gets stuck.
