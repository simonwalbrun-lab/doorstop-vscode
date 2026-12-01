# Feature Specification: End-to-End UI Tests with Recorded AI Exploration

**Feature Branch**: `041-e2e-exploratory-tests`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "I want end-to-end integration tests for this VS Code extension. 1. Full E2E: tests drive a real VS Code instance with the extension installed, through the real UI (tree view, commands, context menus, CodeLens, hovers, webviews such as Document View and diagram, notebooks), against a real Doorstop server and a real Doorstop fixture repo. The tests check what the user sees and what ends up in the item files on disk. 2. Exploratory AI tests: an AI agent can use the same harness to explore the extension on its own (e.g. "try to break the item lifecycle"). It gets the same actions and observations as the scripted tests. It reports findings with the steps that reproduce them. 3. Repeatability: every exploratory run is recorded as a plain step script (actions plus the observed results). A recorded script can be replayed without the AI, deterministically, from the same fixture state. If a replay gives a different result, the test fails. A recorded run that is worth keeping can be saved as a normal regression test. Every run, scripted, exploratory or replayed, starts from a clean, known fixture state. The existing @vscode/test-cli suites stay as they are."

## Clarifications

### Session 2026-12-01

- Q: How does a replay compare values that change from run to run (today's
  date, execution times, durations)? → A: Only observations marked as checks
  must match; all other observations are information only (FR-013, FR-014).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Scripted end-to-end tests through the real UI (Priority: P1)

As the extension developer, I write tests that operate a real VS Code
instance with the extension installed the way a user would: clicking in the
tree view, running commands, using context menus, clicking CodeLenses,
opening hovers, working in the Document View, the diagram and notebooks.
The extension talks to a real Doorstop server on a real Doorstop fixture
repository. Each test checks what the user sees and what ends up in the item
files on disk.

**Why this priority**: This is the harness everything else uses. Without it
there is nothing for an AI agent to drive and nothing to record or replay.

**Independent Test**: Run a scripted test that creates an item from the tree
view's context menu, then checks that the new item appears in the tree and
that its item file exists on disk with the expected content.

**Acceptance Scenarios**:

1. **Given** a fresh copy of the fixture repository, **When** a scripted test
   adds an item through the tree view's context menu, **Then** the test sees
   the new item in the tree and reads its item file from disk.
2. **Given** a scripted test that expects text in a hover, a CodeLens, a
   webview or a notebook output, **When** that text is not shown, **Then**
   the test fails and names the step, the expected and the actual text.
3. **Given** a scripted test, **When** it runs, **Then** the Doorstop server
   it works against is the real one, started the way the extension starts it
   for a user, not a stub.

---

### User Story 2 - AI agent explores the extension and reports findings (Priority: P2)

As the extension developer, I give an AI agent a goal in plain words, such as
"try to break the item lifecycle". The agent operates the extension through
the same harness, with the same actions and observations as the scripted
tests, decides its next step from what it observes, and finally reports its
findings, each with the steps that reproduce it. The whole run is recorded
as a plain step script.

**Why this priority**: Exploration finds failures nobody thought to script,
but it builds on the harness from User Story 1.

**Independent Test**: Start an exploratory run with the goal "delete an item
and check the tree"; confirm the agent acted only through harness actions,
that a step script of the run exists, and that the report lists each finding
with its steps.

**Acceptance Scenarios**:

1. **Given** a goal in plain words, **When** an exploratory run starts,
   **Then** the agent receives the fresh fixture and the same set of actions
   and observations as a scripted test, and nothing beyond them.
2. **Given** the agent notices behaviour it judges wrong, **When** the run
   ends, **Then** the report describes each finding and the steps that
   reproduce it.
3. **Given** any exploratory run, including one that ends in an error or is
   stopped, **When** it ends, **Then** a step script with every action taken
   and every observed result up to that point exists.

---

### User Story 3 - Replay a recorded run and keep it as a regression test (Priority: P2)

