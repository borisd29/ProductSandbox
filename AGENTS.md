# ProductSandbox

Help teams validate product decisions before engineering begins.

- Use React, TypeScript, Vite, Tailwind CSS and Lucide. Keep dependencies small.
- Run entirely in the browser. Use localStorage for the workspace and sessions, IndexedDB for large reports and WebLLM Cache Storage for model assets. Preserve older keys and never clear unrelated data.
- No paid services, API keys, backend, authentication, external database or mandatory runtime costs.
- Write all UI copy in English. Explain changes to the owner in Bulgarian.
- Keep ScopeShift calculations pure and test capacity boundaries and scenario comparisons.
- Maintain accessible contrast, keyboard navigation and responsive layouts.
- v0.3 includes ScopeShift, SpecProof and Agent Scenarios. Keep RoleView, PolicyPatch and Decision Log out of this milestone.
- Simulation is the default. Keep business decisions deterministic, require explicit confirmation and never download model assets without consent. Use only synthetic business data.
- Preserve existing local data. SpecProof coverage measures applicable scenarios only. Requirements warnings must never change release scope.
- Run npm test and npm run build before delivery. Keep README and PROGRESS.md current.
- Reuse src/Dialog.tsx for all new dialogs. Clicking or tapping outside must dismiss overlays without submitting changes. Keep Escape and the close button available.

## Agent Scenarios

- Keep rules and workflow transitions in src/agents/rules.ts and engine.ts. Every provider must use the same permission, validation, confirmation and retry logic. Revalidate revisions and preserve completed operations.
- Keep inference in a dynamically loaded worker. Validate structured output against the user input and synthetic catalog. Only a human action can submit, confirm or approve. Record the true source of each message and operation.
- Default to Simulation even with cached weights. Require a separate opt-in for real-model evaluation. Never send conversations or device data to remote services. Never report model performance without a real run.
- Use synthetic sessions for deterministic evaluation. Keep expectations separate from the implementation and show denominators. Mock GPU and worker dependencies in automated tests. Keep real inference results, simulation metrics and software tests separate.
- Link by stable feature and criterion identifiers. Require review before creating product items. Leave proposed criteria unverified and never select new backlog items for a release automatically.
