# Doorstop Requirements Management for VS Code

Manage, view and navigate [Doorstop](https://doorstop.readthedocs.io/) requirements without leaving VS Code.
Every Doorstop command is available where you need it: in the explorer, in the editor and on a visual canvas.

<img src="doc/images/01_overview.png" alt="Overview: explorer, canvas, editor and problems panel" width=600>

**[Documentation](https://doorstop-vscode.readthedocs.io/)**: one page per feature, with screenshots.

## Quick Start

1. Install the [Python extension](https://marketplace.visualstudio.com/items?itemName=ms-python.python) and select a Python ≥ 3.9 environment
2. Open a git folder, with or without an existing Doorstop project
3. Accept the offer to install `doorstop-vscode-server` into that environment
4. Open the **Doorstop** view in the side bar - or **Create Document** to start

## Features

- **[Explorer](https://doorstop-vscode.readthedocs.io/en/latest/features/explorer/)**: documents and items in the side bar; add, derive, review, link, disable documents, status report
- **[Document View](https://doorstop-vscode.readthedocs.io/en/latest/features/document-view/)**: edit a whole document as one Markdown file; saving writes only the changed items
- **[Canvas](https://doorstop-vscode.readthedocs.io/en/latest/features/canvas/)**: place requirements on a board, edit links visually, ghost preview of linked items
- **[Editor](https://doorstop-vscode.readthedocs.io/en/latest/features/editor/)**: derive in one click, link autocomplete, quick entry of field values, `F12`, references and call hierarchy
- **[Validation](https://doorstop-vscode.readthedocs.io/en/latest/features/validation/)**: Doorstop's problems at the affected field, **Do Review** and **Clear Suspect Link** quick fixes
- **[Filters and Batch Edit](https://doorstop-vscode.readthedocs.io/en/latest/features/filters/)**: query items with YAML filters in notebooks and change the matches at once
- **[Test Report Matrix](https://doorstop-vscode.readthedocs.io/en/latest/features/test-report-matrix/)**: each test's result at each tag or commit, green when still valid
- **[Test Results and Attachments](https://doorstop-vscode.readthedocs.io/en/latest/features/attachments/)**: tick checkboxes, paste files and screenshots, optional MinIO / S3 upload
- **[Issue Comments](https://doorstop-vscode.readthedocs.io/en/latest/features/issue-comments/)**: discuss items in GitHub or GitLab issues, shown as threads in the item file
- **[Publishing](https://doorstop-vscode.readthedocs.io/en/latest/features/publishing/)**: HTML, LaTeX and PDF, with the traceability matrix, same output in CI

<img src="doc/images/00_canvas_with_ghost.gif" alt="Canvas with ghost preview" width=600>

## Requirements

- VS Code ≥ 1.97 with the Python extension
- Python ≥ 3.9 with `doorstop-vscode-server` ≥ 0.5.0 (installed on request)
- Node.js ≥ 18 - only for PDF publishing

## Links

[Documentation](https://doorstop-vscode.readthedocs.io/) · [Settings](https://doorstop-vscode.readthedocs.io/en/latest/reference/settings/) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/simonwalbrun-lab/doorstop-vscode/issues) · [License](LICENSE.md)
