# ProductSandbox v1.0 release checklist

**Version 1.0.0** is available on [GitHub Pages](https://borisd29.github.io/ProductSandbox/). The original local QA review preceded the deployment checks below.

Review environment — Windows 11, Node.js 26.15.0, npm 11.21.3, Vite 8.4.4 and headless Microsoft Edge 159.0.4402.55. Tests used disposable browser profiles. The release scope is eight screens and Quick Guide.

PASS means the stated check was executed successfully or the specified artifact was inspected. FAIL denotes a recorded failure. NOT RUN identifies a check for which no result is claimed.

## Baseline and final verification

| Check | Status | Evidence |
| --- | --- | --- |
| Initial audit | PASS | Reviewed the working tree, instructions, prior documentation, module boundaries, package manifest, lockfile, persistence and available commands. Existing work was preserved in checkpoint `0c465c6`. |
| Baseline tests and production build | PASS | 73 passed, 0 failed, 0 skipped. The initial Vite entry was 361.01 kB, 117.89 kB gzip. |
| Baseline optional unused-symbol check | FAIL | Four unused imports in PriorityLab and LabTools. Removed and enabled both unused-symbol checks in TypeScript. |
| Initial layout rerun during review | FAIL | Longer value label displaced ScopeShift metrics at 768 and 1100 CSS pixels. Shortened the label and retained the missing-value explanation. |
| Final unit and integration suite | PASS | `npm.cmd test` ran 82 tests, 82 passed, 0 failed, 0 skipped. Includes nine new tests in `tests/release.test.ts`. Browser scripts are separate. |
| Final type check | PASS | `npm.cmd run typecheck` passed, including unused locals and parameters. The TypeScript project covers source and Vite configuration. |
| Standalone lint | NOT RUN | No lint script, linter configuration or installed standalone linter. Type checking is reported separately. |
| Production build | PASS | `npm.cmd run build` completed. Initial JavaScript 363.66 kB, 118.78 kB gzip. Lazy PriorityLab and Import chunks 31.65 and 48.05 kB. Parser worker 92.60 kB. CSS 49.98 kB. Local font 48.36 kB. |
| Local static hosting | PASS | Served the build locally using Vite preview and a separate static server mounted at `/ProductSandbox/`. All seven files loaded, including the worker and lazy screens. Relative references resolved. |
| Clean installation on a second machine | NOT RUN | Used the existing dependency tree. No changes were made to installed packages or the lockfile. |

## Functional evidence

| Check | Status | Evidence |
| --- | --- | --- |
| Overview | PASS | Checked populated and empty states, counts after changes, navigation, active load and restoration from JSON. |
| Product Backlog | PASS | Added and edited an item, rejected a duplicate display ID, searched and filtered missing estimates, used title sort and bulk priority editing, reloaded and deleted a selected item. Tests check all-scenario removal and source identity. |
| PriorityLab | PASS | Exercised all six framework selectors, settings and Ready filters. Checked the per-method Review later filter, What-if discard, comparison and CSV export. Missing and zero effort, unknown units, ties and invalid inputs have automated coverage. |
| Reference calculations | PASS | RICE 750 × 0.5 × 72% ÷ 1.5 = 180. ICE 9 × 6 × 4 = 216. WSJF (13 + 5 + 3) ÷ 3 = 7. Custom benefit and cost each normalized to 0.75 give 75 at weights 70 and 30. MoSCoW and the matrix return categories. |
| ScopeShift | PASS | Verified 40/40, 43/40 and 35/40 loads, copied a scenario, compared alternatives and removed an included item. Zero capacity was rejected. Tests cover time units, mixed-unit comparisons, missing estimates, dependency cycles, unresolved parents and nested effort replacement. |
| SpecProof | PASS | Edited story fields, added and deleted a criterion, changed and reverified a criterion, excluded categories without a reason, checked 10% and No score, navigated to the backlog and reloaded. Coverage does not establish quality. |
| Smart Import | PASS | Downloaded the four employee portal files. Changed one header in a disposable CSV copy, checked that manual selection was required, mapped it to story points, reviewed and confirmed. Tested manual entry, cancellation, updated exports, XLSX and unknown custom fields. |
| Parsing edge cases | PASS | Node or browser checks exercised empty, malformed and headerless inputs, semicolon and tab delimiters, multiline quotes, BOM, Cyrillic, repeated headers, invalid XLSX, multiple sheets, cached values, sparse cells and workbook dates. |
| Source integrity | PASS | Checked repeated and changed inputs, duplicate keys, distinct Jira instances, changed keys, ambiguous matches and local conflicts. Local scoring, verification, release membership and numeric identity survived relevant reimports. |
| Import History | PASS | Checked creation and update counts, confirmation timestamps in history and origin metadata, full and partial undo, selected or edited record protection and an aborted write that left history unchanged. |
| Mapping Templates | PASS | Created, applied, renamed and deleted a template. Checked last use, changed column detection, repeated header order and preservation of records after template deletion. |
| Quick Guide | PASS | Reviewed current workflow descriptions and tested guide navigation to Overview and SpecProof. Checked the calculation view with no scored items. |
| Complete CSV and Excel journey | PASS | `node tests/release.browser.mjs` passed. ESS-21 scored 512, required ESS-22, left 35 story points available, reached 10% coverage and retained planning data after reload. Two updated records changed the remaining capacity to 32. Excel restored the original estimates without duplicating five items. Undo returned capacity to 32. |
| Recovery and data isolation | PASS | Checked a damaged legacy record, rejection of an invalid backup, valid restore, simulated quota refusal and retry, double confirmation, immediate refresh after a story edit, sample deletion and reset, and switching between independent workspaces. |
| Physical disk or browser quota exhaustion | NOT RUN | Simulated a quota exception and an aborted transaction. No disk was filled. |

## Privacy, dependencies and repository review

| Check | Status | Evidence |
| --- | --- | --- |
| Repository and history inspection | PASS | Reviewed paths and scanned reachable Git snapshots, commit messages and maintained files for common credential patterns, personal information and URL indicators. No publication blocker identified. A historical email-like match was a package version. An old local setup path was removed from the current README. Prior commits retain historical documentation. This was a targeted review, not a guarantee of absence. |
| Publication data | PASS | Built-in scenarios, portal examples and spreadsheet downloads come from fictional data in source. No tracked real Jira export, employee list, private backup or environment file was found. |
| Dependency audit | PASS | `npm.cmd ls --depth=0` succeeded. Direct dependencies matched the lockfile. npm registry tarballs include integrity metadata. `npm.cmd audit` reported 0 known vulnerabilities at review time. Registry access was used for package metadata only. |
| Obsolete functionality | PASS | No current model service, AI library, model worker or retired module route was found. The spreadsheet parser worker remains required. No dependency needed removal or upgrade. |
| Browser traffic and rendering | PASS | Production journey monitored requests, HTTP failures, JavaScript exceptions and console errors. No unexpected external request or console error was observed. Markup-like imported text remained text. No raw HTML rendering or dynamic code evaluation found in application source. |
| Spreadsheet handling | PASS | Inspected workbook entry filters and XML checks. Macros and formula instructions are not run. Tests exercised formula-like CSV prefixes, quoted fields and inline XLSX strings. Cached results can be stale. Review spreadsheet exports before sharing them. |
| Git exclusions | PASS | Checked representative environment, dependency, build, temporary, private data and export paths with `git check-ignore`. Ignore rules do not change tracked history. |
| English-language review | PASS | Current documentation, developer comments and interface copy reviewed. Intentional Cyrillic remains in import aliases, the fictional Cyrillic sample and multilingual parser tests. Historical commits and user content were preserved. |
| Formal penetration test or external security certification | NOT RUN | Scope covered local code, data flow, dependencies and targeted defensive tests. |

## Layout, accessibility and performance

| Check | Status | Evidence |
| --- | --- | --- |
| Final responsive layout | PASS | `node tests/layout.browser.mjs` passed across eight screens at 320×680, 375×812, 768×1024, 1024×576, 1100×750, 1280×720, 1366×768, 1440×900 and 1920×1080. Checked alignment, clipping, backlog width, dialog controls, release filters and workspace actions. |
| Keyboard, focus and labels | PASS | Exercised keyboard search, Enter, Escape, return of focus and outside dismissal. Checked visible focus rules and manual input groups. No unnamed visible buttons, text boxes, combo boxes, checkboxes or numeric controls were reported in the eight default screens during the scale checks. |
| Display scaling approximation | PASS | Edge device scale factors 1.25 at 1092×614 CSS pixels and 1.5 at 1280×720. No page-level horizontal overflow observed. These runs did not change Windows settings. |
| Physical devices, other browser engines and assistive technologies | NOT RUN | Check Windows scaling on hardware, touch, high contrast and a screen reader. No accessibility certification is claimed. |
| Large synthetic file | PASS | One local Edge run with a 212,817-byte CSV, 5,000 generated rows and one 50,000-character description reached the analysis summary in 646 ms and confirmed persistence in 971 ms from file selection. Checked 50 rendered rows, search, an edit to the last record and reload. Timings include automation and are specific to this run. |
| Maximum-size or complex third-party workbooks | NOT RUN | Test additional synthetic desktop spreadsheets and approved anonymized exports in private profiles. No real employer or customer data was used. |
| Pages preparation | PASS | Rechecked 82 tests and the production build at `/productsandbox/`. The Edge journey passed, including downloads, CSV and XLSX, persistence, refresh, undo and favicon decoding. A separate static server served all eight files. |
| Public deployment | PASS | Deploy ProductSandbox succeeded for `5d763d7`. The public `/ProductSandbox/` path returned HTTP 200. A clean Edge profile passed the release journey including CSV and Excel imports, scoring, release planning, requirements, export, reload, updates, templates, undo and failed writes. |

## Owner handoff

The two recorded failures were intermediate findings and passed their final checks. No unresolved publication blocker was identified for a portfolio demo. Keep demonstrations synthetic, use a dedicated browser profile and decide on licensing before granting reuse rights. Review the Git author metadata and the repository visibility settings before future releases. The application cannot synchronize concurrent edits or recover browser data after deletion without a backup.
