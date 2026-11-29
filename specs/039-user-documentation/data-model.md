# Data Model: User Documentation (039)

The "data" is the structure of `doc/user-guide.md`.

## Guide

```text
# Doorstop for VS Code - User Guide
Written for extension version <x.y.z>              (FR-009)
## Contents                                          (FR-002, links to every section below)
## Getting started                                   (FR-007)
## <Feature> ... one per README "Features" heading   (FR-002..FR-005)
## Settings                                          (FR-008)
```

Feature sections, in README order: Explorer, Document View, Canvas, Problems & Quick Fixes, Navigation & Traceability, Editor Integration, Test Reports: Checkboxes and Attachments, Filter Notebooks, Test Report Matrix, Publish.

## Feature section

| Part | Content | Rule |
| --- | --- | --- |
| Heading | Same name as in the README | FR-002 |
| Intro | One or two sentences: what it is for | - |
| Screenshot(s) | `![alt](../media/promotion/<file>)`, alt text describes the image | FR-005, FR-006 |
| How to use | Numbered steps; each names the view, button, command (`Doorstop: ...`), context-menu entry or key | FR-003 |
| How it behaves | What it shows; whether it changes files on disk (and which); what runs automatically | FR-004 |

A feature without its own UI (e.g. background problem checking) still gets a screenshot of where its effect appears (spec edge case).

## Settings section

Table: setting | default | effect - one row per `contributes.configuration` property in `package.json`.
