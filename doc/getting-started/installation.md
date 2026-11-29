# Installation

The extension works on [Doorstop](https://doorstop.readthedocs.io/) projects: requirements stored as one file per item, grouped into documents, in a git repository.

## What you need

- VS Code 1.97 or later with the [Python extension](https://marketplace.visualstudio.com/items?itemName=ms-python.python)
- Python 3.9 or later, selected as the interpreter in VS Code
- The Python package `doorstop-vscode-server` 0.5.0 or later - the extension offers to install it
- Node.js 18 or later - only for [publishing PDFs](../features/publishing.md#pdf)
- A folder under git version control

## How to install

1. Install **Doorstop** from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=SimonWalbrun.doorstop).
2. Open a folder that is under git version control, with or without an existing Doorstop project.
3. Select a Python 3.9+ interpreter (Command Palette: **Python: Select Interpreter**).
4. If the interpreter does not have `doorstop-vscode-server` yet, a notification offers to install it. Click **Install**.

![First start: the offer to install doorstop-vscode-server and the Doorstop view in the side bar](../images/14_getting_started.png)

## How it behaves

- If the install fails, the notification says why; clicking **Install** again retries.
- To upgrade the server later, run `pip install --upgrade doorstop-vscode-server` in the selected environment, then **Doorstop: Restart Extension**.
