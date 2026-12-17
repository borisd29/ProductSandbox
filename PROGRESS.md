# ProductSandbox engineering notes

## Current state

GitHub Pages preparation follows the local QA checkpoint `4468ffc`. The workflow uses the repository name at build time and deploys from main. The public repository, Pages source, first workflow result and live URL still require verification. After deployment, repeat the synthetic journey in a clean browser, add the verified demo link to the README and check the resulting deployment before tagging.

The v1.0 release candidate keeps the eight product screens and Quick Guide. The working version before final review is preserved in local checkpoint `0c465c6`. The initial review passed 73 tests and the production build. See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for the final results and outstanding checks. No publication or deployment was performed. Earlier changes are summarized in [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md).

On resumption, read AGENTS.md, check the working tree and preserve changes. Use an isolated browser profile for tests. The project owner controls licensing and publication.

## Release review changes

- Corrected the import timestamp to reflect confirmation. Keep source identity when changing the delimiter, encoding or header row. Ignore stale worker failures. Reuse normalized headers during column comparison.
- Added backup checks for release references, requirements, import metadata and scoring settings. Checked the recovery screen, simulated storage failure, retry and an aborted import transaction.
- Fixed the per-framework Review later filter. Guarded extreme numeric ranges and preserved exact decimal confidence conversion. Added independent reference calculations and regression tests.
- Aligned capacity suggestions with the selected descendant rule, including skipped groups. Report unresolved parent and epic references. Explain missing value scores and avoid displaying a calculation with a zero denominator.
- Reduced repeated selection lookups in release comparisons. Scoped the workspace menu styling and labeled manual import groups. Checked controls at desktop and mobile widths.
- Removed unused imports and obsolete proposal type fields. Enabled unused symbol checks. Replaced developer-specific setup instructions with portable English documentation and expanded local file exclusions.

## Architecture and data boundaries

`src/App.tsx` owns navigation, project state and shared dialogs. `src/Overview.tsx` links to the active release, missing inputs, requirements gaps and import activity. PriorityLab and the import screens load on demand. No runtime model or API service is required.

`src/model.ts` separates permanent numeric IDs from editable display keys. Selections refer to permanent IDs. Requirements live on each item. Story points and hours are separate optional fields. One man-day equals eight man-hours. Calculations use scaled integers to handle fractional estimates. A missing estimate stays unknown and results in a partial load.

`src/schema.ts` defines source metadata, settings, templates, history and a source-scoped relationship index. Missing or ambiguous references remain visible. Explicit blocking fields supply directed dependencies. Generic links remain informational. The hierarchy pass processes leaves first. Only the lowest selected descendants contribute effort. Cycles require manual review.

`src/database.ts` stores version 1 records in the IndexedDB database `productsandbox.workspace`, object store `projects`. Keys `main` and `demo` are independent. If the main record is absent, the loader checks the legacy localStorage key. It leaves the legacy copy intact. A per-tab session journal can recover a newer pending ordinary edit after page hide. An unconfirmed import never enters that journal. Wait for save confirmation, particularly on large projects. Concurrent editing across tabs has no merge protocol.

`src/backup.ts` validates project structure before replacement or use. Backups include planning settings, mapped data, releases, requirements, templates and history. Treat them as sensitive. The application cannot recover deleted browser data without a backup.

`src/demoData.ts` tags built-in items and scenarios. Legacy identification requires a matching ID and original title. Imported records and ambiguous renamed records are protected. Deleting examples preserves personal and mixed plans. The last scenario is replaced with an empty plan if necessary. Only an explicit reset restores the original samples in a saved workspace. Key collisions are resolved without overwriting existing records.

## Import and reconciliation

`src/files.ts` uses Papa Parse for delimited text and fflate with fast-xml-parser for a limited XLSX subset. `src/parse.worker.ts` isolates file parsing and can be terminated. The file reader checks size, archive entry counts and cell limits. It reads stored cell values and does not evaluate formulas or follow workbook links. CSV export escapes formula-like prefixes. XLSX exports use inline text.

`src/mapping.ts` normalizes column names and compares aliases, tokens, edit distances, samples and confirmed templates. Confidence labels are heuristics. A numeric Jira custom field ID is installation-specific. Template fingerprints distinguish repeated headers by their occurrence. Inspect the worksheet, header row, delimiter and encoding with each export. Multiple Sprint columns do not establish chronological order.

`src/Import.tsx` accepts typed rows, pasted titles, tables and files. `src/importer.ts` computes a preview before committing. Identity includes system and instance. Contradictory matches block an update. A unique unkeyed title can be linked explicitly. The last imported baseline distinguishes local edits from incoming changes. Empty cells leave saved values intact. Updated source criteria start unverified. Edited and verified examples are preserved.

Confirmation saves one workspace in an IndexedDB transaction. History records counts, the previous state of changed items and a non-cryptographic change fingerprint. Undo protects later edits and release selections on newly created items. The original workbook is not archived. The selected columns, mappings and source labels may contain sensitive text.

## Decision logic

`src/scoring.ts` evaluates all six frameworks. Incomplete inputs have no final score. Numeric ties use competition ranks such as 1, 1, 3. MoSCoW and Value vs Effort assign categories. The coverage recommendation chooses the first method with the highest number of complete items. `src/PriorityLab.tsx` and `src/LabTools.tsx` manage tables, charts, model settings, simulations, comparisons, exports and release previews. Applying a simulation transfers selected rows and shared settings.

The optional release filter considers items in priority order, includes their blockers and rolls back an unsuccessful group. It is a heuristic. Exact global optimization is outside scope. ScopeShift retains the final decision and displays missing estimates, overload and unresolved references.

`src/requirements.ts` calculates coverage independently of scoring. `src/SpecProof.tsx` prioritizes exact key matches and supports keyboard selection. Exclusions can have optional notes. Editing an example clears its verification. Incomplete stories or examples still prompt review even with full checklist coverage.

## Remaining verification

Use the [release checklist](RELEASE_CHECKLIST.md) for browser coverage and limitations. Further work includes physical devices, assistive technologies, additional browsers, real quota exhaustion and complex desktop workbooks with approved synthetic records. Do not use identifiable employer data in a public demonstration.