As the extension developer, I replay a recorded step script without the AI.
The replay starts from the same fixture state as the recording, performs the
same actions and compares each observation marked as a check with the
recorded one; any difference there fails the replay. Other observations are
information only. A recorded run worth keeping I save as a normal
regression test, which then runs with the scripted tests.

**Why this priority**: An exploratory finding is only useful if it can be
reproduced and guarded against afterwards; this makes exploration repeatable.

**Independent Test**: Replay a recorded step script against the unchanged
extension and confirm it passes; change one recorded check in the script
and confirm the replay fails naming that step; change one recorded
information-only observation and confirm the replay still passes.

**Acceptance Scenarios**:

1. **Given** a recorded step script and an unchanged extension, **When** it
   is replayed, **Then** every check produces the recorded result and the
   replay passes.
2. **Given** the extension's behaviour changed so that one check's result
   differs, **When** the script is replayed, **Then** the replay fails and
   names the first differing step with the recorded and the actual result.
3. **Given** an observation marked as information differs on replay (e.g.
   a shown duration), **When** the script is replayed, **Then** the replay
   does not fail because of it.
4. **Given** a recorded run the developer wants to keep, **When** it is saved
   as a regression test, **Then** it runs together with the scripted
   end-to-end tests and fails like a replay when a result differs.

---

### Edge Cases

- A previous run changed, added or deleted items: the next run still starts
  from the clean fixture state; the committed fixture itself is never
  modified by any run.
- A replayed action targets something that no longer exists (a renamed
  command, a removed menu entry): the replay fails at that step and says
  which target was not found.
- The UI is still loading when an observation is due (tree refresh, webview
  rendering, server start): the harness waits until the surface has settled
  before observing, so recording and replay observe the same state.
- The extension or the Doorstop server crashes during a run: the crash is
  recorded as the step's observed result, marked as a check; a replay that
  does not crash at that step fails, and so does one that crashes where the
  recording did not.
- A recorded run contains no checks at all: replay only verifies that every
  action can still be performed.
- A step script is edited by hand into an invalid form: replay refuses to
  start and names the line that cannot be read.
- A step script names a fixture that does not exist: replay refuses to start
  and names the missing fixture.
- The agent's goal cannot be reached (e.g. it names a feature that does not
  exist): the run ends with a report saying so, and the step script is still
  written.

## Requirements *(mandatory)*

### Functional Requirements

**Harness and fixture state**

- **FR-001**: The harness MUST start a real VS Code instance with the
  extension installed, opening a copy of a Doorstop fixture repository as the
  workspace.
- **FR-002**: The extension MUST work against the real Doorstop server,
  started the way the extension starts it for a user; no stubbed server is
  used in these runs.
- **FR-003**: Every run (scripted, exploratory or replayed) MUST start from a
  clean, known fixture state: a fresh copy of the named fixture repository
  and VS Code user state that holds nothing from earlier runs. No run may
  modify the committed fixture.

**Actions and observations**

- **FR-004**: The harness MUST offer actions on these surfaces: the tree view
  (expand, select, open the context menu and pick an entry), commands (run
  from the Command Palette and answer the prompts, pickers and confirmations
  they open), context menus, CodeLenses (click), hovers (open), the editor
  (type, save), the Document View and diagram webviews (click, type) and
  notebooks (edit and run cells).
- **FR-005**: The harness MUST offer observations of what the user sees on
  those surfaces: the tree's entries, editor text, CodeLens titles, hover
  text, webview content, notebook cell outputs, and shown notifications; and
  of the content of item files on disk in the run's fixture copy.
- **FR-006**: The harness MUST observe a surface only after it has settled
  (no pending refresh or render for it), so the same actions on the same
  state yield the same observations.

**Scripted tests**

- **FR-007**: A scripted test MUST be able to check observed UI content and
  item file content; a failed check MUST name the step, the expected value
  and the actual value.
- **FR-008**: The scripted suite MUST contain at least one test for each
  surface listed in FR-004, each covering that surface's primary success
  path.

