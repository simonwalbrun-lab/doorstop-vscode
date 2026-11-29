# Issue Comments

Discuss items in the issue tracker of your repository (GitHub or GitLab), from VS Code or the browser. Every issue whose title matches the naming template for an item (default `{uid}:{summary}`, e.g. `REQ-001: wording`) is shown as a comment thread at the top of that item's file.

![An item file with an issue thread at the top: the issue text, its comments and the Reply, Close Issue and Open in Browser buttons](../images/20_issue_comments.png)

## How to use

1. Sign in once, depending on where the repository's `origin` remote is:
   - **github.com**: nothing to set up. VS Code asks you to sign in to GitHub when the first item opens.
   - **GitHub Enterprise** (GHE.com or Server): add the host to VS Code's setting `github-enterprise.uris` (before VS Code 1.141: `github-enterprise.uri`).
   - **gitlab.com and self-hosted GitLab**: install the [GitLab Workflow](https://marketplace.visualstudio.com/items?itemName=GitLab.gitlab-workflow) extension, run **GitLab: Authenticate** for your instance (self-hosted: a personal access token with scope `api`), then allow Doorstop access when asked.
2. Open an item file. Its issues appear as threads at the top of the file.
3. To answer, type in the thread's reply box and click **Reply**.
4. To start a discussion, click **+** in the gutter of the item file, type your comment and click **Create Issue**. Enter the summary for the title and pick the labels (pre-filled from `doorstop.issueComments.labels`).
5. Use the buttons in a thread's title: **Open in Browser** opens the issue page, **Close Issue** closes an open issue.
6. To see comments written in the browser, run **Doorstop: Refresh Issue Comments**.
7. To choose which issues are shown, set `doorstop.issueComments.state` (`open`, `closed` or `all`) and `doorstop.issueComments.filterLabels`.

## How it behaves

- An issue belongs to an item when its title equals the template `doorstop.issueComments.titleTemplate` with `{uid}` replaced by the item's UID; `{summary}` stands for any text. A template without `{uid}` is rejected with a message.
- A thread shows the issue text first, then its comments oldest first, each with author and time. An item can have several issues; each is its own thread, and **Create Issue** always creates a new one.
- A new issue holds the item file as it was saved, in a code block; your text becomes its first comment. The issue is not updated when the item changes later. Item files on disk are never changed.
- Comments are loaded when an item file opens; comments added in the tracker appear after **Doorstop: Refresh Issue Comments**. Changing the filter settings updates the threads without a reload.
- Threads appear only in the item file, not in the Document View or other views.
- Reopening and relabelling an issue are done in GitHub or GitLab.
- A reply or new issue that could not be sent (e.g. offline, not signed in, no permission) stays in the thread as **Not sent**, with a message naming the cause. Click **Resend** on it to send the same text again; nothing is resent automatically.
- The extension never asks for or stores a token; it uses VS Code's sign-in and sends it only to the host that sign-in belongs to. Text from the tracker is shown without running anything in it.
- Without a GitHub or GitLab remote, one message says so and no comments are loaded. In an untrusted workspace no sign-in is requested and nothing is sent.
- With `doorstop.issueComments.enabled` off, no threads are shown, no sign-in is requested and nothing is sent to the tracker.
