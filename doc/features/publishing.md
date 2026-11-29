# Publishing

Publish documents as HTML, LaTeX or PDF, one at a time or all at once, including the traceability matrix. The same PDFs can be produced in a CI pipeline.

![Publish in the Commands view with the format choice](../images/18_publish.png)

## How to use

1. Click **Publish** in the Commands view (or run **Doorstop: Publish**).
2. Pick a document, or **All documents - one file each**, or **All documents - combined run**.
3. Pick the format: HTML, LaTeX or PDF.
4. Choose the destination folder.
5. Optional: set `doorstop.publish.template` to a template in the document's `template` folder, and `doorstop.publish.noChildLinks` to leave out child links.

## How it behaves

- Publishing writes output files to the destination only; the item files are not changed.
- When all documents are published, the output includes the traceability matrix with links across documents. A template kept next to one document is used for the others too.
- After an "All" run, a message names the output folder and how many documents were published. If one document fails, the run stops and the error names that document and the reason.
- Known limitation: Doorstop only looks for child links in the documents directly below an item's document, so a link that skips a document level or points outside the parent chain is missing from the traceability matrix and from the target's child links (the linking item's page still lists it).

## PDF

**PDF** writes one A4 PDF per document, plus `traceability.pdf` (landscape, scaled to fit) when publishing all documents. Page 1 has no header; later pages show the document name and a logo, and every page shows `Page N of M` (plus `Rev X` when the template's title block has an issue).

The PDF is printed from Doorstop's HTML by a headless browser. That HTML comes from the configured publish template, or from Doorstop's default HTML when none is set, so fonts and page breaks come from the template. The extension ships no template.

### Setup

The first PDF publish asks to add a `doorstop-pdf/` folder to the workspace with the export script, then installs its packages and a headless Chromium into it. This needs **Node.js ≥ 18 and npm** on PATH, in addition to Python with Doorstop. Commit `doorstop-pdf/`; its `node_modules` is git-ignored. Replace `doorstop-pdf/logo.svg` (or add a `logo.png`) to use your own logo, or delete it to show none. The extension always uses this copy, so local and CI output match, and never overwrites files that already exist in that folder.

### CI

CI runs the same script, so a pipeline produces the same PDFs. Page breaks only match exactly between your machine and the runner when the template brings its own fonts. With system fonts, such as Doorstop's default HTML, line and page breaks can differ between operating systems.

CI publishes with plain `doorstop publish`; add `--template <name>` if your project uses one and `--no-child-links` to match the `doorstop.publish.noChildLinks` setting. The server package (`doorstop-vscode-server`) pins the Doorstop version.

GitHub Actions:

```yaml
- uses: actions/setup-python@v5
  with:
    python-version: "3.12"
- run: pip install doorstop-vscode-server
- uses: actions/setup-node@v4
  with:
    node-version: 24
- name: Install PDF tooling
  working-directory: doorstop-pdf
  run: |
    npm ci
    npx playwright install --with-deps chromium
- run: doorstop publish all out --html
- run: node doorstop-pdf/export-pdf.mjs out out/pdf
- uses: actions/upload-artifact@v4
  with:
    name: pdf
    path: out/pdf
```

GitLab CI:

```yaml
publish-pdf:
  image: mcr.microsoft.com/playwright:v1.64.0-noble  # same version as doorstop-pdf/package.json
  script:
    - apt-get update && apt-get install -y python3-pip git
    - pip install --break-system-packages doorstop-vscode-server
    - (cd doorstop-pdf && npm ci)
    - doorstop publish all out --html
    - node doorstop-pdf/export-pdf.mjs out out/pdf
  artifacts:
    paths:
      - out/pdf
```
