# Test Results and Attachments

Record test results in an item's text: tick task-list checkboxes and attach evidence from the clipboard. Large files can go to an S3-compatible object storage such as MinIO or Garage instead of the repository.

From clipboard to the `assets` folder:
![An item with a ticked test step and an inserted attachment link](../images/16_test_report_1.gif)

From clipboard to object storage, e.g. MinIO:
![Pasting a file into an item's text: it is uploaded to the object storage and a link is inserted](../images/16_test_report_2.gif)

## How to use

1. **Checkboxes**: in an item's text, click inside the `[ ]` of a task line (`- [ ] Login works`) to tick it; click again to untick. This also works in the Document View. Save as usual.
2. **Attachments**: in an item's text, paste a file copied in the file manager, paste a screenshot, or drag files in while holding **Shift** (without Shift, VS Code just opens the file).
3. **Object storage** (optional, for large files):
   1. Set `doorstop.attachments.storage` to `objectStorage`.
   2. In your **User** settings, set `doorstop.attachments.objectStorage.endpoint`, and `.region` if your storage needs another one than `us-east-1`.
   3. Set `.bucket`, optionally `.prefix`, `.thresholdMB` and `.publicUrl`.
   4. Run **Doorstop: Set Object Storage Credentials** once and enter your access keys.

   Step-by-step setups for [MinIO](#minio) and [Garage](#garage) are below.

## How it behaves

Ticking a checkbox changes only the editor text; undo works and nothing is written until you save.

### Where a file goes

You paste a file (copied in the file manager), paste a screenshot, or drag files in while holding **Shift**, inside an item's text. For every file the extension decides on its own where it goes:

| `doorstop.attachments.storage` | File size | Goes to |
| --- | --- | --- |
| `assets` (default) | any | the document's `assets` folder |
| `objectStorage` | larger than `thresholdMB` | the object storage |
| `objectStorage` | at or below `thresholdMB` | the document's `assets` folder |
| `objectStorage`, `thresholdMB` = `0` | any | the object storage |

The decision is made per file, so one paste of several files can send some to the repository and some to the object storage.

Attaching works only inside the text of an item. Elsewhere, or when the Doorstop server is not reachable, VS Code's normal paste or drop happens. Folders cannot be attached; you get a warning naming the folder.

### What is inserted

One line per file, at the cursor, in the order of the paste or drop:

- an image (`png`, `jpg`, `jpeg`, `gif`, `svg`, `webp`, `bmp`) as `![name](link)`, so it is shown in previews and published documents,
- any other file as `[name](link)`.

In a YAML item the extra lines are indented so they stay inside the item's text.

### Files in the `assets` folder

- The file is copied into the `assets` folder next to the document's `.doorstop.yml`. The folder is created if it is missing. `doorstop publish` copies this folder, so links keep working in published output.
- The link is a relative path from the item's file, e.g. `assets/log.txt`.
- If a file with the same name and the same content is already there, it is reused and nothing is written.
- If a file with the same name but different content is there, the existing file is kept and the new one is stored as `name-1.ext`, `name-2.ext`, ...
- A pasted screenshot has no name; it is stored as `paste-YYYYMMDD-HHMMSS.png` (local time).
- The file is first written under a temporary name and renamed when complete, so a cancelled or failed copy leaves no half-written file.

### Files in the object storage

- The file is uploaded with one signed request (S3 Signature V4) to `{endpoint}/{bucket}/{key}` (path-style addresses, as MinIO and Garage use by default). Nothing is written to the repository.
- The key is `{prefix}{UID}/{YYYYMMDD-HHMMSS}-{file name}`: the item's UID, then the local upload time. `prefix` is used as written, so `reports/` gives `reports/TR-001/20261128-143005-log.txt`.
- The link is `{publicUrl}/{key}` when `publicUrl` is set, otherwise `{endpoint}/{bucket}/{key}`. A trailing `/` on `publicUrl` is ignored.
- Everyone who reads the reports opens these links directly, so the bucket (or the address in `publicUrl`) must be readable for them, usually without a login.
- One file can be at most 5 GiB (the limit of a single upload request).

### Credentials and who can change what

- The access key and secret key are entered with **Doorstop: Set Object Storage Credentials** (access key visible, secret key hidden). Both are kept in VS Code's secret storage, for your user on this machine. They are never written to settings files or the repository. Press Esc in either box to leave the stored keys unchanged.
- `endpoint` and `region` are read only from your **User** (or Remote) settings. A value in the workspace's `.vscode/settings.json` is ignored, so a repository you open cannot redirect your signed uploads to another server.
- All other attachment settings (`storage`, `thresholdMB`, `bucket`, `prefix`, `publicUrl`) can be set in the workspace and shared with the team.

### Progress, cancel and errors

- When storing or uploading takes longer than one second, a notification shows `Storing attachments…` and the file being uploaded, with **Cancel**. Cancelling inserts no link and leaves no file behind.
- When a file fails, no link is inserted for it and the error names the file and the reason: `Could not attach: "<name>" (<reason>)`. Other files of the same paste are not affected.
- When object storage is selected but not set up, a file above the threshold fails with a reason that names the missing part: `set doorstop.attachments.objectStorage.endpoint in User settings first`, `set doorstop.attachments.objectStorage.bucket first`, or `run "Doorstop: Set Object Storage Credentials" first`.
- Errors from the storage show the status code and the storage's own message, for example:

| Reason in the message | Usual cause |
| --- | --- |
| `403 AccessDenied: …` | wrong keys, or the key may not write to the bucket |
| `400 InvalidArgument: S3 API Requests must be made to API port.` | the endpoint points at MinIO's web console port instead of its API port |
| a complaint about the region | `region` does not match the storage's region (Garage: `s3_region`) |
| a connection error | the storage is not running or not reachable |

## Examples

### MinIO

1. Run MinIO, e.g. `docker run -p 9000:9000 -p 9001:9001 minio/minio server /data --console-address :9001` (9000 = API, 9001 = web console).
2. Create a bucket, e.g. `reports`, and allow anonymous read on it so readers can open the links.
3. In **User** settings: `doorstop.attachments.objectStorage.endpoint` = `http://localhost:9000`. Keep `region` at `us-east-1` unless MinIO was configured with another one.
4. In the workspace settings: `doorstop.attachments.storage` = `objectStorage`, `bucket` = `reports`, `thresholdMB` = `1`.
5. Run **Doorstop: Set Object Storage Credentials** with the MinIO access and secret key.
6. Drop a 100 KB file into an item's text: it lands in `assets/`. Drop a 5 MB file: the link is `http://localhost:9000/reports/<UID>/<time>-<name>`.

### Garage

1. In `garage.toml`: `[s3_api] api_bind_addr = "[::]:3900"`, `s3_region = "garage"`, `[s3_web] bind_addr = "[::]:3902"`, `root_domain = ".web.garage.localhost"`.
2. Create the bucket and a key, and allow access and the website:
   `garage bucket create reports`, `garage key create doorstop`, `garage bucket allow --read --write reports --key doorstop`, `garage bucket website --allow reports`.
3. In **User** settings: `endpoint` = `http://localhost:3900`, `region` = `garage`.
4. In the workspace settings: `storage` = `objectStorage`, `bucket` = `reports`, `thresholdMB` = `0`, `publicUrl` = `http://reports.web.garage.localhost:3902`.
5. Run **Doorstop: Set Object Storage Credentials** with the key ID and secret key printed by `garage key create`.
6. Drop a file: the link is `http://reports.web.garage.localhost:3902/<UID>/<time>-<name>` and opens in a browser without a login.

Without `publicUrl`, the link would point at the S3 API (`http://localhost:3900/reports/…`), which answers `AccessDenied` to a browser. That is why Garage needs `publicUrl`.

### Only large files outside the repository

Keep small evidence (logs, screenshots) in git and move only big files (videos, dumps) out: `storage` = `objectStorage`, `thresholdMB` = `10`. Everything up to 10 MB still goes to `assets/`.
