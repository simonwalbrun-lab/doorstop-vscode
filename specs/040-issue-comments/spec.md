# Feature Specification: Item Comments via Issue Tracker

**Feature Branch**: `040-issue-comments`

**Created**: 2026-11-28

**Status**: Implemented

**Input**: User description: "As a user I want to be able to chat and comment the files parallel to the git repo. I want to be able to chat and comment on a item with and without vs code but using existing infrastructre. the Idea is to use e.g. gitlab or github issues for the comments. this means that I can see in vs code the comments direktly in the file, I can the in gitlab the comments as issue and I can comment on the issue both in gitlab and in vs code. The naming of the issues shall follow a naming convention which can be set in the settings. It should also be possible to set e.g. tags to issues and filter the issues I want to see. e.g. do not show closed issues."

## Clarifications

### Session 2026-11-28

- Q: Where do threads appear? → A: In the item's file only (FR-012).
- Q: Can issues be closed/reopened from VS Code? → A: No, only in the
  tracker (FR-013). *Superseded by the close entry below.*
- Q: How many issues per item? → A: Several; each is its own thread, and the
  naming convention may contain `{summary}` to tell them apart (FR-003,
  FR-014).
- Follow-up: the feature can be turned off entirely in the settings
  (FR-015).
- Follow-up: sign-in and credentials are left to the trackers' own command
  line tools (`gh`, `glab`), which the user installs; the extension handles
  no credentials (FR-002). *Superseded by the next entry.*
- Follow-up (supersedes the `gh`/`glab` decision): tracker access uses VS
  Code sign-in sessions instead of command line tools. GitHub uses VS Code's
  built-in GitHub sign-in (`github`, or `github-enterprise` for GHE.com and
  GitHub Enterprise Server). GitLab, including self-hosted, uses the sign-in
  of the GitLab Workflow extension. No command line tool is used (FR-002).
- Q: Should the default labels from the settings always be applied to every
  new issue, regardless of the label prompt? → A: No. They pre-fill the
  label prompt and can be changed or removed for each issue (FR-007).
- Q: How is a reply or new issue that could not be sent sent again? → A:
  With a Resend button on the "Not sent" entry, which sends the same text
  again (for a new issue: the same title and labels). Nothing is resent
  automatically (FR-010).
- Q: What may a thread offer for the issue's state, now that closing from VS
  Code is wanted (supersedes the "tracker only" answer)? → A: Close only.
  An open thread can close its issue; reopening and relabelling stay in the
  tracker (FR-013).
- Follow-up: every issue thread gets an "Open in Browser" button that opens
  the issue's page in the tracker (FR-016).
- Q: Which part of the commented item becomes the text of a new issue? →
  A: The whole item file, as a code block; the comment typed in VS Code
  becomes the issue's first comment (FR-006).
- Q: Does the thread still show the issue text above the comments? → A:
  Yes, as before (FR-004).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See an item's issue comments in VS Code (Priority: P1)

As a user, I open an item in VS Code and see, directly in the file, the
comment threads that colleagues wrote on the matching issue in GitHub or
GitLab, so I can follow the discussion without leaving the editor.

**Why this priority**: Reading the discussion next to the item is the core
value; replying and creating build on it.

**Independent Test**: In a fixture repository whose remote points at a stub
tracker holding one issue titled per the naming convention for `REQ-001`
with two comments, open `REQ-001`'s file and confirm one thread showing the
issue text and both comments in order, each with author and time.

**Acceptance Scenarios**:

1. **Given** an issue whose title matches the naming convention for item
   `REQ-001`, **When** the user opens `REQ-001`'s file, **Then** the issue
   text and its comments appear as a thread in that file, oldest first, each
   with author and time.
2. **Given** no issue matches item `REQ-002`, **When** the user opens its
   file, **Then** no thread is shown.
3. **Given** someone adds a comment to the issue in the tracker, **When** the
   user refreshes the comments, **Then** the new comment appears in the
   thread.
4. **Given** a thread, **When** the user clicks Open in Browser, **Then** the
   issue's page in the tracker opens in the default browser.

---

### User Story 2 - Reply in VS Code, read in the tracker (Priority: P1)

As a user, I reply to a thread in VS Code, and the reply appears as a comment
on the issue in GitHub or GitLab, so colleagues without VS Code can read and
answer it there.

**Why this priority**: Two-way commenting from both places is what the user
asked for; reading alone is not a discussion.

**Independent Test**: Reply "ok" in the thread of `REQ-001`; confirm the stub
tracker received one new comment "ok" on that issue and the thread shows it.

**Acceptance Scenarios**:

1. **Given** a thread for `REQ-001`, **When** the user submits a reply,
   **Then** the reply is added as a comment on the matching issue and shown
   in the thread.
2. **Given** the tracker rejects the reply (offline, no permission), **When**
   the user submits, **Then** an error message names the cause and the typed
   reply is kept in the thread as "Not sent".
3. **Given** a "Not sent" reply and the tracker is reachable again, **When**
   the user clicks Resend, **Then** the same text is added as a comment on
   the issue and the "Not sent" entry is replaced by it.
