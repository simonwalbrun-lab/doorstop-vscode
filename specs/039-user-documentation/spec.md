# Feature Specification: User Documentation

**Feature Branch**: `039-user-documentation`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "As a User I need to have a documentation to find how the tool is working. The documentation shall be done in markdown and explain the behavoir of the toolset and how to use it. It needs to have screenshots."

**Test exemption: documentation-only** — the deliverable is Markdown documentation with screenshots; its FRs are verified by the review checklist in this spec folder.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Learn how to use a feature (Priority: P1)

A user of the extension wants to use one of its features (for example the Explorer, the Document View, the Canvas, Filter Notebooks or Publish). They open the user documentation, find the section for that feature, and follow its steps to use it. Screenshots show what they should see at each important step.

**Why this priority**: "How to use it" is the core of the request; without it the documentation has no value.

**Independent Test**: Pick any feature listed in the documentation, follow only its section in a fresh workspace with a Doorstop project, and reach the described result without other help.

**Acceptance Scenarios**:

1. **Given** the user documentation, **When** a user looks for a feature of the extension, **Then** they find a section for it from the documentation's table of contents.
2. **Given** a feature section, **When** the user follows its steps, **Then** each step names where to click or what to run, and the outcome matches the text and screenshots.
3. **Given** a feature section, **When** the user reads it, **Then** at least one screenshot shows the feature as it appears in VS Code.

---

### User Story 2 - Understand how the toolset behaves (Priority: P2)

A user wants to understand what the tool does on its own, beyond the steps they take: for example when items are marked as problems, what happens to the requirement files on disk when they edit, link or reorder items, or when a server/background process starts. They read the behaviour part of the relevant section.

**Why this priority**: The request explicitly asks for "the behaviour of the toolset"; it makes the tool predictable, but users can already get value from the usage steps alone.

**Independent Test**: For a chosen feature, read its behaviour description, perform the action, and check that the tool reacts as described (including changes on disk).

**Acceptance Scenarios**:

1. **Given** a feature section, **When** the user reads it, **Then** it states what the feature changes (UI only, or files on disk) and what the tool does automatically in response to the user's action.
2. **Given** the documentation, **When** the user looks for how the tool starts and what it needs to run, **Then** a getting-started section explains prerequisites and first start, with screenshots.

---

### Edge Cases

- A feature has no visible UI (e.g. a setting or a background check): its section describes the behaviour in text and shows a screenshot of where its effect becomes visible (e.g. the setting in the Settings editor, the resulting problem in the Problems view).
- A screenshot no longer matches the current UI after a later change: the documentation names the extension version its screenshots were taken with, so a reader can tell they may be outdated.
- A screenshot cannot be read (e.g. image not rendered): every screenshot has alternative text describing what it shows.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The user documentation MUST be written in Markdown and live in the repository, reachable via a link from `README.md`.
- **FR-002**: The documentation MUST have a table of contents linking to one section per user-facing feature of the extension as listed in the `README.md` "Features" section at the time of writing, plus a getting-started section and a settings section.
- **FR-003**: Each feature section MUST explain how to use the feature as step-by-step instructions, naming the UI element, command or context-menu entry used in each step.
- **FR-004**: Each feature section MUST explain the feature's behaviour: what it shows, what it changes (UI only or files on disk), and what the tool does automatically in response.
- **FR-005**: Each feature section and the getting-started section MUST contain at least one screenshot of the feature in VS Code.
- **FR-006**: Every screenshot MUST be stored as an image file in the repository, referenced by a relative path, and have alternative text describing what it shows.
- **FR-007**: The getting-started section MUST explain the prerequisites and the first start of the extension on a Doorstop project.
- **FR-008**: The settings section MUST list every setting the extension contributes with its effect and default value.
- **FR-009**: The documentation MUST state the extension version its content and screenshots reflect.
- **FR-010**: Object storage, filters (incl. batch edit) and the test report matrix MUST each have a detail page next to the guide, linked from the guide's section, that explains how the feature works, gives worked examples, and lists every setting, key, operator or operation of that feature. Detail pages reuse existing screenshots.

### Key Entities

- **Feature section**: One part of the documentation per feature; holds usage steps, behaviour description and screenshots.
- **Screenshot**: An image of VS Code showing a feature; has alternative text and is referenced from a feature section.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the features listed in the README "Features" section have a documentation section with usage steps, behaviour description and at least one screenshot.
- **SC-002**: A user new to the extension can complete the getting-started section and one feature section of their choice without outside help in under 15 minutes.
- **SC-003**: 100% of image references in the documentation resolve to an existing file and have non-empty alternative text.
- **SC-004**: 100% of contributed settings are listed in the settings section.

## Assumptions

- "User" means a person using the extension in VS Code to manage Doorstop requirements, not a developer of the extension (developer/architecture documentation is spec 033).
- "The toolset" means the user-facing features of this VS Code extension as listed in the README "Features" section; Doorstop's own CLI is not documented beyond what is needed to use the extension.
- Documentation is in English, matching the existing README.
- The documentation lives under `doc/` in the repository and is linked from `README.md`; it is not required to be packaged inside the extension (`doc/**` is excluded from the package today).
- Screenshots are taken manually from a sample Doorstop project; automating screenshot capture is out of scope.
