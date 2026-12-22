# YarnTrace — Plant Modules Build Progress

**Source of Truth:** `YarnTrace_Plant_Modules_Plan.pptx` (14 Slides — VTCL Master Workbook)  
**Target Branch:** `bhumit_dev`  
**Last Updated:** 2026-12-22

---

## Status Legend
- `Not Started` — Audit / design pending or queued in later phase
- `In Progress` — Currently under implementation & verification
- `Blocked` — Waiting on missing business decision or dependency
- `Completed` — Backend, Database, Frontend, Business Logic, and Tests verified

---

## Master Tracking Matrix

| Task ID | Phase | Module | Database | Backend | Frontend | Business Logic | Testing | Status | Files Changed | Pending Dependencies | Known Issues |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| **P0-AUDIT** | Audit | Codebase vs. 14-Slide Gap Analysis | Audited & Pushed | Audited | Audited | Audited | Baseline verified | **Completed** | `YARNTRACE_PROGRESS.md`, `YARNTRACE_TECHNICAL_NOTES.md`, `backend/prisma/schema.prisma`, `backend/prisma/sync_permissions.js`, `backend/prisma/seed.ts` | None | Local Windows running `node dist/main` locks `query_engine-windows.dll.node` during `prisma generate` EPERM; restart backend after stop to refresh native DLL |
| **P1-M1** | Phase 1 | Order Master (`Commercial → Orders`) | `SalesOrder`, `SalesOrderSizeLine`, plant enums | `OrdersModule` (`orders.controller.ts`, `orders.service.ts`, DTOs) | `/orders`, `/orders/[id]`, `CreateOrderModal.tsx`, `types/orders.ts` | Routing (`DOBBY`/`JACQUARD`, `FABRIC`/`YARN`, `VELOUR`/`NON_VELOUR`) & auto status roll-up | `orders.service.spec.ts` + `tsc`/`nest build`/`next build` | **Completed** | `backend/src/orders/*`, `frontend/src/app/orders/*`, `frontend/src/components/orders/*`, `frontend/src/types/orders.ts` | None | None |
| **P1-M2** | Phase 1 | Yarn Requirement (Extend POs + 103% ceiling) | `PORequirement.salesOrderId`, `Transaction.salesOrderId` / `soNumber` | Extended `PurchaseOrdersService` & `InventoryService.issueStock` | Extended `IssueStockModal.tsx`, `types/inventory.ts` (`soNumber`) | SO + purpose linkage (`PILE`/`GROUND`/`WEFT`), existing 103% ceiling preserved, single inventory ledger | `inventory.service.spec.ts`, `purchase-orders.service.spec.ts` | **Completed** | `backend/src/inventory/*`, `backend/src/purchase-orders/*`, `frontend/src/components/inventory/IssueStockModal.tsx`, `frontend/src/types/inventory.ts` | None | None |
| **P1-M3** | Phase 1 | Production Flow (8-Stage Spine) | Derived from live module tables | `ProductionFlowModule` (`production-flow.service.ts`, `.controller.ts`) | `/production-flow`, `constants/nav.ts` (`PLANT` section), `Sidebar.tsx` | `Balance = Order − Dispatched`, `Current Stage`, `N/A` for skipped stages, `Flow Check` stage overrun warnings | `production-flow.service.spec.ts` | **Completed** | `backend/src/production-flow/*`, `frontend/src/app/production-flow/page.tsx`, `frontend/src/constants/nav.ts`, `frontend/src/components/layout/Sidebar.tsx` | None | None |
| **P2-M4** | Phase 2 | Preparatory & Beams (`Plant → Preparatory`) | `Beam` (`BeamType`, `BeamStatus`) | `PreparatoryModule` (`preparatory.service.ts`, `.controller.ts`, `beam.dto.ts`) | `/preparatory` | `Yarn Used = Length × Ends ÷ (Count × 1693)`, sizing queue, `READY` gate before loom allocation | `preparatory.service.spec.ts` | **Completed** | `backend/src/preparatory/*`, `frontend/src/app/preparatory/page.tsx` | None | None |
| **P2-M5** | Phase 2 | Loom Plan & Weaving (`Plant → Loom Plan / Weaving`) | `LoomAllocation` | `LoomPlanModule` (`loom-plan.service.ts`, `.controller.ts`, `loom-plan.dto.ts`) | `/loom-plan`, `/weaving` | Weekly loom × day grid, beam-ready gate, yarn-shortage flag, `Efficiency % = Actual ÷ Plan@60% × 100` | `loom-plan.service.spec.ts` | **Completed** | `backend/src/loom-plan/*`, `frontend/src/app/loom-plan/page.tsx`, `frontend/src/app/weaving/page.tsx` | None | None |
| **P3-M6** | Phase 3 | Stage Modules (`Folding`, `Dyeing`, `Shearing`, `CSP`) | `StageRow` (`PlantStageType`, `DyeingRouteType`, `CspSubStep`) | `StagesModule` (`stages.service.ts`, `.controller.ts`, `stage-row.dto.ts`) | Reusable `StageWipLedger.tsx`, `/folding`, `/dyeing`, `/shearing`, `/csp` | `WIP = Opening + In − Out − Rejects`, `In <= prior applicable Out`, Non-velour Shearing guard, Fabric vs Yarn dyeing routes | `stages.service.spec.ts` | **Completed** | `backend/src/stages/*`, `frontend/src/components/plant/StageWipLedger.tsx`, `frontend/src/app/{folding,dyeing,shearing,csp}/page.tsx` | None | None |
| **P3-M7** | Phase 3 | Dispatch & Trims / Blockers (`Plant → Dispatch`, `Commercial → Trims`) | `TrimItem`, `DispatchRecord` | `DispatchModule` (`dispatch.service.ts`, `.controller.ts`, `dispatch.dto.ts`) | `/dispatch`, `/trims` | `Ready = packed & trims IN_HOUSE & Buyer Clarity OK`, exact blocker surfaced, duplicate/over-dispatch prevention | `dispatch.service.spec.ts` | **Completed** | `backend/src/dispatch/*`, `frontend/src/app/dispatch/page.tsx`, `frontend/src/app/trims/page.tsx` | None | None |
| **P4-M8** | Phase 4 | Management Delay Dashboard (`Main → Dashboard`) | Read-only roll-up | `PlantRollupModule` (`/plant-rollup/delays`) | `Management — Delays` tab & Schedule Pulse strip in `/dashboard` | `Days Late = Today − Dispatch Date` (unfinished only), stuck-stage & cause grouping, Value at Risk, SO drill-down | `plant-rollup.service.spec.ts` + `next build` | **Completed** | `backend/src/plant-rollup/*`, `frontend/src/app/dashboard/page.tsx` | None | None |
| **P4-M9** | Phase 4 | Procurement — Net to Procure (`Commercial → Procurement`) | Read-only roll-up | `PlantRollupModule` (`/plant-rollup/net-to-procure`) | `/procurement` | `Net = Outstanding Required − Available Stock (All Locations)`, shortfall-only Raise PO flow | `plant-rollup.service.spec.ts` + `next build` | **Completed** | `backend/src/plant-rollup/*`, `frontend/src/app/procurement/page.tsx` | None | None |
| **P4-M10** | Phase 4 | DPR — Daily Production Report (Buyer-PO-wise) | Read-only roll-up | `PlantRollupModule` (`/plant-rollup/dpr`, `/dpr/export`) | `/dpr` | Buyer-PO-wise live production metrics + `.xlsx` export from actual records | `plant-rollup.service.spec.ts` + `next build` | **Completed** | `backend/src/plant-rollup/*`, `frontend/src/app/dpr/page.tsx` | None | None |
| **S9-OPS** | Section 9 | VPS & Operations Readiness (No Docker) | `prisma db push` synced | Health endpoint `/api/v1/health` verified (`health.controller.spec.ts`) | Production `next build` verified (32 routes) | Env config (`DATABASE_URL`, `DIRECT_URL`), PM2 `ecosystem.config.js`, HTTPS/Nginx, backup `pg_dump` & rollback | Local checks + HTTP security audit complete; VPS SSH unavailable | **Completed (Local Prep)** | `DEPLOYMENT.md`, `ecosystem.config.js`, `backend/.env.example`, `frontend/.env.example` | VPS SSH access for live deploy | Live VPS deployment not run (no VPS access) |

