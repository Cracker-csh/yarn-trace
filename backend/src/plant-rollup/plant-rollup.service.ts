import { Injectable, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { OrdersService } from '../orders/orders.service';
import { PreparatoryService } from '../preparatory/preparatory.service';
import { LoomPlanService } from '../loom-plan/loom-plan.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { InventoryService } from '../inventory/inventory.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { PartiesService } from '../parties/parties.service';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { ReportsService } from '../reports/reports.service';
import { RolesService } from '../roles/roles.service';
import { UsersService } from '../users/users.service';
import { StagesService } from '../stages/stages.service';
import { ProductionService } from '../production/production.service';
import { ProductsService } from '../products/products.service';
import { TraceabilityService } from '../traceability/traceability.service';
import { AuditService } from '../audit/audit.service';
import { POStatus, PlantOrderStatus, PlantStageType } from '@prisma/client';
import * as XLSX from 'xlsx-js-style';

@Injectable()
export class PlantRollupService implements OnApplicationBootstrap {
  private warmupRunning = false;
  private rewarmTimer: NodeJS.Timeout | null = null;
  private pendingWarmPrefixes = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly productionFlowService: ProductionFlowService,
    @Optional() private readonly cacheService?: AppCacheService,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  private isWarmupDisabled(): boolean {
    return Boolean(process.env.JEST_WORKER_ID || process.env.NODE_ENV === 'test');
  }

  private resolve<T>(token: any): T | null {
    if (!this.moduleRef) return null;
    try {
      return this.moduleRef.get(token, { strict: false }) as T;
    } catch {
      return null;
    }
  }

  private async runWarmTasks(tasks: Array<() => Promise<unknown>>) {
    if (this.warmupRunning || this.isWarmupDisabled()) return;
    this.warmupRunning = true;
    try {
      for (const task of tasks) {
        try {
          await task();
        } catch {
          // Best-effort warmup; never fail application boot or requests
        }
        await new Promise((r) => setTimeout(r, 80));
      }
    } finally {
      this.warmupRunning = false;
    }
  }

  onApplicationBootstrap() {
    if (this.isWarmupDisabled()) return;

    // Re-warm affected core read caches asynchronously after mutations invalidate them
    this.cacheService?.onInvalidate((pattern) => {
      if (this.isWarmupDisabled()) return;
      const src = typeof pattern === 'string' ? pattern : pattern.source;
      if (src.includes('flow')) this.pendingWarmPrefixes.add('flow');
      if (src.includes('orders')) this.pendingWarmPrefixes.add('orders');
      if (src.includes('dashboard')) this.pendingWarmPrefixes.add('dashboard');
      if (src.includes('inventory')) this.pendingWarmPrefixes.add('inventory');
      if (src.includes('preparatory')) this.pendingWarmPrefixes.add('preparatory');
      if (src.includes('loom-plan')) this.pendingWarmPrefixes.add('loom-plan');
      if (src.includes('dispatch')) this.pendingWarmPrefixes.add('dispatch');
      if (src.includes('plant-rollup')) this.pendingWarmPrefixes.add('plant-rollup');

      if (this.pendingWarmPrefixes.size === 0) return;
      if (this.rewarmTimer) clearTimeout(this.rewarmTimer);
      this.rewarmTimer = setTimeout(() => {
        const targets = new Set(this.pendingWarmPrefixes);
        this.pendingWarmPrefixes.clear();
        const tasks: Array<() => Promise<unknown>> = [];

        if (targets.has('flow')) tasks.push(() => this.productionFlowService.getProductionFlow());
        if (targets.has('orders')) {
          const s = this.resolve<OrdersService>(OrdersService);
          if (s) tasks.push(() => s.findAll({}));
        }
        if (targets.has('preparatory')) {
          const s = this.resolve<PreparatoryService>(PreparatoryService);
          if (s) tasks.push(() => s.findAll({}));
        }
        if (targets.has('loom-plan')) {
          const s = this.resolve<LoomPlanService>(LoomPlanService);
          if (s) tasks.push(() => s.findAll({}));
        }
        if (targets.has('dispatch')) {
          const s = this.resolve<DispatchService>(DispatchService);
          if (s) tasks.push(() => s.getDispatchPlan({}), () => s.listTrims({}));
        }
        if (targets.has('inventory')) {
          const s = this.resolve<InventoryService>(InventoryService);
          if (s) tasks.push(() => s.getStockSummary(), () => s.getLots({}), () => s.getPoRequirements());
        }
        if (targets.has('dashboard')) {
          const s = this.resolve<DashboardService>(DashboardService);
          if (s) tasks.push(() => s.getOverview());
        }
        if (targets.has('plant-rollup')) {
          tasks.push(() => this.getNetToProcure(), () => this.getDprReport());
        }

        void this.runWarmTasks(tasks);
      }, 650);
    });

    // Sequential non-blocking warmup so every screen opens in ~5ms without pooler burst
    setTimeout(() => {
      const orders = this.resolve<OrdersService>(OrdersService);
      const preparatory = this.resolve<PreparatoryService>(PreparatoryService);
      const loomPlan = this.resolve<LoomPlanService>(LoomPlanService);
      const dispatch = this.resolve<DispatchService>(DispatchService);
      const inventory = this.resolve<InventoryService>(InventoryService);
      const dashboard = this.resolve<DashboardService>(DashboardService);
      const parties = this.resolve<PartiesService>(PartiesService);
      const po = this.resolve<PurchaseOrdersService>(PurchaseOrdersService);
      const reports = this.resolve<ReportsService>(ReportsService);
      const roles = this.resolve<RolesService>(RolesService);
      const users = this.resolve<UsersService>(UsersService);
      const stages = this.resolve<StagesService>(StagesService);
      const production = this.resolve<ProductionService>(ProductionService);
      const products = this.resolve<ProductsService>(ProductsService);
      const traceability = this.resolve<TraceabilityService>(TraceabilityService);
      const audit = this.resolve<AuditService>(AuditService);

      const tasks: Array<() => Promise<unknown>> = [
        () => this.productionFlowService.getProductionFlow(),
        () => this.getNetToProcure(),
        ...(dashboard ? [() => dashboard.getOverview()] : []),
        ...(orders ? [() => orders.findAll({})] : []),
        ...(parties ? [() => parties.findAll()] : []),
        ...(inventory
          ? [
              () => inventory.getStockSummary(),
              () => inventory.getLots({}),
              () => inventory.getTransactions({}),
              () => inventory.getPoRequirements(),
            ]
          : []),
        ...(preparatory ? [() => preparatory.findAll({})] : []),
        ...(loomPlan ? [() => loomPlan.findAll({})] : []),
        ...(dispatch ? [() => dispatch.getDispatchPlan({}), () => dispatch.listTrims({})] : []),
        () => this.getDprReport(),
        ...(stages
          ? [
              () => stages.findByStage({ stage: PlantStageType.GREY_FOLDING }),
              () => stages.findByStage({ stage: PlantStageType.DYEING }),
              () => stages.findByStage({ stage: PlantStageType.SHEARING }),
              () => stages.findByStage({ stage: PlantStageType.CSP }),
            ]
          : []),
        ...(po ? [() => po.findAll({})] : []),
        ...(reports ? [() => reports.getKpiSummary()] : []),
        ...(roles ? [() => roles.findAll()] : []),
        ...(users ? [() => users.findAll()] : []),
        ...(production ? [() => production.getProductionSummary(), () => production.getOrders({})] : []),
        ...(products ? [() => products.findAll({})] : []),
        ...(traceability ? [() => traceability.getActiveLots(8)] : []),
        ...(audit ? [() => audit.getLogs({ limit: 100 })] : []),
      ];

      void this.runWarmTasks(tasks);
    }, 1200);
  }

  // ===========================================================================
  // MODULE 8: MANAGEMENT DELAY DASHBOARD (SLIDE 11)
  // ===========================================================================
  async getManagementDelays(referenceDate: Date = new Date()) {
    const { rows } = await this.productionFlowService.getProductionFlow();

    const todayUtc = Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    );

    const unfinished = rows.filter(
      (r) =>
        r.rolledUpStatus !== PlantOrderStatus.DISPATCHED &&
        r.rolledUpStatus !== PlantOrderStatus.COMPLETED &&
        r.rolledUpStatus !== PlantOrderStatus.CANCELLED,
    );

    const evaluated = unfinished.map((r) => {
      const due = new Date(r.dispatchDate);
      const dueUtc = Date.UTC(
        due.getUTCFullYear(),
        due.getUTCMonth(),
        due.getUTCDate(),
      );
      // Days Late = Today - Dispatch Date
      const daysLate = Math.round((todayUtc - dueUtc) / 86_400_000);
      const delayStatus: 'LATE' | 'AT_RISK' | 'ON_TIME' =
        daysLate > 0 ? 'LATE' : daysLate >= -5 ? 'AT_RISK' : 'ON_TIME';

      const cause = r.delayCause || r.blocker || '—';
      return {
        salesOrderId: r.id,
        soNumber: r.soNumber,
        buyerPo: r.buyerPo,
        customerName: r.customerName,
        dispatchDate: r.dispatchDate,
        orderPcs: r.orderPcs,
        balancePcs: r.balancePcs,
        stuckAtStage: r.currentStage,
        daysLate,
        delayLabel: daysLate > 0 ? `+${daysLate}` : 'OK',
        delayStatus,
        cause,
        orderValue: r.orderValue,
      };
    });

    const lateOrders = evaluated.filter((e) => e.delayStatus === 'LATE');
    const atRiskOrders = evaluated.filter((e) => e.delayStatus === 'AT_RISK');
    const onTimeOrders = evaluated.filter((e) => e.delayStatus === 'ON_TIME');

    const avgDelayDays =
      lateOrders.length > 0
        ? Number(
            (
              lateOrders.reduce((a, e) => a + e.daysLate, 0) /
              lateOrders.length
            ).toFixed(1),
          )
        : 0;

    const valuedAtRisk = evaluated.filter(
      (e) =>
        (e.delayStatus === 'LATE' || e.delayStatus === 'AT_RISK') &&
        e.orderValue !== null,
    );
    const totalValueAtRisk =
      valuedAtRisk.length > 0
        ? Number(
            valuedAtRisk
              .reduce((a, e) => a + Number(e.orderValue || 0), 0)
              .toFixed(2),
          )
        : null;

    // Group delayed/at-risk by stage and cause
    const byStageMap = new Map<string, number>();
    const byCauseMap = new Map<string, number>();
    for (const item of [...lateOrders, ...atRiskOrders]) {
      byStageMap.set(
        item.stuckAtStage,
        (byStageMap.get(item.stuckAtStage) || 0) + 1,
      );
      byCauseMap.set(item.cause, (byCauseMap.get(item.cause) || 0) + 1);
    }

    return {
      summary: {
        totalActiveOrders: evaluated.length,
        onTimeCount: onTimeOrders.length,
        atRiskCount: atRiskOrders.length,
        lateCount: lateOrders.length,
        avgDelayDays,
        totalValueAtRisk,
      },
      byStage: Array.from(byStageMap.entries()).map(([stage, count]) => ({
        stage,
        count,
      })),
      byCause: Array.from(byCauseMap.entries()).map(([cause, count]) => ({
        cause,
        count,
      })),
      orders: evaluated.sort((a, b) => b.daysLate - a.daysLate),
    };
  }

  // ===========================================================================
  // MODULE 9: PROCUREMENT — NET TO PROCURE (SLIDE 12)
  // ===========================================================================
  async getNetToProcure(filter: { search?: string } = {}) {
    const computeBase = async () => {
      const [requirements, lots] = await Promise.all([
        this.prisma.pORequirement.findMany({
          where: {
            isActive: true,
            isArchived: false,
            OR: [
              { purchaseOrderId: null, salesOrder: { status: { not: PlantOrderStatus.CANCELLED } } },
              { purchaseOrder: { status: { not: POStatus.CANCELLED } } },
            ],
          },
          include: {
            salesOrder: { select: { soNumber: true } },
            purchaseOrder: { select: { poNumber: true } },
          },
        }),
        this.prisma.lot.findMany({
          where: {
            currentWeightKg: { gt: 0 },
            status: { notIn: ['RETIRED', 'EXHAUSTED'] },
          },
          select: {
            yarnCount: true,
            currentWeightKg: true,
          },
        }),
      ]);

      // Map available stock across ALL StockLocations grouped by normalized yarnCount
      const stockByCount = new Map<string, { label: string; availableKg: number }>();
      for (const lot of lots) {
        const rawCount = (lot.yarnCount || 'UNKNOWN').trim();
        const key = rawCount.toUpperCase();
        const entry = stockByCount.get(key) || { label: rawCount, availableKg: 0 };
        entry.availableKg += Number(lot.currentWeightKg || 0);
        stockByCount.set(key, entry);
      }

      // Group outstanding requirements by yarn count
      const reqByCount = new Map<
        string,
        {
          yarnCount: string;
          outstandingRequiredKg: number;
          pendingLines: number;
          soNumbers: Set<string>;
        }
      >();

      for (const req of requirements) {
        const rawCount = (req.yarnCount || 'UNKNOWN').trim();
        const key = rawCount.toUpperCase();
        const outstanding = Math.max(
          0,
          Number(req.requiredKg || 0) - Number(req.issuedKg || 0),
        );

        if (outstanding <= 0.0001) continue;

        const entry = reqByCount.get(key) || {
          yarnCount: stockByCount.get(key)?.label || rawCount,
          outstandingRequiredKg: 0,
          pendingLines: 0,
          soNumbers: new Set<string>(),
        };

        entry.outstandingRequiredKg += outstanding;
        entry.pendingLines += 1;
        if (req.soNumber || req.salesOrder?.soNumber) {
          entry.soNumbers.add(req.soNumber || req.salesOrder!.soNumber);
        } else if (req.poNumber || req.purchaseOrder?.poNumber) {
          entry.soNumbers.add(req.poNumber || req.purchaseOrder!.poNumber);
        }
        reqByCount.set(key, entry);
      }

      const allRows = Array.from(reqByCount.entries()).map(([key, req]) => {
        const availableKg = Number(
          (stockByCount.get(key)?.availableKg || 0).toFixed(4),
        );
        const requiredKg = Number(req.outstandingRequiredKg.toFixed(4));
        const rawNet = Number((requiredKg - availableKg).toFixed(4));
        const netToProcureKg = rawNet > 0 ? rawNet : 0;
        const isCovered = rawNet <= 0;

        return {
          yarnCount: req.yarnCount,
          requiredOutstandingKg: requiredKg,
          availableStockKg: availableKg,
          netToProcureKg,
          surplusKg: isCovered ? Number(Math.abs(rawNet).toFixed(4)) : 0,
          isCovered,
          pendingLines: req.pendingLines,
          references: Array.from(req.soNumbers),
        };
      });

      allRows.sort((a, b) => b.netToProcureKg - a.netToProcureKg);
      return allRows;
    };

    const baseRows = this.cacheService
      ? await this.cacheService.getOrSet('plant-rollup:net-to-procure', computeBase, 300)
      : await computeBase();

    let rows = baseRows;
    if (filter.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.yarnCount.toLowerCase().includes(q) ||
          r.references.some((ref) => ref.toLowerCase().includes(q)),
      );
    }

    const summary = {
      shortCounts: rows.filter((r) => !r.isCovered).length,
      totalToBuyKg: Number(
        rows.reduce((a, r) => a + r.netToProcureKg, 0).toFixed(2),
      ),
      coveredCounts: rows.filter((r) => r.isCovered).length,
      openPendingLines: rows.reduce((a, r) => a + r.pendingLines, 0),
    };

    return { rows, summary };
  }

  // ===========================================================================
  // MODULE 10: BUYER-PO-WISE DPR (DAILY PRODUCTION REPORT)
  // ===========================================================================
  async getDprReport(filter: {
    date?: string;
    customerId?: string;
    buyerPo?: string;
    search?: string;
  } = {}) {
    const fetchOrders = async () =>
      this.prisma.salesOrder.findMany({
        where: { status: { not: PlantOrderStatus.CANCELLED } },
        include: {
          customer: { select: { id: true, name: true, code: true } },
          yarnRequirements: {
            where: { isActive: true, isArchived: false },
            select: { requiredKg: true, issuedKg: true },
          },
          transactions: {
            where: { type: 'ISSUED' },
            select: { type: true, kilos: true, transactionDate: true },
          },
          beams: {
            select: {
              beamType: true,
              piecesEquivalent: true,
              lengthMade: true,
              yarnConsumedKg: true,
              createdAt: true,
            },
          },
          loomAllocations: true,
          stageRows: true,
          trimItems: true,
          dispatches: true,
        },
        orderBy: [{ buyerPo: 'asc' }, { dispatchDate: 'asc' }],
      });

    const allOrders = this.cacheService
      ? await this.cacheService.getOrSet('plant-rollup:dpr-orders', fetchOrders, 300)
      : await fetchOrders();

    const buyerPoQ = filter.buyerPo?.trim().toLowerCase() || '';
    const searchQ = filter.search?.trim().toLowerCase() || '';
    const orders = allOrders.filter((o) => {
      if (filter.customerId && filter.customerId !== 'ALL' && o.customerId !== filter.customerId) {
        return false;
      }
      if (buyerPoQ && !(o.buyerPo || '').toLowerCase().includes(buyerPoQ)) {
        return false;
      }
      if (searchQ) {
        const hay = `${o.soNumber} ${o.buyerPo || ''} ${o.design} ${o.customer?.name || ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const targetDate = filter.date || null;

    const rows = orders.map((order) => {
      const flow = this.productionFlowService.computeOrderFlow(order);

      const totalBeamMeters = Number(
        (order.beams || [])
          .reduce((a, b) => a + Number(b.lengthMade || 0), 0)
          .toFixed(2),
      );
      const totalBeamYarnKg = Number(
        (order.beams || [])
          .reduce((a, b) => a + Number(b.yarnConsumedKg || 0), 0)
          .toFixed(2),
      );

      const avgLoomEff =
        (order.loomAllocations || []).length > 0
          ? Number(
              (
                order.loomAllocations.reduce(
                  (a, la) => a + Number(la.efficiencyPct || 0),
                  0,
                ) / order.loomAllocations.length
              ).toFixed(1),
            )
          : 0;

      const stageSnapshot = (stage: PlantStageType, subStepOnly?: 'PACK') => {
        const list = (order.stageRows || []).filter((r) => {
          if (r.stage !== stage) return false;
          if (subStepOnly === 'PACK' && r.subStep && r.subStep !== 'PACK') {
            return false;
          }
          if (targetDate) {
            return new Date(r.date).toISOString().split('T')[0] === targetDate;
          }
          return true;
        });
        return {
          inPcs: list.reduce((a, r) => a + r.inPcs, 0),
          outPcs: list.reduce((a, r) => a + r.outPcs, 0),
          rejectsPcs: list.reduce((a, r) => a + r.rejectsPcs, 0),
        };
      };

      const foldToday = stageSnapshot(PlantStageType.GREY_FOLDING);
      const dyeToday = stageSnapshot(PlantStageType.DYEING);
      const shearToday = stageSnapshot(PlantStageType.SHEARING);
      const cspToday = stageSnapshot(PlantStageType.CSP, 'PACK');

      return {
        salesOrderId: order.id,
        buyerPo: order.buyerPo || '—',
        soNumber: order.soNumber,
        customerName: order.customer.name,
        design: order.design,
        weave: order.weave,
        dyeing: order.dyeing,
        finish: order.finish,
        dispatchDate: order.dispatchDate,
        orderPcs: order.orderPcs,
        yarnRequiredKg: flow.metrics.yarnRequiredKg,
        yarnIssuedKg: flow.metrics.yarnIssuedKg,
        beamedPcs: flow.metrics.beamedPcs,
        beamMeters: totalBeamMeters,
        beamYarnKg: totalBeamYarnKg,
        wovenPcs: flow.metrics.wovenPcs,
        loomEfficiencyPct: avgLoomEff,
        greyFoldOutPcs: foldToday.outPcs,
        dyedOutPcs: dyeToday.outPcs,
        shearedOutPcs:
          order.finish === 'VELOUR' ? shearToday.outPcs : null,
        cspPackedPcs: cspToday.outPcs,
        dispatchedPcs: flow.metrics.dispatchedPcs,
        balancePcs: flow.balancePcs,
        currentStage: flow.currentStage,
        blocker: flow.blocker || 'None',
      };
    });

    const summary = {
      ordersCount: rows.length,
      totalOrderPcs: rows.reduce((a, r) => a + r.orderPcs, 0),
      totalWovenPcs: rows.reduce((a, r) => a + r.wovenPcs, 0),
      totalDispatchedPcs: rows.reduce((a, r) => a + r.dispatchedPcs, 0),
      totalBalancePcs: rows.reduce((a, r) => a + r.balancePcs, 0),
    };

    return { rows, summary };
  }

  async exportDprExcel(filter: {
    date?: string;
    customerId?: string;
    buyerPo?: string;
    search?: string;
  }) {
    const { rows } = await this.getDprReport(filter);

    const sheetData = rows.map((r) => ({
      'Buyer PO': r.buyerPo,
      'SO No': r.soNumber,
      Customer: r.customerName,
      Design: r.design,
      Routing: `${r.weave} / ${r.dyeing} / ${r.finish}`,
      'Order Pcs': r.orderPcs,
      'Yarn Req (KG)': r.yarnRequiredKg,
      'Yarn Issued (KG)': r.yarnIssuedKg,
      'Beamed Pcs': r.beamedPcs,
      'Beam Meters': r.beamMeters,
      'Woven Pcs': r.wovenPcs,
      'Loom Eff %': r.loomEfficiencyPct,
      'Grey Fold Out': r.greyFoldOutPcs,
      'Dyed Out': r.dyedOutPcs,
      'Sheared Out': r.shearedOutPcs === null ? 'N/A' : r.shearedOutPcs,
      'CSP Out': r.cspPackedPcs,
      'Dispatched Pcs': r.dispatchedPcs,
      'Balance Pcs': r.balancePcs,
      'Current Stage': r.currentStage,
      Blocker: r.blocker,
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetData);
    XLSX.utils.book_append_sheet(wb, ws, 'Buyer_PO_DPR');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const stamp = filter.date || new Date().toISOString().split('T')[0];
    return {
      filename: `YarnTrace_Buyer_PO_DPR_${stamp}.xlsx`,
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }
}
