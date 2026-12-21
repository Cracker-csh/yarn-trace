# YarnTrace Plant Modules — Technical & Architecture Notes

**Source Document:** `YarnTrace_Plant_Modules_Plan.pptx` (14 Slides)  
**Purpose:** Document repository architecture, database gap analysis, entity relationships, calculations, business rules, and implementation decisions across Phases 1–4.

---

## 1. Existing Architecture Summary

- **Frontend:** Next.js `16.5.3` (App Router), React 19, TypeScript, Tailwind CSS, Redux Toolkit (`authSlice`, `uiSlice`), TanStack Query, Axios (`frontend/src/lib/axios.ts` targeting `/api/v1` with JWT refresh queue).
- **Backend:** NestJS 11 REST API under `/api/v1` (Swagger at `/api/docs`), global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`, `enableImplicitConversion`), `JwtAuthGuard` + `PermissionsGuard` (`@RequirePermission`), `TransformInterceptor`, `LoggingInterceptor`, `AllExceptionsFilter`.
- **Database:** PostgreSQL via Prisma 6 (`backend/prisma/schema.prisma`), `Decimal(12, 4)` for KG quantities, relational integrity + `AuditLog` diff snapshots.

### Existing Navigation (`frontend/src/constants/nav.ts`)
- **MAIN:** Dashboard (`/dashboard`), Stock Workflow (`/workflow`), Inventory (`/inventory`), Transactions (`/transactions`), Production (`/production`), Traceability (`/traceability`)
- **COMMERCIAL:** Purchase Orders (`/purchase-orders`), Products (`/products`), Parties & Suppliers (`/parties`), Reports & Analytics (`/reports`)
- **GOVERNANCE:** Users (`/users`), Roles & Permissions (`/roles-permissions`), Audit Logs (`/audit-logs`)

### Target Navigation Additions (from Presentation Slides 5–12)
- **MAIN:** Dashboard (Management Delay tab/section integrated into `/dashboard`)
- **COMMERCIAL:** Orders (`/orders`), Procurement (`/procurement`), Trims (`/trims`), alongside existing Purchase Orders, Products, Parties & Suppliers, Reports
- **PLANT (new section):**
  - Production Flow (`/production-flow`)
  - Preparatory (`/preparatory`)
  - Loom Plan (`/loom-plan`)
  - Weaving (`/weaving`)
  - Grey Folding (`/folding`)
  - Dyeing (`/dyeing`)
  - Shearing (`/shearing`)
  - CSP (`/csp`)
  - Dispatch (`/dispatch`)

---

## 2. Database Gap Analysis & Core Plant Entity Model (Slide 13)

Existing schema covers `User`, `Role`, `Permission`, `Yarn`, `Lot`, `StockLocation`, `StockBalance`, `Transaction`, `TransactionItem`, `ProductionTeam`, `ProductionOrder`, `YarnAllocation`, `ConsumptionRecord`, `ProductionReturn`, `ProductionOutput`, `Product`, `Delivery`, `Party`, `PurchaseOrder`, `PORequirement`, `DyeingOrder`, `DyeingMovement`, `AuditLog`.

### New & Extended Entities Needed

1. **`SalesOrder` (Order Master — Slide 5 & 13)**
   - Key: `soNumber` (unique SO No, e.g. `SO-5992` / `5992`)
   - Links: `customerId -> Party`, optional `productId -> Product`
   - Routing & Header: `buyerPo`, `design`, `orderType`, `weave` (`DOBBY` | `JACQUARD`), `dyeing` (`FABRIC` | `YARN`), `finish` (`VELOUR` | `NON_VELOUR`), `jobWork` (boolean + `jobWorkDetails`), `orderPcs` (`Int`), `dispatchDate` (`DateTime`), `orderValue` (`Decimal?` for dashboard value-at-risk), `status` (computed/cached), `remarks`.
   - Children: `SalesOrderSizeLine[]` (`size`, `gsm`, `pcs`, `weightPerPcGrams?`), `PORequirement[]`, `Beam[]`, `LoomAllocation[]`, `StageRow[]`, `DispatchPlan` / `TrimItem[]`, `DispatchRecord[]`.
   - Note: `Transaction.salesOrderId` / `salesOrderNumber` also added cleanly so Issue-to-Production tags SO + purpose directly without duplicating the inventory ledger.

2. **`PORequirement` Extension (Module 2 — Slide 13 & 14)**
   - Add optional `salesOrderId -> SalesOrder` and `soNumber` index so every yarn requirement line can link to a Sales Order while preserving existing `PurchaseOrder` & 103% ceiling validation in `InventoryService.issueStock`.

3. **`Beam` (Module 4 — Slide 7 & 13)**
   - `salesOrderId`, `beamNumber`, `beamType` (`PILE` | `GROUND`), `split`, `totalEnds`, `tapePerPc`, `yarnCount`, `lengthMade`, `yarnConsumedKg` (`= Length × Ends ÷ (Count × 1693)`), `isDirectWarp`, `sizingStatus` (`DIRECT` | `IN_SIZING_QUEUE` | `SIZED`), `status` (`WARPING` | `SIZING_QUEUE` | `READY` | `ALLOCATED` | `CONSUMED`), `loomNumber`, `piecesEquivalent`.

4. **`LoomAllocation` & `WeavingLog` (Module 5 — Slide 8 & 13)**
   - Weekly `loomNumber` + `weekStart` + `salesOrderId` + `beamId?` + daily planned/actual pieces (`Mon..Sun`), `planAt60Pct`, `beamReady`, `yarnStatus`, `efficiencyPct = (actual / planAt60) * 100`.

5. **`StageRow` (Module 6 — Slide 9 & 13)**
   - Shared WIP ledger for `GREY_FOLDING`, `DYEING`, `SHEARING`, `CSP` (`salesOrderId`, `stage`, `date`, `route` [`FABRIC`/`YARN`], `subStep` [`CUT`/`STITCH`/`PACK`], `lotShade`, `openingPcs`, `inPcs`, `outPcs`, `rejectsPcs`, `wipPcs = Opening + In − Out − Rejects`, `remarks`).

6. **`TrimItem` & `DispatchRecord` (Module 7 — Slide 10 & 13)**
   - Per-SO buyer clarity (`buyerClarityOk`, `clarityNotes`) + `TrimItem[]` (`trimName`, `status`: `PENDING` | `ORDERED` | `IN_HOUSE`, `inHouseDate`) + `DispatchRecord[]` (`dispatchedPcs`, `dispatchDate`, `manifestNumber`, `vehicleNumber`, `remarks`).

---

## 3. Core Business Rules & Formulas (Source: Slides 3–14)

- **Enter Once, Generate Many:** Downstream screens select SO and read `buyerPo`, `customer`, `design`, `routing`, `orderPcs`, `dispatchDate` directly from `SalesOrder` (never re-typed).
- **8-Stage Spine (all in Pieces):**
  1. `Yarn` (KG issued / required % mapped cleanly alongside piece stages)
  2. `Beam`
  3. `Woven`
  4. `Grey Fold`
  5. `Dyed`
  6. `Sheared` (applicable ONLY when `finish == VELOUR`; `N/A` when `NON_VELOUR`)
  7. `CSP` (Cut → Stitch → Pack)
  8. `Dispatched`
- **Production Flow Logic (Slide 6):**
  - `Balance = Order Pcs − Dispatched Pcs`
  - `Current Stage = Last applicable stage with non-zero progress / active pending work`
  - `Flow Check`: Flags warning when any stage exceeds the output of its preceding applicable stage:
    - Fabric Dyeing path: `Beam <= Order`, `Woven <= Beam`, `Grey Fold <= Woven`, `Dyed <= Grey Fold`, `(Sheared <= Dyed if Velour)`, `CSP <= prior`, `Dispatched <= CSP`
    - Yarn Dyeing path (`dyeing == YARN`): Yarn dyeing occurs prior to Beam/Weaving (`Dyed` is yarn-dyed stage; `Woven <= Beam <= Order`, `Grey Fold <= Woven`, `(Sheared <= Grey Fold if Velour)`, `CSP <= prior`, `Dispatched <= CSP`).
- **Beam Yarn Formula (Slide 7):**
  `Yarn Used (KG) = Length × Ends ÷ (Count × 1693)` (validates `Count > 0`).
- **Loom Efficiency (Slide 8):**
  `Efficiency % = Actual Production ÷ Plan at 60% × 100`.
- **Stage WIP (Slide 9):**
  `WIP = Opening + In − Out − Rejects`, enforcing `In <= prior applicable stage Out` (plus override flag if warning).
- **Dispatch Readiness (Slide 10):**
  `Ready = (Packed Pcs >= Order Pcs or eligible packed balance > 0) && All Required Trims IN_HOUSE && Buyer Clarity OK`, otherwise surfaces exact blocker (`Packing Pending`, `Trims Ordered`, `Trims Pending`, `Buyer Clarification Pending`).
- **Delay Dashboard (Slide 11):**
  `Days Late = Today − Dispatch Date` (for unfinished orders only); groups by `Current Stage` and `Delay Cause`.
- **Procurement Net-to-Procure (Slide 12):**
  `Net to Procure = Outstanding Required KG − Available Stock (All Locations)`. If `<= 0`, status is `Covered`; only positive shortfall raises a PO.

## 4. Implemented Modules & API Surface Summary

### Backend NestJS Modules (`backend/src/`)
- **`OrdersModule` (`/api/v1/orders`):** Sales Order Master CRUD, size lines, yarn requirements setup, routing validation, activity history (`AuditLog`).
- **`ProductionFlowModule` (`/api/v1/production-flow`):** Live 8-stage roll-up across `Yarn`, `Beam`, `Woven`, `Grey Fold`, `Dyed`, `Sheared`, `CSP`, `Dispatched`; `N/A` routing computation; `Flow Check` stage overrun alerts; status roll-up.
- **`PreparatoryModule` (`/api/v1/preparatory`):** Warping & sizing beam log (`Yarn Used = Length × Ends ÷ (Count × 1693)`), running SO yarn balance, sizing queue transition, `READY` status gate before loom allocation.
- **`LoomPlanModule` (`/api/v1/loom-plan`):** Weekly loom × day allocation grid (`Mon–Sun`), beam-ready & yarn-shortage gates, daily actuals logging, `Efficiency % = Actual ÷ Plan@60% × 100`.
- **`StagesModule` (`/api/v1/stages`):** Unified WIP ledger for `GREY_FOLDING`, `DYEING`, `SHEARING`, `CSP` enforcing `WIP = Opening + In − Out − Rejects`, `In <= prior applicable Out`, Non-velour shearing block, and Fabric vs Yarn dyeing routes.
- **`DispatchModule` (`/api/v1/dispatch`):** Trim tracker (`PENDING` / `ORDERED` / `IN_HOUSE`), buyer clarity toggle, blocker classification, and dispatch record creation guarding against unready/duplicate/over-dispatched quantities.
- **`PlantRollupModule` (`/api/v1/plant-rollup`):**
  - `GET /delays` — On-time / At-risk / Late unfinished orders, average delay days, value at risk, stage & cause groupings.
  - `GET /net-to-procure` — Count-wise net procurement shortfall (`Outstanding Required − Available All Locations`).
  - `GET /dpr` & `GET /dpr/export` — Buyer-PO-wise Daily Production Report and `.xlsx` export.

### Frontend Routes (`frontend/src/app/`)
- **Main:** `/dashboard` (includes `Inventory Overview` + `Management — Delays` tab & Schedule Pulse strip), plus existing `/workflow`, `/inventory`, `/transactions`, `/production`, `/traceability`.
- **Plant:** `/production-flow`, `/preparatory`, `/loom-plan`, `/weaving`, `/folding`, `/dyeing`, `/shearing`, `/csp`, `/dispatch`.
- **Commercial:** `/orders`, `/orders/[id]`, `/trims`, `/procurement`, `/dpr`, plus existing `/purchase-orders`, `/products`, `/parties`, `/reports`.
- **Operations Docs & DB Latency:**
  - `DEPLOYMENT.md` and root `ecosystem.config.js` cover environment setup (`DATABASE_URL`, `DIRECT_URL`), PM2 orchestration, Nginx/Let's Encrypt HTTPS, `pg_dump` backup/restore, rollback, and `/api/v1/health` monitoring (no Docker).
  - `PrismaService` (`backend/src/prisma/prisma.service.ts`) configures `transactionOptions: { maxWait: 10000, timeout: 15000 }` so multi-step interactive `$transaction` operations reliably succeed over remote Supabase / pooled PostgreSQL links.
  - `PlantRollupService.getDprReport()` counts `CSP` packed output strictly from `subStep === 'PACK' || !r.subStep` so multi-step Cut/Stitch/Pack logs do not inflate packed piece totals.