---

## Latest Verification Snapshot (2026-12-22)

- **Backend (`cd backend`):**
  - `npx tsc --noEmit` — passed (exit code `0`)
  - `npx nest build` — passed (exit code `0`)
  - `npm test` (`jest --config jest.config.js`) — **20/20 suites passed**; **143 passed, 11 skipped, 154 total** *(includes `2/20 -> 10` count conversion `118.13 kg`, `0 + 4,600 - 2,760 - 31 = 1,809` WIP, `12,500 - 9,280 = 3,220` procurement, and Delay Dashboard bucket coverage; the 11 skipped tests belong to `src/reports/excel-reconciliation.spec.ts` when local Excel source workbooks are absent at `C:\Users\mitro\Downloads\`)*
  - **Senior Gap Audit (`TSK-041`–`TSK-049`):** See [YARNTRACE_FINAL_AUDIT_REPORT.md](file:///d:/YarnTrace-main/YARNTRACE_FINAL_AUDIT_REPORT.md) Sections 7–8 for the full Gap Matrix and `BLOCKED` client clarifications.
  - **Live DB E2E & HTTP Security Audit:** Full isolated workflow (`LOT-E2E` → Orders → 103% ceiling → Beams → Looms → WIP stages → Trims/Clarity/Dispatch → Delays/Procurement/DPR) passed end-to-end; HTTP security verified `200` `/api/v1/health`, `401` unauthenticated, `403` `VIEWER` write guard, `400` DTO validation, and `0` `passwordHash` leaks.
- **Frontend (`cd frontend`):**
  - `npx tsc --noEmit` — passed (exit code `0`)
  - `npm test` (`node --test test/**/*.test.mjs`) — **8/8 tests passed** (`0` failed, `0` skipped)
  - `npm run build` (`next build`) — **32/32 App Router routes compiled and built cleanly** (exit code `0`)
- **Audit Report:** See [YARNTRACE_FINAL_AUDIT_REPORT.md](file:///d:/YarnTrace-main/YARNTRACE_FINAL_AUDIT_REPORT.md) for bugs discovered, bugs fixed, skipped-test details, and VPS readiness checklist.

---

## Existing Functionality Audit Summary (Reused Modules)

| Existing Feature | Location | Integration Role in Plant System |
| :--- | :--- | :--- |
| Inventory & Lots | `backend/src/inventory`, `lots`, `frontend/src/app/inventory`, `workflow` | Authoritative stock ledger (`Lot`, `StockLocation`, `StockBalance`, `Transaction`). `IssueStock` is the hand-off into plant production with optional `salesOrderId`/`soNumber`. |
| Purchase Orders & 103% Ceiling | `backend/src/purchase-orders`, `frontend/src/app/purchase-orders` | Extended with `salesOrderId` / `soNumber` linkage on `PORequirement`; existing 103% over-issuance guard preserved. |
| KG Production Board | `backend/src/production`, `frontend/src/app/production` | Remains intact for KG-based production tracking alongside the pieces-based Plant Flow. |
| Parties, Products, Users, Roles, Audit, Traceability | `backend/src/{parties,products,users,roles,audit,traceability}` | Reused directly as master references, RBAC permission gates (`58` total permissions), and `AuditLog` audit trail. |