**Exploratory AI runs**

- **FR-009**: An exploratory run MUST take a goal in plain words and let an
  AI agent operate the extension using exactly the actions (FR-004) and
  observations (FR-005) the scripted tests use, and no others.
- **FR-010**: At the end of an exploratory run, the agent MUST report its
  findings; each finding MUST include a description and the steps that
  reproduce it.

**Recording and replay**

- **FR-011**: Every exploratory run MUST be recorded as a plain-text step
  script that names the fixture it started from and lists, in order, each
  action and its observed result. A run that ends in an error or is stopped
  MUST still leave the script of all steps up to that point.
- **FR-012**: A step script MUST be replayable without the AI, starting from
  the fixture state it names and performing its actions in order.
- **FR-013**: Each recorded observation MUST be marked in the step script
  either as a check or as information. The agent marks as checks the
  observations its findings rest on; the developer can change the marking
  by editing the script.
- **FR-014**: A replay MUST compare only the observations marked as checks
  with the recorded ones and fail on the first difference, naming the step,
  the recorded result and the actual result. Observations marked as
  information are recorded again but never fail a replay. An action that
  cannot be performed (target not found, extension or server crashed) fails
  the replay at that step.
- **FR-015**: A recorded step script MUST be savable as a regression test;
  saved scripts MUST run together with the scripted end-to-end tests and
  pass or fail per FR-014.

**Boundaries**

- **FR-016**: The existing @vscode/test-cli suites MUST stay as they are:
  same tests, same configuration, same results. The end-to-end tests run
  separately from them.
- **FR-017**: Scripted tests and saved regression tests MUST run unattended
  without an AI agent or network access, so they can run in CI. Exploratory
  runs are started by a developer and are not part of CI.

### Key Entities

- **Fixture repository**: A committed Doorstop repository that defines a
  known starting state; each run works on a fresh copy of it.
- **Action**: One user operation on a UI surface (e.g. pick a context menu
  entry on a tree item, type text into the Document View).
- **Observation**: What a surface shows, or what an item file contains, at a
  given step.
- **Step script**: A plain-text record naming a fixture and listing actions
  with their observed results, in order, each observation marked as check
  or information; produced by an exploratory run and
  replayable without the AI.
- **Finding**: A description of behaviour the agent judged wrong, plus the
  steps that reproduce it.
- **Regression test**: A scripted test or a saved step script that runs in
  the end-to-end suite.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every UI surface listed in FR-004 is exercised by at least one
  scripted test that passes on a clean checkout without manual setup.
- **SC-002**: An unchanged step script replayed 20 times in a row against
  the unchanged extension passes 20 out of 20 times.
- **SC-003**: Every finding reported by an exploratory run reproduces when
  its steps are replayed against the same extension version.
- **SC-004**: A test that changes or deletes items, followed by a test that
  checks the original fixture content, passes in both orders.
- **SC-005**: The existing @vscode/test-cli suites report the same tests and
  the same results before and after this feature.
- **SC-006**: Saving a recorded run as a regression test needs no manual
  editing of the step script.

## Assumptions

- "Same actions and observations" (FR-009) means the agent cannot edit files
  on disk, run shell commands or reach VS Code internals; it acts only
  through the UI as a user would.
- Observations are text and element states, not pixel comparisons of
  screenshots, since pixel output varies between machines and themes and
  would break deterministic replay.
- The AI agent used for exploration is not fixed by this spec; any agent
  that can call the harness's actions and observations can drive a run.
- The real Doorstop server needs a Python environment with the server
  package installed, prepared once on the test machine or CI runner the way
  a user's machine would be prepared.
- A step script is a single human-readable text file, so it can be reviewed
  in a pull request and edited by hand.
- Which fixture repositories exist (e.g. the existing `testdata/regression`
  or new ones) is decided in planning; each step script names the one it
  uses.
- Per the constitution (Principles V and VI), the unattended end-to-end
  tests run in CI; the CI platforms and VS Code versions they run on are
  decided in planning.
