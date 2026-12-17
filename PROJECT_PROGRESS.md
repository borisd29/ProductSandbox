# ProductSandbox milestone history

This record explains the original data format and early feature decisions. The [current engineering notes](PROGRESS.md) describe the active architecture. See the [README](README.md) for the current workflow.

## v0.1 — ScopeShift

The first working checkpoint (`1070ca6`) established a shared backlog, alternative release scenarios and business value comparisons. ScopeShift supports story points, man-days and man-hours. The legacy points-only format stores a single capacity. Its migration preserves the original budget and selection, creates an independent time budget and leaves personal estimates unknown.

## v0.2 — SpecProof

The original integration added optional requirements to each item without requiring a reset. At that stage, the workspace still used the `productsandbox.scopeshift.v1` localStorage key. Original examples 101 and 103 could receive sample requirements when the title and ID matched and no requirements existed.

A structured story, Given / When / Then examples, verification and ten scenario checks followed the item across releases. Local rules highlighted missing fields while leaving release selection to the user. Early versions required a reason for exclusions. The current version accepts an optional reason. Deleting a work item removes its requirements and release memberships.

The historical validation record lists 20 ScopeShift and 6 SpecProof tests, a TypeScript check and a Vite build. Earlier Edge sessions at widths of 1366, 375 and 320 pixels exercised legacy loading, criterion editing, verification, deletion, exclusions, zero applicable categories, persistence, release warnings, capacity units and renamed IDs.

## v0.3 — Import and prioritization

Smart Import introduced local file parsing, manual entry, preview, source identity, history, undo and reusable mappings. IndexedDB became the main store while retaining the legacy reader. PriorityLab added six methods, temporary scoring edits, comparison and release previews. Experiments with an assistant and simulation were retired. Their runtime, workers and model dependencies are absent from the current product. Historical commits remain intact.

The earlier engineering log recorded 62 passing tests after cleanup. The browser exercises included pasted tables, manual rows, spreadsheet files, conflicting mappings, reimports, rollback protection and six scoring settings. These are historical observations. Current release evidence is recorded separately in [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

## v0.9 — Workflow consolidation

Overview linked current project metrics to the relevant work. Product Backlog gained bulk priority changes and filters. ScopeShift and PriorityLab adopted shared dependency and parent estimate rules. SpecProof gained searchable feature selection. Smart Import gained clearer source review, saved priority overrides and handling of blank spreadsheet cells.

The workspace menu now separates switching projects from managing their built-in examples. Desktop and mobile views share heading positions, spacing and action hierarchy. Dialog controls remain accessible during scrolling. The local checkpoint before v0.9 was `6ae82ea`. The reviewed working version was captured in `0c465c6` with 73 passing tests.

## v1.0 — Public portfolio release

Version 1.0.0 passed 82 automated tests and the production build. The release review added backup validation, corrected import timestamps and improved capacity checks for nested work items. GitHub Actions deployed the site from `main`. The [Live Demo](https://borisd29.github.io/ProductSandbox/) passed the browser workflow with synthetic CSV and Excel data.
