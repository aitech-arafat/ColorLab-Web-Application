# ColorLab Printers V2.0 — Phase 18 Dependency Engine

Implemented in `backend/src/core/modules/dependencies.ts`.

## Supported Semantic Version Ranges
- Wildcards: `*`, `x`
- Exact: `1.2.3`, `=1.2.3`
- Comparators: `>=`, `<=`, `>`, `<`
- Caret (`^1.2.3`) and Tilde (`~1.2.3`)
- Space-separated AND clauses (`>=1.0.0 <2.0.0`)

## Graph Resolution & Diagnostics
`resolveModuleDependencies(targetIds, nodes, options)` performs a depth-first topological traversal returning:
- `satisfied`: Boolean
- `activationOrder`: Dependency-first ordering for bulk/chained activation
- `issues`: Structured bilingual (`messageEn`, `messageBn`) diagnostics covering:
  - `MISSING`
  - `INACTIVE`
  - `VERSION_MISMATCH`
  - `CONFLICT`
  - `CIRCULAR`
  - `INCOMPATIBLE`

`getDependentModules(moduleId, nodes, { onlyActive })` blocks unsafe deactivation or uninstall when active dependents rely on the module.
