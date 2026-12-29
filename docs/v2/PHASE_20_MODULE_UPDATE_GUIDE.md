# ColorLab Printers V2.0 — Phase 20: Module Update Guide

## 1. Built-In vs External Modules
- **Built-in compiled modules** (protected core and required/domain modules shipped inside the main backend/frontend bundle) use `assisted_manual_cpanel` strategy. They update as part of verified ColorLab Core releases rather than unsafe runtime hot-swapping.
- **External extension modules** (`classification === 'external_extension'`) use `independent_package` strategy and support signed `.zip` updates via **Updates Manager → Manual ZIP Update** or a trusted remote repository.

## 2. Dependency Safety
The deterministic planner (`planner.ts`):
- Resolves required dependencies in topological order.
- Verifies projected final-state compatibility across every installed and updated module.
- Blocks updates that would break reverse dependents or fail `minCoreVersion` / `extensionApiVersion` checks.
- Stops dependent steps immediately if an earlier step fails.

## 3. Data & Settings Preservation
Module updates never delete module database tables, business records, uploaded media, or administrator settings unless an explicit migration instructs otherwise.
