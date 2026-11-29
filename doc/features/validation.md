# Validation

The extension runs Doorstop's own validation and shows each problem at the field that causes it, and in the Problems panel. Quick fixes review items and clear suspect links.

![Doorstop problems in the Problems panel](../images/09_problem_report.png)

## How to use

1. Open the Problems panel (`Ctrl+Shift+M`), or open an item: problems are underlined at the affected field.
2. Put the cursor on a "needs review" problem (the `reviewed:` line) and press `Ctrl+.`, then choose **Do Review**.
3. Put the cursor on a suspect link and press `Ctrl+.`, then choose **Clear Suspect Link** (this link) or **Clear All Suspect Links** (every suspect link of the item).
4. Click **Refresh** in the Explorer title bar to check again.
5. Click the **Problems** button in the Explorer title bar to cycle **Automatic** → **On demand** → **Off**.
6. Untick problem kinds you don't want to see in the setting `doorstop.problems`.

![Quick fix: Do Review and Clear Suspect Link](../images/08_review_and_clear.gif)

## How it behaves

- **Automatic** (default): a check runs after every change and when the workspace opens. **On demand**: only on **Refresh** or **Generate Status Report**; the last problems stay visible. **Off**: all problems are cleared and no check runs.
- Checks run in the background; you can keep editing, navigating and running actions. A newer change cancels a running check, and only the newest result is shown. A check that takes longer than one second shows a small indicator; one started by **Refresh** shows a cancellable progress notification.
- Broken links (unknown UID, link to an inactive item, external reference not found) are errors; link-health and review findings are warnings.
- **Do Review** and **Clear Suspect Link** write the review stamp or link stamps into the item file. If the file has unsaved changes, you are asked to save first.
- Disabled documents are not checked.
