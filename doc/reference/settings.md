# Settings

All settings are under **Settings** → **Extensions** → **Doorstop**, or search for `doorstop`. Settings meant for the whole team are best kept in the workspace's `.vscode/settings.json`.

![VS Code Settings editor filtered to Doorstop settings](../images/19_settings.png)

| Setting | Default | Effect |
| --- | --- | --- |
| `doorstop.problemReporting` | `automatic` | When problems are checked: `automatic` after every change, `onDemand` only on Refresh, `off` never. See [Validation](../features/validation.md). |
| `doorstop.problems` | all on | Problem kinds shown in the Problems panel and the Document View; untick a kind to hide it. |
| `doorstop.newDocument.itemFormat` | `yaml` | File format (`yaml` or `markdown`) of items in documents created afterwards with **Create Document**. |
| `doorstop.newDocument.separator` | none | Separator between prefix and number in new documents' UIDs, e.g. `-` for `REQ-001`. |
| `doorstop.newDocument.digits` | `3` | Number of digits in new documents' UIDs. |
| `doorstop.publish.template` | empty (Doorstop's) | Template for HTML and LaTeX publishing, from the document's `template` folder. See [Publishing](../features/publishing.md). |
| `doorstop.publish.noChildLinks` | off | Publish without child links (Doorstop's `--no-child-links`). |
| `doorstop.documentView.fields` | none | Header fields editable in [Document Views](../features/document-view.md), in this order. |
| `doorstop.foldYamlHeaderOnOpen` | off | Fold the YAML header of Markdown items when they open, also in peek editors. |
| `doorstop.quickEntry.valueLists` | none | Values offered per field, e.g. `{"status": ["Draft", "Approved"]}`. See [Editor](../features/editor.md). |
| `doorstop.quickEntry.dateTimeFields` | none | Fields whose first suggestion is the current date and time (`YYYY-MM-DDThh:mm`). |
| `doorstop.quickEntry.suggestUsedValues` | on | Offer values a field already has in other items (not for fields with a value list or date/time). |
| `doorstop.matrix.presets` | none | Named matrix cell sections, picked with `preset: <name>`. See [Test Report Matrix](../features/test-report-matrix.md#presets). |
| `doorstop.attachments.storage` | `assets` | Where pasted or dropped files go: `assets` or `objectStorage`. See [Attachments](../features/attachments.md). |
| `doorstop.attachments.objectStorage.thresholdMB` | `10` | Larger files go to object storage; `0` uploads every file. |
| `doorstop.attachments.objectStorage.endpoint` | none | Object storage URL. **User setting only**; workspace values are ignored. |
| `doorstop.attachments.objectStorage.bucket` | none | Bucket for uploads. |
| `doorstop.attachments.objectStorage.prefix` | none | Prefix of every object key, e.g. `reports/`. |
| `doorstop.attachments.objectStorage.region` | `us-east-1` | Signing region; Garage: its `s3_region`. **User setting only**. |
| `doorstop.attachments.objectStorage.publicUrl` | none | Address readers open uploaded files from; empty uses `{endpoint}/{bucket}/{key}`. |
| `doorstop.issueComments.enabled` | on | [Issue comments](../features/issue-comments.md) in item files; off means no sign-in and no requests. |
| `doorstop.issueComments.titleTemplate` | `{uid}:{summary}` | Issue title for an item; must contain `{uid}`. |
| `doorstop.issueComments.labels` | none | Default labels for issues created from VS Code (changeable per issue). |
| `doorstop.issueComments.state` | `open` | Show `open`, `closed` or `all` issues. |
| `doorstop.issueComments.filterLabels` | none | Show only issues with at least one of these labels. |
| `doorstop.timing.enabled` | off | Timing log for extension developers. |
