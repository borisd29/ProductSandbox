# ProductSandbox

Help teams validate product decisions before engineering begins.

- Use React, TypeScript, Vite, Tailwind CSS and Lucide. Keep dependencies small.
- Run entirely in the browser. Use localStorage for persistence and synthetic data for demos.
- No paid services, API keys, backend, authentication, external database or mandatory runtime costs.
- Write all UI copy in English. Explain changes to the owner in Bulgarian.
- Keep ScopeShift calculations pure and test capacity boundaries and scenario comparisons.
- Maintain accessible contrast, keyboard navigation and responsive layouts.
- v0.3 includes ScopeShift, SpecProof and Agent Scenarios. Keep RoleView, PolicyPatch and Decision Log out of this milestone.
- Simulation is the default. Keep business decisions deterministic, require explicit confirmation and never download model assets without consent. Use only synthetic business data.
- Preserve existing local data. SpecProof coverage measures applicable scenarios only. Requirements warnings must never change release scope.
- Run npm test and npm run build before delivery. Update README when startup instructions change.

- Reuse src/Dialog.tsx for all new dialogs. Clicking or tapping outside must dismiss overlays without submitting changes. Keep Escape and the close button available.