4. **Given** an open thread, **When** the user closes it, **Then** the issue
   is closed in the tracker; with the state filter "open" the thread
   disappears, otherwise it is shown as closed.

---

### User Story 3 - Start a discussion on an item (Priority: P2)

As a user, I start a new comment on an item that has no thread yet; an issue
named after the configured naming convention and carrying the configured
labels is created in the tracker.

**Why this priority**: Needed so discussions can start from VS Code, but
issues can also be created in the tracker by hand following the convention.

**Independent Test**: With convention `Review {uid}` and label `review`,
start a comment "please check" on `REQ-002`; confirm the stub tracker has a
new issue titled `Review REQ-002`, labelled `review`, whose text is
`REQ-002`'s file and whose first comment is "please check", and the file now
shows its thread.

**Acceptance Scenarios**:

1. **Given** the naming convention `Review {uid}`, **When** the user starts a
   comment on `REQ-002`, **Then** an issue titled `Review REQ-002` is created
   with `REQ-002`'s file as its text and the comment as its first comment.
2. **Given** configured labels `review, req`, **When** the issue is created,
   **Then** it carries these labels; the user can change the labels before
   creating it.
3. **Given** the issue could not be created (offline), **When** the user
   clicks Resend on the "Not sent" entry, **Then** the issue is created with
   the same title, labels and comment, without asking again.

---

### User Story 4 - Filter which issues are shown (Priority: P2)

As a user, I choose in the settings which issues appear as threads, by state
and by label, so for example closed discussions do not clutter my files.

**Why this priority**: Keeps the editor readable once many discussions exist.

**Independent Test**: With one open and one closed matching issue for
`REQ-001`, set the state filter to open only; confirm only the open issue's
thread is shown. Set a label filter `review`; confirm only issues with that
label are shown.

**Acceptance Scenarios**:

1. **Given** the state filter is "open", **When** comments load, **Then**
   threads of closed issues are not shown.
2. **Given** a label filter, **When** comments load, **Then** only issues
   carrying at least one of the filter's labels are shown.
3. **Given** the user changes a filter setting, **When** the setting is
   saved, **Then** the shown threads update without reloading the window.
4. **Given** the user turns the feature off in the settings, **When** an
   item file is open or opened, **Then** no threads are shown and no request
   reaches the tracker; turning it back on shows the threads again.

---

### Edge Cases

- The naming convention is changed after issues exist: issues named under the
  old convention no longer match and are not shown.
- An item is renamed or deleted: its issues stay in the tracker; they are
  shown only for an item whose UID matches the convention.
- The repository has no remote, or a remote that is not GitHub or GitLab: no
  threads are shown and one message says why; nothing else fails.
- The remote is on GitLab but the GitLab Workflow extension is not
  installed: threads are not loaded, and the message names the extension and
  says to install it and sign in.
- No VS Code sign-in exists for the remote's host: threads are not loaded,
  and the message offers sign-in. For GitLab, sign-in is done through GitLab
  Workflow's "Authenticate" command, because that extension does not let
  other extensions start a sign-in.
- The session expired or was revoked (the tracker rejects it): the message
  offers to sign in again.
- The user denies the extension access to the sign-in: nothing is loaded,
  and the message says that Refresh asks again.
- The remote is on a self-hosted host that is in neither VS Code's GitHub
  Enterprise host setting (`github-enterprise.uris`, or the older
  `github-enterprise.uri`) nor among the GitLab Workflow sign-ins, for
  example because that setting is empty or names another host. The message
  names both ways out: add the host to the GitHub Enterprise setting, or
  sign in to it with GitLab Workflow.
- The tracker is unreachable or rate-limits requests: an error message names
  the cause; the item file stays fully usable. A reply or new issue that
  could not be sent stays as "Not sent" with a Resend button; if Resend
  fails too, it stays "Not sent" and the message names the cause again.
- The issue was created but its first comment could not be added: the
  thread of the new issue is shown, and the comment stays in it as "Not
  sent"; Resend adds it as a comment and creates no second issue.
- Closing fails (offline, no permission, issue deleted): the message names
  the cause and the thread stays as it was.
- Comment text contains links, markup or scripts: it is displayed as text and
  formatting only; nothing in it runs or triggers a command.
- An issue title matches the convention for a UID that does not exist in the
  project: the issue is ignored.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST determine the issue tracker (GitHub or GitLab,
  including self-hosted instances) and project from the repository's remote.
  When no supported remote is found, it MUST show one message saying so and
  load no comments.
- **FR-002**: All tracker access MUST use a VS Code sign-in session obtained
  through VS Code's authentication API:
  - GitHub (github.com): the built-in GitHub sign-in.
  - GHE.com and GitHub Enterprise Server: the built-in GitHub Enterprise
    sign-in, for hosts listed in VS Code's GitHub Enterprise setting.
  - GitLab (gitlab.com and self-hosted): the sign-in of the GitLab Workflow
    extension, which the user must install.

  The system MUST NOT ask for, store or log a token. It MUST send a token
  only to the host that the token's session belongs to. When no session is
  available, the message MUST name the way out, per the edge cases above. In
  an untrusted workspace no session is requested and no request is sent, and
  a message MUST say why.
