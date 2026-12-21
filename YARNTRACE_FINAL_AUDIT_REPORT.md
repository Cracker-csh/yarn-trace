# YarnTrace — Final System Audit & End-to-End Verification Report

**Audit Date:** 2026-12-22  
**Target Branch:** `bhumit_dev`  
**Audit Scope:** Full Code Audit, Isolated Live PostgreSQL End-to-End Workflow Test, Business Logic Validation, Data Integrity, Security & RBAC Enforcement, Frontend/Backend Builds, and VPS Deployment Readiness.

---

## 1. Executive Readiness Assessment

**Overall Status:** **READY FOR STAGING / VPS DEPLOYMENT** *(Local & Remote-DB Verified; Live VPS Deployment Not Yet Run — No VPS SSH Access Available)*

All 10 Plant Modules (Phases 1–4) and their integration into YarnTrace's existing KG-based Inventory, Purchase Orders (103% ceiling), Parties, Products, Roles/Permissions, and Audit Log architecture have been audited, bug-fixed, and verified against both mocked unit test suites and live Supabase PostgreSQL end-to-end execution.

---

## 2. Verified Completed Functionality

| Phase / Module | Backend Endpoint / Service | Frontend Route(s) | Verification Status |
| :--- | :--- | :--- | :--- |
| **Phase 1 — Order Master** | `/api/v1/orders` (`OrdersModule`) | `/orders`, `/orders/[id]`, `CreateOrderModal.tsx` | Verified (`orders.service.spec.ts` + Live DB E2E + HTTP Auth/DTO) |
| **Phase 1 — Yarn Requirement Integration** | `PurchaseOrdersService`, `InventoryService.issueStock` | `/purchase-orders`, `IssueStockModal.tsx` (`soNumber` + SO auto-match) | Verified (103% ceiling & SO linkage in Live DB E2E + `inventory.service.spec.ts`) |
| **Phase 1 — Production Flow (8-Stage Spine)** | `/api/v1/production-flow` (`ProductionFlowModule`) | `/production-flow` | Verified (`production-flow.service.spec.ts` + Live DB E2E) |
| **Phase 2 — Preparatory & Beams** | `/api/v1/preparatory` (`PreparatoryModule`) | `/preparatory` | Verified (`preparatory.service.spec.ts` + Live DB E2E) |
| **Phase 2 — Loom Plan & Weaving** | `/api/v1/loom-plan` (`LoomPlanModule`) | `/loom-plan`, `/weaving` | Verified (`loom-plan.service.spec.ts` + Live DB E2E) |
| **Phase 3 — WIP Stage Modules** | `/api/v1/stages` (`StagesModule`) | `/folding`, `/dyeing`, `/shearing`, `/csp` (`StageWipLedger.tsx`) | Verified (`stages.service.spec.ts` + Live DB E2E) |
| **Phase 3 — Dispatch & Trims / Blockers** | `/api/v1/dispatch` (`DispatchModule`) | `/dispatch`, `/trims` | Verified (`dispatch.service.spec.ts` + Live DB E2E) |
| **Phase 4 — Management Delay Dashboard** | `/api/v1/plant-rollup/delays` (`PlantRollupModule`) | `/dashboard` (`Schedule Pulse` + `Management — Delays` tab) | Verified (`plant-rollup.service.spec.ts` + Live DB E2E + `next build`) |
| **Phase 4 — Procurement Net-to-Procure** | `/api/v1/plant-rollup/net-to-procure` | `/procurement` | Verified (`plant-rollup.service.spec.ts` + Live DB E2E + `next build`) |
| **Phase 4 — Buyer-PO DPR Report** | `/api/v1/plant-rollup/dpr`, `/dpr/export` | `/dpr` | Verified (`plant-rollup.service.spec.ts` + Live DB E2E + `next build`) |
| **Health & Core Ledger Reuse** | `/api/v1/health`, `/inventory`, `/production`, `/traceability` | `/inventory`, `/workflow`, `/transactions`, `/production`, `/traceability` | Verified (`health.controller.spec.ts` + HTTP 200 `/api/v1/health`) |

---

## 3. Bugs Discovered & Fixed During Final Audit

1. **Order Detail Crash (`OrdersService.findOne` & `frontend/src/app/orders/[id]/page.tsx`):**
   - *Bug:* `OrdersService.findOne()` returned `currentStage`, `balancePcs`, and `blocker` nested under `order.flow`, while `orders/[id]/page.tsx` accessed `order.balancePcs.toLocaleString()`, `order.currentStage`, and `order.blocker` at top level (`TypeError` crash when opening `/orders/[id]`).
   - *Fix:* Exposed `currentStage`, `balancePcs`, `blocker`, `flowCheck`, and `metrics` at top-level in `OrdersService.findOne()` (`backend/src/orders/orders.service.ts`), added fallback `order.balancePcs ?? order.flow.balancePcs` in `orders/[id]/page.tsx`, and locked with a Jest assertion in `orders.service.spec.ts`.

