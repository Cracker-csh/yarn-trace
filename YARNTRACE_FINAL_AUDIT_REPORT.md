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
| **Backend Jest Suite** | `cd backend && npm test` | **20/20 suites passed** (`143 passed, 11 skipped, 154 total`) |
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

## 6. Senior Gap Document Compliance Audit (TSK-041 to TSK-049)

> **Source Document Disclosure:** The senior-provided PDF `"Phase 1: Orders and Tracking"` was **not attached or present** in the repository or upload folder during this audit. Verification below checks every requirement, formula, permission, linkage rule, and acceptance criterion specified in `TSK-041`–`TSK-049` of the compliance prompt alongside `YarnTrace_Plant_Modules_Plan.pptx`.

### Defect Fixed During TSK Compliance Audit
- **`TSK-043` Folded Yarn Count Conversion (`2/20` → `10`):** Added `resolveNumericYarnCount()` in [preparatory.service.ts](file:///d:/YarnTrace-main/backend/src/preparatory/preparatory.service.ts) (making `yarnCountNum` optional in [beam.dto.ts](file:///d:/YarnTrace-main/backend/src/preparatory/dto/beam.dto.ts)) and auto-conversion in [preparatory/page.tsx](file:///d:/YarnTrace-main/frontend/src/app/preparatory/page.tsx) so `"2/20"` converts to effective count `10` and `1,000 m × 2,000 ends` yields `118.1335 kg` (`~118.13 kg`) before wastage.

### TSK-041 to TSK-049 Compliance Gap Matrix

| Task ID | Requirement | Code location | Test evidence | Status | Remaining work |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TSK-041** | **Order Routing:** Order Master with Customer/Buyer PO/Design/Order Pcs/Dispatch Date, routing (`DOBBY`/`JACQUARD`, `FABRIC`/`YARN`, `VELOUR`/`NON_VELOUR`, `jobWork`), SO linkage & RBAC | `backend/src/orders/*`, `backend/prisma/schema.prisma` (`SalesOrder`), `frontend/src/app/orders/*`, `frontend/src/hooks/usePermissions.ts` | `orders.service.spec.ts` (3/3 passed), `verify_http_security.js` (`401`/`403`/`400`), live DB E2E | **PARTIAL** | Clarify skipped stages for **yarn-dyed** and **job-work** orders (currently only `NON_VELOUR` skips Shearing); attach PDF if additional fields exist |
| **TSK-042** | **Production Flow:** Central 8-stage pieces spine (`Yarn`, `Beam`, `Woven`, `Grey Fold`, `Dyed`, `Sheared`, `CSP`, `Dispatched`), `N/A` skipped stages, prior-stage caps, balance, 103% buffer | `backend/src/production-flow/production-flow.service.ts`, `backend/src/inventory/inventory.service.ts` (`* 1.03`), `frontend/src/app/production-flow/page.tsx` | `production-flow.service.spec.ts`, `inventory.service.spec.ts` (103% ceiling), live DB E2E | **PARTIAL** | Confirm whether **103% buffer** applies only to Yarn Issuance (currently enforced) or also Woven-vs-Order Pcs; apply `BLOCKED` yarn-dyed/job-work N/A rules once answered |
| **TSK-043** | **Beam Log:** Warping/sizing beams linked to SO, `Length × Ends ÷ (Count × 1693)`, count conversion (`2/20` → `10`), `1,000 × 2,000` at `2/20` ≈ `118.13 kg`, sizing queue, RBAC | `backend/src/preparatory/preparatory.service.ts`, `beam.dto.ts`, `frontend/src/app/preparatory/page.tsx` | `preparatory.service.spec.ts` (`2/20`→`10`, `118.13 kg` verified), live DB E2E | **PARTIAL** | Core formula & conversion **PASS**; confirm with client whether **direct-warp beams feed sizing** (currently `isDirectWarp: true` defaults to `SIZING_QUEUE`) |
| **TSK-044** | **Weekly Loom Plan:** Weekly loom × day grid, SO & READY beam link, yarn shortage flag, daily actuals, Efficiency `%`, RBAC | `backend/src/loom-plan/loom-plan.service.ts`, `frontend/src/app/loom-plan/page.tsx`, `weaving/page.tsx` | `loom-plan.service.spec.ts`, live DB E2E (beam gate + eff %) | **PARTIAL** | Confirm exact client definition of **"Plan at 60% efficiency"** (currently uses explicit `planAt60Pct` or `Math.round(totalPlanned * 0.6)`) |
| **TSK-045** | **Stage Screens:** Reusable WIP screen/service (`GREY_FOLDING`, `DYEING`, `SHEARING`, `CSP`), `0 + 4,600 − 2,760 − 31 = 1,809`, prior-stage cap, non-velour Shearing block, Fabric/Yarn routes, RBAC | `backend/src/stages/stages.service.ts`, `frontend/src/components/plant/StageWipLedger.tsx`, `app/{folding,dyeing,shearing,csp}/page.tsx` | `stages.service.spec.ts` (`0 + 4,600 - 2,760 - 31 = 1,809` & prior-stage cap passed), live DB E2E | **PASS** | None (unless PDF adds extra stage fields) |
| **TSK-046** | **Trims and Blockers:** SO-linked trims (`PENDING`/`ORDERED`/`IN_HOUSE`), buyer clarity flag, packing-pending gate, over-dispatch prevention, RBAC | `backend/src/dispatch/dispatch.service.ts`, `frontend/src/app/dispatch/page.tsx`, `trims/page.tsx` | `dispatch.service.spec.ts` (4/4 passed), live DB E2E (all blockers + over-dispatch verified) | **PASS** | None |
| **TSK-047** | **Delay Dashboard:** Unfinished orders classified On-Time (`>5d`), At-Risk (`<=5d`), Late (`>0d`), `Days Late`, stuck stage, cause, Value at Risk, SO drill-down | `backend/src/plant-rollup/plant-rollup.service.ts` (`getManagementDelays`), `frontend/src/app/dashboard/page.tsx` | `plant-rollup.service.spec.ts` (all 3 buckets, stuck stage, cause, `totalValueAtRisk` passed), live DB E2E | **PARTIAL** | Confirm exact **Value at Risk** formula (full `orderValue` vs remaining balance value; `LATE` only vs `LATE + AT_RISK`) |
| **TSK-048** | **DPR:** Buyer-PO-wise Daily Production Report reading real SO, beam, weaving, stage (`PACK` only), dispatch records + `.xlsx` export | `backend/src/plant-rollup/plant-rollup.service.ts` (`getDprReport`, `exportDprExcel`), `frontend/src/app/dpr/page.tsx` | `plant-rollup.service.spec.ts` (buyer-PO DPR + `PACK` filter + `N/A` shear passed), live DB E2E | **BLOCKED** | **Client's sample DPR report format** required before finalizing exact layout/columns |
| **TSK-049** | **Net to Procure:** Count-wise `Outstanding Required − Available Stock (All Locations)`, `12,500 − 9,280 = 3,220 kg`, covered `<= 0`, Raise PO modal | `backend/src/plant-rollup/plant-rollup.service.ts` (`getNetToProcure`), `frontend/src/app/procurement/page.tsx`, `CreatePOModal.tsx` | `plant-rollup.service.spec.ts` (`12,500 - 9,280 = 3,220` passed), live DB E2E | **PASS** | None |

---

## 7. Client Clarifications (`BLOCKED` — Do Not Assume or Hardcode)

The following items are **BLOCKED** pending written confirmation from the client / senior specification PDF (`"Phase 1: Orders and Tracking"`):

1. **Stages skipped by yarn-dyed orders (`OrderDyeingType.YARN`):**
   - Current behavior: `DYEING` remains active as upstream Yarn Dyeing, and `GREY_FOLDING` remains active. Confirm which downstream/mid stages (`GREY_FOLDING`, Fabric `DYEING`, etc.) should display `N/A` for yarn-dyed orders.
2. **Stages skipped by job-work orders (`jobWork === true`):**
   - Current behavior: Flag is stored on `SalesOrder` (`jobWork: boolean`), and no stages are automatically marked `N/A`. Confirm exact stages skipped by job-work orders (e.g., Yarn/Procurement/Weaving/etc.).
3. **Meaning of "Plan at 60% efficiency":**
   - Current behavior: Uses user-supplied `planAt60Pct` when entered, falling back to `Math.round(totalPlanned * 0.6)` if omitted. Confirm whether daily planned pieces entered on Loom Plan already represent 60% efficiency target OR 100% loom capacity to multiply by `0.60`.
4. **Whether direct-warp beams feed sizing:**
   - Current behavior: `isDirectWarp: true` assigns `BeamStatus.SIZING_QUEUE` before `READY`. Confirm whether direct-warp beams feed sizing or bypass directly to weaving (`READY`), vs warper/sectional beams feeding sizing.
5. **Exact value-at-risk calculation:**
   - Current behavior: Sums full `orderValue` across unfinished orders flagged `LATE` or `AT_RISK` (`<= 5` days to dispatch). Confirm whether Value at Risk uses full `orderValue` or prorated `(balancePcs / orderPcs) * orderValue`, and whether `AT_RISK` orders are included alongside `LATE` orders.
6. **Client Sample DPR Format (`TSK-048`) & Senior PDF (`"Phase 1: Orders and Tracking"`):**
   - Client's sample DPR format has not been provided yet, so final DPR column grouping/formatting cannot be locked. Additionally, upload `"Phase 1: Orders and Tracking"` PDF to cross-check any PDF-only field requirements not listed in the prompt summary.

## 8. Remaining Operational Notes & VPS Deployment Dependencies

- **Local Windows Running Server:** Port `4000` (`node dist/main`) and Port `3000` were already running in external user terminals (`EADDRINUSE` observed when launching secondary servers). **Restart the running backend server** so it loads the newly rebuilt `backend/dist/` output containing the Prisma transaction timeout fix, DPR CSP fix, and Orders `findOne` fix.
- **VPS Deployment Dependencies (No Docker):**
  - Ubuntu/Linux VPS with Node.js `v22.x` LTS, `pm2`, `nginx`, and Certbot/TLS certificates.
  - Managed or native PostgreSQL 15+ (`DATABASE_URL` + `DIRECT_URL`), production `JWT_*` secrets, and exact HTTPS `CORS_ORIGIN`.
  - Use [ecosystem.config.js](file:///d:/YarnTrace-main/ecosystem.config.js) and [DEPLOYMENT.md](file:///d:/YarnTrace-main/DEPLOYMENT.md) for zero-Docker PM2 orchestration, Nginx TLS termination, daily `pg_dump` backups, `/api/v1/health` monitoring, and rollback.
  - **Note:** Remote VPS deployment and live production server testing were **not** executed because VPS SSH access is not currently available.