- **FR-003**: A setting MUST define the issue naming convention as a text
  template containing the placeholder `{uid}` and optionally `{summary}`. A
  convention without `{uid}` MUST be rejected with a message. An issue
  belongs to an item exactly when its title equals the convention with
  `{uid}` replaced by the item's UID and `{summary}` replaced by any text.
- **FR-004**: When an item's file is open, the system MUST show each matching
  issue that passes the filters (FR-008) as a comment thread in that file:
  the issue text first, then its comments oldest first, each with author and
  time.
- **FR-005**: The user MUST be able to reply to a thread in VS Code; the reply
  MUST be added as a comment on the issue and shown in the thread.
- **FR-006**: The user MUST be able to start a comment on an item; the system
  MUST create an issue titled per the naming convention, whose text is the
  item's whole file as saved, in a code block, then add the typed comment as
  the issue's first comment, and show its thread. The issue text is not
  updated when the item changes later. If the convention contains
  `{summary}`, the user MUST be asked for the summary text first.
- **FR-007**: A setting MUST list default labels for issues created from VS
  Code; when creating an issue they pre-fill the label prompt, and the user
  MUST be able to change or remove them for this issue.
- **FR-008**: Settings MUST filter shown issues by state (open, closed, all;
  default open) and by labels (show only issues carrying at least one listed
  label; empty list shows all). Changing a filter MUST update shown threads
  without reloading the window.
- **FR-009**: Comments MUST be loaded when an item file is opened, and the
  user MUST be able to refresh them on demand to see comments added in the
  tracker.
- **FR-010**: When loading, replying or creating fails (not signed in, no
  permission, offline, rate limit, issue deleted), the system MUST show a
  message naming the cause and a way out, and MUST keep text the user typed.
  A reply or new issue that could not be sent MUST stay in the thread as
  "Not sent" with a Resend action that sends the same text again (for a new
  issue: the same title and labels, without asking again; if only the first
  comment failed, Resend adds it to the created issue). Nothing MUST be
  resent automatically.
- **FR-011**: Comment and issue text from the tracker MUST be shown without
  running scripts or commands contained in it.
- **FR-012**: Threads MUST be shown only in the item's file; other views
  (e.g. the document view) show none.
- **FR-013**: The user MUST be able to close the issue of an open thread
  from VS Code; the issue is closed in the tracker, and the thread then
  follows the state filter (FR-008). The system MUST NOT offer reopening or
  relabelling an existing issue; these are done in the tracker.
- **FR-014**: An item MAY have several matching issues; each MUST be shown as
  its own thread, and starting a comment on an item MUST always create a new
  issue.
- **FR-015**: A setting MUST turn the feature off entirely (default: on).
  While off, no threads are shown, no sign-in session is requested, no
  request is sent to the tracker, no sign-in or tracker message appears, and
  the feature's commands are hidden.
  Switching the setting MUST take effect without reloading the window.
- **FR-016**: Every thread of an existing issue (open or closed) MUST offer
  "Open in Browser", which opens that issue's page in the default browser.
  It MUST open only an `https` page on the host of the repository's remote.

### Key Entities

- **Item thread**: one issue in the tracker linked to one item by its title
  per the naming convention; has text, state (open/closed), labels, and an
  ordered list of comments.
- **Comment**: text, author, time; belongs to one issue.
- **Naming convention**: text template with `{uid}`, set in settings.
- **Issue filter**: state and label list, set in settings.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A comment written in the tracker is visible in VS Code within
  one refresh, and a reply written in VS Code is visible in the tracker
  without any further action.
- **SC-002**: A user can reply to an existing thread in under 30 seconds from
  opening the item file.
- **SC-003**: Opening an item file with up to 50 comments shows them within
  2 seconds on a normal connection.
- **SC-004**: With the default filter, no closed issue is ever shown as a
  thread.
- **SC-005**: A user without VS Code can take part in every discussion using
  only the tracker's own web interface.

## Assumptions

- "Tags" in the user description means the tracker's issue labels.
- The tracker is the one hosting the repository's remote; one tracker per
  repository.
- Users have accounts with permission to read and comment on issues of that
  project.
- GitHub sign-in is built into VS Code. GitLab users install the GitLab
  Workflow extension and sign in with it themselves; this extension does not
  install it. Self-hosted GitHub hosts are added to VS Code's own GitHub
  Enterprise setting by the user. Self-hosted GitLab hosts are added by
  signing in to them with GitLab Workflow.
- GitHub sign-in asks for access to the user's repositories (scope `repo`),
  because reading and writing issues of private repositories needs it.
  GitLab Workflow sign-ins carry full API access (scope `api`).
- Comments are linked to a whole item, not to a line inside it.
- Refresh is on file open and on demand; live push updates are out of scope.
- The on/off setting defaults to on, since the request was to be able to
  deactivate the feature.