2. **Buyer-PO DPR Triple-Counting CSP Output (`backend/src/plant-rollup/plant-rollup.service.ts`):**
   - *Bug:* `getDprReport()` summed all `CSP` rows (`CUT + STITCH + PACK`) instead of filtering to final `PACK` output, overcounting `cspPackedPcs` when Cut, Stitch, and Pack sub-steps were recorded.
   - *Fix:* Restricted `cspToday` snapshot to `(r.subStep === 'PACK' || !r.subStep)`, aligned with `ProductionFlowService`, and added regression unit coverage in `plant-rollup.service.spec.ts`.

3. **Prisma Remote DB Transaction Timeout (`P2028` on Supabase Pooler — `backend/src/prisma/prisma.service.ts`):**
   - *Bug:* During live E2E tests against remote EU-West-1 Supabase, multi-step `$transaction` calls (`InventoryService.addOpeningStock`) hit Prisma's default `5000ms` interactive transaction timeout (`P2028`).
   - *Fix:* Configured `transactionOptions: { maxWait: 10000, timeout: 15000 }` in `PrismaService` constructor so all multi-step inventory and plant `$transaction` blocks tolerate WAN/pooler latency reliably.

4. **Preparatory Running Yarn Balance Filter Bug (`backend/src/preparatory/preparatory.service.ts`):**
   - *Bug:* Filtering beams by `status` or `beamType` in `findAll()` caused `remainingSoYarnBalanceKg` to omit earlier consumed beams on the same SO outside the filtered view.
   - *Fix:* Computed running SO balance across all beams of each matched `salesOrderId` before projecting onto filtered results.

5. **Loom Plan `CONSUMED` Beam Status & Real Inventory Stock Shortage Check (`backend/src/loom-plan/loom-plan.service.ts`):**
   - *Bug:* Moving a finished beam from `ALLOCATED` to `CONSUMED` flipped `beamReady` to `false`, and `liveYarnStatus` did not check available `Lot` stock across warehouse locations.
   - *Fix:* Treated `READY`, `ALLOCATED`, and `CONSUMED` beams as `beamReady = true`, and integrated `prisma.lot.findMany` stock totals by `yarnCount` into `liveYarnStatus`.

6. **RBAC Role Assignment Drift in `sync_permissions.js` & `seed.ts`:**
   - *Bug:* In the live database, `PRODUCTION_HEAD`, `STOCK_HEAD`, `QUALITY_HEAD`, and `VIEWER` lacked the newly added `plant.*` / `orders.*` permissions (`plant.view`, `plant.manage`, `orders.view`), and `frontend` plant pages used `!isViewer` instead of granular action capabilities.
   - *Fix:* Updated `backend/prisma/sync_permissions.js` & `seed.ts` (`node prisma/sync_permissions.js` synced live DB: `+3` to `PRODUCTION_HEAD`, `+5` to `STOCK_HEAD`, `+2` to `QUALITY_HEAD`, `+2` to `VIEWER`) and updated `frontend/src/hooks/usePermissions.ts` + plant pages to gate mutation buttons using `canManageOrders`, `canManagePlant`, `canManageDispatch`, and `canManagePurchaseOrders`.

