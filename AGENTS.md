# ProductSandbox

Help teams validate product decisions before engineering begins.

- Use React, TypeScript, Vite, Tailwind CSS and Lucide. Keep dependencies small.
- Run entirely in the browser. Preserve legacy stores. Use IndexedDB for large workspace data.
- No paid services, API keys, backend, authentication, external database or mandatory runtime costs.
- Write all UI copy in English. Explain changes to the owner in Bulgarian.
- Keep ScopeShift calculations pure and test capacity boundaries and scenario comparisons.
- Maintain accessible contrast, keyboard navigation and responsive layouts.
- Keep the product free of AI runtimes and model downloads. Explain calculations in plain English, show users what to do next, and protect unfinished imports and temporary scoring edits.
- v0.3 includes Overview, Product Backlog, Smart Import, PriorityLab, ScopeShift and SpecProof. No placeholder modules.
- Preserve existing local data. SpecProof coverage measures applicable scenarios only. Requirements warnings must never change release scope.
- Run npm test and npm run build before delivery. Keep README and PROGRESS.md current.
- Reuse src/Dialog.tsx for all new dialogs. Clicking or tapping outside must dismiss overlays without submitting changes. Keep Escape and the close button available.
- Process files locally as untrusted text. Never upload, execute formulas or fetch workbook links. Keep manual entry and pasted tables available without Jira.
- Preserve immutable IDs, missing values, units and local overrides. Require preview and confirmation for imports and release changes. Keep what-if edits isolated.
- Run the existing tests, add regression coverage, and verify import, undo and scoring in the browser.
