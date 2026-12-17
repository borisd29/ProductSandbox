# ProductSandbox

ProductSandbox helps Product Owners, product managers and delivery teams test a release decision before engineering begins. Bring in a backlog, compare priorities, check requirements and explore what fits within the team's capacity. The application runs in the browser.

**Version 1.0.0** | [Live Demo](https://borisd29.github.io/ProductSandbox/). See the [release checklist](RELEASE_CHECKLIST.md) for executed checks, limitations and remaining manual tests.

![ProductSandbox overview with a fictional release plan and backlog](docs/overview.png)

## Why this project exists

A ranked spreadsheet can hide an unestimated dependency. A release can fit the team budget while its acceptance criteria remain incomplete. ProductSandbox brings those decisions into a single workspace so a team can identify assumptions, compare alternatives and explain a proposed scope.

| Area | What you can do |
| --- | --- |
| Overview | Check the active release, missing inputs, requirements gaps and latest import. Back up or restore a project. |
| Product Backlog | Create and edit items, change local priorities in bulk, search, filter and inspect original source fields. |
| PriorityLab | Score work with six methods, compare rankings, try temporary changes and export results. |
| ScopeShift | Plan releases in story points or time, review blockers and compare capacity across scenarios. |
| SpecProof | Draft user stories, verify Given / When / Then examples and check ten scenario categories. |
| Smart Import | Enter multiple items, paste a list or table, or review a local CSV, TSV or XLSX file. |
| Import History | Inspect counts, timestamps and sources. Undo eligible changes while protecting subsequent edits. |
| Mapping Templates | Save and reuse field mappings, review changed columns and edit, duplicate or delete templates. |
| Quick Guide | Follow a workflow and jump to a relevant screen. The question mark opens help for the current page. |

## Run locally

Use Node.js 24 or 26 and npm. The release review used Node.js 26.15.0 and npm 11.21.3. In VS Code, open the repository folder and choose **Terminal → New Terminal**. In Windows PowerShell, run these commands for a fresh checkout.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the **Local** address printed by Vite, usually `http://localhost:5173/`. Keep the terminal open. Press **Ctrl+C** to stop the server. Use `npm` instead of `npm.cmd` on macOS or Linux. Installing packages needs access to npm. Running the application requires no account, API key, paid service or separate backend.

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the development server. |
| `npm.cmd test` | Run Node's unit and integration tests using the TypeScript sources. |
| `npm.cmd run typecheck` | Run strict TypeScript checks, including unused imports and parameters. |
| `npm.cmd run build` | Check types and generate the static site in `dist/`. |
| `npm.cmd run preview` | Serve the generated build locally for verification. |

For a local review, run the tests and build, then start the preview. Use the printed URL. The preview and development servers typically use different ports and therefore different browser storage.

Optional browser checks require Microsoft Edge and `playwright-core` available to Node locally or through `NODE_PATH`. They start temporary production previews and use separate profiles. Run them after building.

```powershell
node tests/layout.browser.mjs
node tests/release.browser.mjs
```

## Try a decision with fictional data

Download the fictional [employee portal CSV](examples/portal.csv) and [updated CSV](examples/portal-updated.csv) from the repository or use Smart Import to generate the same records locally. The in-app downloads also include an Excel workbook.

1. Open **My workspace** at the top right. **Open demo workspace** takes you to a separate employee portal backlog. Its original **Spring** release uses 19 of 16 story points. LAB-2 depends on LAB-8 outside the release. Use **New scenario** to explore a different plan.
2. Return through **Demo workspace → Return to my workspace**. For a clean walkthrough, use a fresh browser profile, then choose **My workspace → Delete demo data**. Review the affected examples and confirm.
3. In **Smart Import**, download **Jira CSV**. Open the downloaded file and enter `ESS training` as the source identifier. Review the field mapping, preview the five items and confirm. Save a template if you plan to repeat the import.
4. Open **Product Backlog**. Find ESS-21 and select **Score**. In PriorityLab choose RICE, set **Effort (person-months)** to 2 and press Enter. The expected score is 640 × 2 × 80% ÷ 2 = 512. Expand **Formula** to inspect the calculation.
5. Compare frameworks, then return to editing. Select ESS-21 and choose **Send to ScopeShift**. Review the dependency on ESS-22 and confirm **Add 1 item**. In an empty 40-point plan, 35 story points remain.
6. Open the item's readiness score. Complete the story, edit a criterion and mark it **Verified** after review. Set **Happy path** to **Covered**. With nine unassessed categories, coverage is 10%.
7. Export the filtered selection from PriorityLab. Wait for **Saved locally**, reload the page and check the plan and the story. Import **Updated Jira CSV** with the same source identifier. ESS-21 changes to 8 story points and ESS-22 changes status. Confirm that your local effort and requirements remain.
8. Try **Excel backlog** with the same identifier to compare the original spreadsheet with the updated records. **Custom fields CSV** includes an unfamiliar column to map, preserve or ignore.

### Start without Jira

**Add item** requires a title. Leave unknown estimates and value blank. **Enter work items manually** supports several rows, optional additional fields and an external ID for later updates. **Paste table** accepts a header row or a list using **One title per line, without a header**. Review the preview before confirming. Imported work stays outside release scope until selected.

In Product Backlog, click a title to edit it. Use **Item IDs** to change the default PS prefix or set a unique **Item ID** on a single record. Internal IDs keep release selections and requirements linked. **Select multiple → Change priority → Apply priority** changes local priorities. **Exit selection** returns the checkboxes to release selection. **Reset view** clears search, filter and sort without changing scope.

### Import and reconcile

- Export a filtered set of issues as CSV. A sample Jira query is `project = ABC AND resolution = Unresolved ORDER BY Rank ASC`. Replace ABC with a project you are authorized to use. Include the issue ID, key, summary and relevant planning fields. Omit private information. ProductSandbox does not connect to Jira.
- Check the worksheet, header row, delimiter, encoding and sample text. Use **Show full cell text** for long entries. Prefer ISO dates such as `2026-03-01`. Use Windows-1251 for older Cyrillic files where appropriate.
- Use a distinct, consistent source system and identifier per installation. Review uncertain column matches, especially numeric custom field IDs. Repeated Sprint values preserve their source order. Set mappings for priorities, types, confidence and time units. Review or exclude invalid rows.
- After confirmation, save a named template. Templates store mappings, conversions, filters and file settings. Review added or missing columns on reuse. Save a new template for different conversion rules.
- Reimports prefer a stable issue ID, with keys and external IDs used for matching. A title alone requires review. Choose add, update, both or individual decisions. Empty fields keep existing values. Missing rows do not delete work. Review conflicting edits before choosing local or incoming values.
- **Import History → Undo import** checks later edits and release selections. A partial undo retains protected records. Keep a backup before significant changes.

## How to interpret results

### Prioritization

| Method | Interpretation |
| --- | --- |
| RICE | Reach for a consistent period × impact × confidence as a fraction ÷ effort in person-months. An explicitly adapted version uses story points. |
| ICE | Impact × confidence × ease. Each input uses its own rating on the configured scale, initially 1–10. |
| WSJF | (Relative business value + time criticality + risk reduction or opportunity) ÷ job size. Story points are an optional size input. |
| MoSCoW | Classify commitments as Must, Should, Could or Won't Have This Time. Compare groups with release capacity. |
| Value vs Effort | Compare business value and story points with configurable thresholds to classify work in four quadrants. |
| Weighted | Normalize each benefit or cost across its range, multiply by its weight and sum. Weights must total 100%. Lower cost scores higher. |

Ranks cover the whole backlog. Equal scores share a rank. Missing inputs and invalid denominators leave a row incomplete. Use **Incomplete**, **Review later**, **Bulk edit** or spreadsheet paste to work through gaps. Enter or leave an input to commit a number. Select **Columns and editing tips** to adjust the table. **Compare frameworks** shows results side by side.

**What-if mode** keeps a separate draft until you apply selected changes and settings. Leaving can discard these edits. Exports include selected rows across pages, or the filtered rows if nothing is selected. Available formats are CSV, XLSX and JSON.

### Release planning

All scenarios share item edits. Each has its own capacity and selection. **Compare scenarios** shows utilization across different units. Effort differences require matching units and complete estimates. Use **View selected items** and **View scope** to inspect membership.

- Planned effort sums known estimates in the selected unit. When ancestors and descendants are selected, only the lowest selected descendants contribute effort. Record any other parent work separately. Review cycles and missing references manually.
- Utilization equals effort divided by capacity. Remaining capacity equals capacity minus effort. A negative balance indicates overload. Capacity must be positive. Missing estimates produce a partial result.
- One man-day equals eight man-hours. Story points are independent of time. The original Balanced release uses 32 of 40 story points, or 124 of 160 man-hours based on separately supplied time estimates.
- Business value is a team rating from 1 to 100. The share compares known scores in scope with all known backlog scores. The original Balanced release includes 510 of 835 points, or 61.1%. This measure does not predict revenue. Priority carries no mathematical weight.
- The optional capacity filter tries selected items in priority order with required blockers first. It can miss a better combination. Review the proposal before confirming. Existing selections are retained.

**Manual check** — Copy the original Balanced release with **New scenario**. Add PS-104 for exactly 40 points, then PS-106 for a three-point overload. Increase capacity to 45. Two points remain. Confirm the original scope is unchanged.

### Requirements

Search by title, display ID or imported key. Use arrows and Enter to choose an item. Write **As a**, **I want** and **So that**. Editing a verified criterion clears verification. The checklist covers normal use, missing or invalid input, access, decisions, duplicate actions, service failure, recovery, escalation and accessibility.

Coverage is the rounded percentage of covered categories among the ten categories that apply. **Missing** and unassessed categories stay in the denominator. **Not applicable** removes a category immediately. A reason is optional. Excluding all categories gives **No score**. Story completeness and verification are separate checks. Coverage cannot establish requirement quality. Warnings leave the release decision with the user.

**Manual check** — In the original main workspace, the single sign-on example starts at 6/9, or 67%. Cover **External system failure** for 7/9, or 78%. Exclude the same category for 6/8, or 75%. The report export example starts at 100%.

## Architecture and privacy

React, TypeScript, Vite, Tailwind CSS, Lucide and locally bundled Inter provide the interface. An import worker uses Papa Parse, fflate and fast-xml-parser. Calculations run locally. Relative asset paths support static hosting under a subdirectory. Serve the built files over HTTPS or local HTTP.

IndexedDB stores two separate workspaces per browser origin and profile. Each shares one backlog across modules. Legacy localStorage projects are preserved. **Overview → Back up project** downloads a JSON copy. **Restore backup** replaces only the active workspace after confirmation. Use trusted backups. Wait for **Saved locally** before closing. If saving fails, keep the tab open, choose **Back up unsaved work**, free storage and retry. **Project unavailable** allows recovery from a backup.

The application has no login, sync server, analytics or remote model. Browser storage and downloaded files are not encrypted by the app. People with access to the profile, or scripts on the same origin, may access stored information. Use fictional or authorized, minimized data. Never commit personal exports or backups. Clearing site data removes local work. Avoid editing one project in multiple tabs. The app requests disabled autocomplete, but browser settings and extensions can override it.

**Workspaces** manages built-in examples for the active workspace. **Delete demo data** removes recognized examples and their requirements from release selections. **Reset demo data** restores the original 12 main or 24 demo examples. Both actions discard edits to those examples. Personal items, imported files' records, history and user scenarios remain. Mixed releases retain personal items. Downloaded sample files imported manually are ordinary imports.

## Limits and further reading

- Files are limited to 5 MB, 5,001 rows including the header, 150 columns, 200,000 cells and 50,000 characters per cell. Titles can contain up to 500 characters. XLSX expansion is limited to 24 MB and 1,000 archive entries. JSON restore accepts up to 50 MB.
- Convert legacy XLS first. Encrypted workbooks, macro execution, recalculation, external links and formatting recovery are outside scope. Only stored cell values are read. Check date conversions and cached formula values.
- Backlog and scoring tables display 50 items per page. SpecProof shows up to 100 search matches. Storage capacity varies by device. Large histories can make backups and saves slower.
- See [engineering notes](PROGRESS.md) and [earlier milestones](PROJECT_PROGRESS.md) for design decisions and compatibility details.

## GitHub Pages

In the repository, select **Settings → Pages → Build and deployment → Source → GitHub Actions**. Run **Deploy ProductSandbox** from the Actions tab on `main` after enabling Pages. Subsequent pushes to the default branch `main` run the workflow automatically. Only the build output is deployed. Tests and type checking must pass first.

The workflow derives the project path from the repository name. Local development keeps Vite's relative base. Screens use in-memory navigation. Refresh returns to Overview with the saved workspace. To check the project path locally on Windows, run the following commands with Edge and Playwright Core available.

```powershell
npm.cmd run build -- --base=/ProductSandbox/
$env:PAGES_BASE = '/ProductSandbox/'
node tests/release.browser.mjs
```

## Project ownership

ProductSandbox is an independent Product Management portfolio project. It is not affiliated with Jira, Atlassian or SAP. Codex assisted with development, documentation and testing. The project owner has not selected a license. Third-party components retain their respective licenses.