7. **Frontend UI & UX Fixes:**
   - `frontend/src/components/purchase-orders/CreatePOModal.tsx`: Fixed `isEditing = Boolean(initialData?.id)` so prefilled `Raise PO` modals from `/procurement` render as **Create** rather than **Edit**.
   - `frontend/src/components/layout/Sidebar.tsx`: Changed active route match to `pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`))` so `/production-flow` no longer highlights `/production` at the same time.
   - `frontend/src/app/trims/page.tsx`: Added toast notifications and `onError` feedback handlers on `createMutation` and `updateMutation`.
   - `frontend/src/app/dpr/page.tsx` & `production-flow/page.tsx`: Added customer-type filtering on party dropdowns, `Dispatched` option in stage filter, and error handling on Excel export.

---

## 4. End-to-End Business Rules & Workflow Verification Summary

Executed live against Supabase PostgreSQL via isolated NestJS `AppModule` execution (all test entities cleaned up afterward; production stock untouched):

- **SO Linkage & Single Source of Truth:** Created isolated Velour/Fabric (`SO-E2E-...-A`) and Non-Velour/Yarn (`SO-E2E-...-B`) orders with `PORequirement` lines linked via `salesOrderId`.
- **103% Yarn Issue Ceiling:** Issued against `LOT-E2E-...` (`500 KG` -> `102 KG` allowed, `StockBalance` & `Lot` atomically decremented to `398 KG`, `AuditLog` created; `104 KG` rejected).
- **Preparatory Formula & Sizing Queue Gate:** Verified $\text{Yarn Used} = 320 \times 4200 \div (10 \times 1693) = 79.3857\text{ KG}$, verified direct-warp beam starts in `SIZING_QUEUE`, blocked loom allocation until `READY`.
- **Loom Allocation & Weaving Efficiency:** Verified allocation transitions beam to `ALLOCATED`; verified $\text{Efficiency \%} = 480 \div 400 \times 100 = 120\%$.
- **Stage WIP, Routing & N/A Rules:** Verified `SHEARING` rejected on Non-Velour order (`N/A` rendered in Flow & `null` in DPR); verified prior-stage limit (`490 > 480` rejected); verified `WIP = Opening + In − Out − Rejects`; verified both `FABRIC` & `YARN` dyeing routes and CSP `CUT` → `STITCH` → `PACK`.
- **Dispatch Readiness, Blockers & Over-Dispatch Guard:** Verified `Buyer Clarification Pending` block, `Trims Pending` block, Over-Dispatch (`450 > 420` CSP packed) rejection, and final dispatch updating `ProductionFlow` (`balancePcs = 80`, `currentStage = Dispatch`, `flowCheck.hasWarning = false`).
- **Roll-up Reports:** Verified `Management Delays` (`Days Late`, stuck stage, blocker cause), `Net to Procure` (`shortfall = 250 KG`), and `Buyer-PO DPR` (`cspPackedPcs = 420` from `PACK` only).

---

## 5. Test & Security Verification Results (Post-Final-Edit)

| Check | Scope | Result |
| :--- | :--- | :--- |
| **Backend TypeScript** | `cd backend && npx tsc --noEmit` | Passed (`0` errors) |
| **Backend Build** | `cd backend && npx nest build` | Passed |
| **Backend Jest Suite** | `cd backend && npm test` | **20/20 suites passed** (`140 passed, 11 skipped, 151 total`) |
| **HTTP Security & DTO Audit** | Ephemeral Nest HTTP server (`verify_http_security.js`) | `GET /api/v1/health` → `200`; Unauthenticated plant routes → `401`; Temporary `VIEWER` user POSTs on 6 plant write endpoints → `403`; Invalid/extra DTO properties → `400`; All 10 plant GET endpoints → `200` with zero `passwordHash` leakage |
| **Frontend TypeScript** | `cd frontend && npx tsc --noEmit` | Passed (`0` errors) |
| **Frontend Unit Tests** | `cd frontend && npm test` (`node --test`) | **8/8 passed** (`0` failed, `0` skipped) |
| **Frontend Production Build** | `cd frontend && npm run build` | Passed (**32/32** App Router routes compiled & generated) |

### Skipped Tests & Unavailable External Checks

1. **11 Skipped Tests in `backend/src/reports/excel-reconciliation.spec.ts`:**
   - Reason: Suite uses `describe.skip` when `C:\Users\mitro\Downloads\GREY YARN STOCK TRACKER.xlsx` and `C:\Users\mitro\Downloads\DTB Sourcemate Feature Overview (1).xlsx` are absent on the local machine. No business regressions exist; those tests validate legacy spreadsheet snapshots when the original Excel files are present.
2. **Automated Browser Inspection (`browser` Subagent):**
   - Reason: Chrome remote debugging was unavailable (`ENOENT: C:\Users\sbhum\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). All 32 Next.js routes passed TypeScript and static/production compilation cleanly, and API responses were verified directly against the NestJS HTTP pipeline; interactive visual sign-off in Chrome remains for the user or after enabling `chrome://inspect/#remote-debugging`.

---

## 6. Remaining Operational Notes & VPS Deployment Dependencies

- **Local Windows Running Server:** Port `4000` (`node dist/main`) and Port `3000` were already running in external user terminals (`EADDRINUSE` observed when launching secondary servers). **Restart the running backend server** so it loads the newly rebuilt `backend/dist/` output containing the Prisma transaction timeout fix, DPR CSP fix, and Orders `findOne` fix.
- **VPS Deployment Dependencies (No Docker):**
  - Ubuntu/Linux VPS with Node.js `v22.x` LTS, `pm2`, `nginx`, and Certbot/TLS certificates.
  - Managed or native PostgreSQL 15+ (`DATABASE_URL` + `DIRECT_URL`), production `JWT_*` secrets, and exact HTTPS `CORS_ORIGIN`.
  - Use [ecosystem.config.js](file:///d:/YarnTrace-main/ecosystem.config.js) and [DEPLOYMENT.md](file:///d:/YarnTrace-main/DEPLOYMENT.md) for zero-Docker PM2 orchestration, Nginx TLS termination, daily `pg_dump` backups, `/api/v1/health` monitoring, and rollback.
  - **Note:** Remote VPS deployment and live production server testing were **not** executed because VPS SSH access is not currently available.
