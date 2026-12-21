import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
  PlantStageType,
  TransactionType,
  TrimStatus,
} from '@prisma/client';

export interface SpineStageMetric {
  key:
    | 'yarn'
    | 'beam'
    | 'woven'
    | 'greyFold'
    | 'dyed'
    | 'sheared'
    | 'csp'
    | 'dispatched';
  label: string;
  applicable: boolean;
  unit: 'KG' | 'PCS';
  completed: number;
  target: number;
  pct: number;
  status: 'DONE' | 'IN_PROGRESS' | 'PENDING' | 'N/A';
  displayValue: string;
}

export interface ComputedOrderFlow {
  id: string;
  soNumber: string;
  buyerPo: string | null;
  customerId: string;
  customerName: string;
  customerCode: string;
  design: string;
  orderType: string;
  weave: OrderWeaveType;
  dyeing: OrderDyeingType;
  finish: OrderFinishType;
  jobWork: boolean;
  orderPcs: number;
  dispatchDate: Date;
  orderValue: number | null;
  buyerClarityOk: boolean;
  delayCause: string | null;
  rolledUpStatus: PlantOrderStatus;
  balancePcs: number;
  currentStage: string;
  flowCheck: {
    hasWarning: boolean;
    warnings: string[];
  };
  blocker: string | null;
  stages: {
    yarn: SpineStageMetric;
    beam: SpineStageMetric;
    woven: SpineStageMetric;
    greyFold: SpineStageMetric;
    dyed: SpineStageMetric;
    sheared: SpineStageMetric;
    csp: SpineStageMetric;
    dispatched: SpineStageMetric;
  };
  metrics: {
    yarnRequiredKg: number;
    yarnIssuedKg: number;
    beamedPcs: number;
    pileBeamedPcs: number;
    groundBeamedPcs: number;
    wovenPcs: number;
    greyFoldedPcs: number;
    dyedPcs: number;
    shearedPcs: number;
    cspCutPcs: number;
    cspStitchPcs: number;
    cspPackedPcs: number;
    dispatchedPcs: number;
    totalRejectsPcs: number;
  };
}

export interface ProductionFlowFilter {
  search?: string;
  customerId?: string;
  stage?: string;
  warningsOnly?: boolean;
}

@Injectable()
export class ProductionFlowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
  ) {}

  public invalidateFlowCaches() {
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^dashboard/);
  }

  /**
   * Pure computation of the 8-stage pieces spine, N/A routing rules,
   * balance, current stage, flow warnings, and rolled-up order status.
   */
  public computeOrderFlow(order: {
    id: string;
    soNumber: string;
    buyerPo?: string | null;
    customerId: string;
    customer: { id: string; name: string; code: string };
    design: string;
    orderType: string;
    weave: OrderWeaveType;
    dyeing: OrderDyeingType;
    finish: OrderFinishType;
    jobWork: boolean;
    orderPcs: number;
    dispatchDate: Date;
    orderValue?: any;
    status: PlantOrderStatus;
    buyerClarityOk: boolean;
    delayCause?: string | null;
    yarnRequirements?: Array<{
      requiredKg: any;
      issuedKg: any;
      isActive?: boolean;
      isArchived?: boolean;
    }>;
    transactions?: Array<{
      type: TransactionType;
      kilos: any;
    }>;
    beams?: Array<{
      beamType: string;
      piecesEquivalent: number;
    }>;
    loomAllocations?: Array<{
      monActualPcs: number;
      tueActualPcs: number;
      wedActualPcs: number;
      thuActualPcs: number;
      friActualPcs: number;
      satActualPcs: number;
      sunActualPcs: number;
    }>;
    stageRows?: Array<{
      stage: PlantStageType;
      subStep?: string | null;
      inPcs: number;
      outPcs: number;
      rejectsPcs: number;
      wipPcs: number;
    }>;
    trimItems?: Array<{
      status: TrimStatus;
      trimItem: string;
    }>;
    dispatches?: Array<{
      dispatchedPcs: number;
    }>;
  }): ComputedOrderFlow {
    const orderPcs = Number(order.orderPcs || 0);

    // 1. Yarn Stage (KG)
    const activeReqs = (order.yarnRequirements || []).filter(
      (r) => r.isActive !== false && r.isArchived !== true,
    );
    const yarnRequiredKg = activeReqs.reduce(
      (acc, r) => acc + Number(r.requiredKg || 0),
      0,
    );
    const reqIssuedKg = activeReqs.reduce(
      (acc, r) => acc + Number(r.issuedKg || 0),
      0,
    );
    const txIssuedKg = (order.transactions || [])
      .filter((t) => t.type === TransactionType.ISSUED)
      .reduce((acc, t) => acc + Number(t.kilos || 0), 0);
    const yarnIssuedKg = Math.max(reqIssuedKg, txIssuedKg);

    // 2. Beam Stage (Pieces)
    const beams = order.beams || [];
    const pileBeamedPcs = beams
      .filter((b) => b.beamType === 'PILE')
      .reduce((acc, b) => acc + Number(b.piecesEquivalent || 0), 0);
    const groundBeamedPcs = beams
      .filter((b) => b.beamType === 'GROUND')
      .reduce((acc, b) => acc + Number(b.piecesEquivalent || 0), 0);
    const beamedPcs =
      pileBeamedPcs > 0 && groundBeamedPcs > 0
        ? Math.min(pileBeamedPcs, groundBeamedPcs)
        : Math.max(pileBeamedPcs, groundBeamedPcs);

    // 3. Woven Stage (Pieces from Loom Allocations)
    const wovenPcs = (order.loomAllocations || []).reduce(
      (acc, la) =>
        acc +
        Number(la.monActualPcs || 0) +
        Number(la.tueActualPcs || 0) +
        Number(la.wedActualPcs || 0) +
        Number(la.thuActualPcs || 0) +
        Number(la.friActualPcs || 0) +
        Number(la.satActualPcs || 0) +
        Number(la.sunActualPcs || 0),
      0,
    );

    // 4-7. Stage WIP Modules (Grey Fold, Dyed, Sheared, CSP)
    const stageRows = order.stageRows || [];
    const sumStage = (stage: PlantStageType) => {
      const rows = stageRows.filter((r) => r.stage === stage);
      return {
        inPcs: rows.reduce((a, r) => a + Number(r.inPcs || 0), 0),
        outPcs: rows.reduce((a, r) => a + Number(r.outPcs || 0), 0),
        rejectsPcs: rows.reduce((a, r) => a + Number(r.rejectsPcs || 0), 0),
        hasRows: rows.length > 0,
      };
    };

    const greyFoldAgg = sumStage(PlantStageType.GREY_FOLDING);
    const dyedAgg = sumStage(PlantStageType.DYEING);
    const shearedAgg = sumStage(PlantStageType.SHEARING);

    const cspRows = stageRows.filter((r) => r.stage === PlantStageType.CSP);
    const cspCutPcs = cspRows
      .filter((r) => r.subStep === 'CUT')
      .reduce((a, r) => a + Number(r.outPcs || 0), 0);
    const cspStitchPcs = cspRows
      .filter((r) => r.subStep === 'STITCH')
      .reduce((a, r) => a + Number(r.outPcs || 0), 0);
    const cspPackExplicit = cspRows
      .filter((r) => r.subStep === 'PACK' || !r.subStep)
      .reduce((a, r) => a + Number(r.outPcs || 0), 0);
    const cspInTotal = cspRows.reduce((a, r) => a + Number(r.inPcs || 0), 0);
    const cspRejectsTotal = cspRows.reduce(
      (a, r) => a + Number(r.rejectsPcs || 0),
      0,
    );

    const greyFoldedPcs = greyFoldAgg.outPcs;
    const dyedPcs = dyedAgg.outPcs;
    const isVelour = order.finish === OrderFinishType.VELOUR;
    const shearedPcs = isVelour ? shearedAgg.outPcs : 0;
    const cspPackedPcs = cspPackExplicit;
    const totalRejectsPcs =
      greyFoldAgg.rejectsPcs +
      dyedAgg.rejectsPcs +
      (isVelour ? shearedAgg.rejectsPcs : 0) +
      cspRejectsTotal;

    // 8. Dispatched Stage (Pieces)
    const dispatchedPcs = (order.dispatches || []).reduce(
      (acc, d) => acc + Number(d.dispatchedPcs || 0),
      0,
    );

    const balancePcs = Math.max(0, orderPcs - dispatchedPcs);

    // Stage Metric Builder
    const makeMetric = (
      key: SpineStageMetric['key'],
      label: string,
      applicable: boolean,
      unit: 'KG' | 'PCS',
      completed: number,
      target: number,
      hasActivity = completed > 0,
    ): SpineStageMetric => {
      if (!applicable) {
        return {
          key,
          label,
          applicable: false,
          unit,
          completed: 0,
          target: 0,
          pct: 0,
          status: 'N/A',
          displayValue: 'N/A',
        };
      }
      const pct =
        target > 0
          ? Math.min(999, Math.round((completed / target) * 100))
          : completed > 0
            ? 100
            : 0;
      let status: SpineStageMetric['status'] = 'PENDING';
      if (target > 0 && completed >= target) {
        status = 'DONE';
      } else if (hasActivity || completed > 0) {
        status = 'IN_PROGRESS';
      }
      const displayValue =
        status === 'DONE'
          ? '✓'
          : completed > 0
            ? `${Math.min(100, pct)}%`
            : '—';

      return {
        key,
        label,
        applicable: true,
        unit,
        completed: Number(completed.toFixed(4)),
        target: Number(target.toFixed(4)),
        pct,
        status,
        displayValue,
      };
    };

    const stages = {
      yarn: makeMetric('yarn', 'Yarn', true, 'KG', yarnIssuedKg, yarnRequiredKg),
      beam: makeMetric('beam', 'Beam', true, 'PCS', beamedPcs, orderPcs, beams.length > 0),
      woven: makeMetric('woven', 'Woven', true, 'PCS', wovenPcs, orderPcs),
      greyFold: makeMetric('greyFold', 'Grey Fold', true, 'PCS', greyFoldedPcs, orderPcs, greyFoldAgg.hasRows),
      dyed: makeMetric('dyed', 'Dyed', true, 'PCS', dyedPcs, orderPcs, dyedAgg.hasRows),
      sheared: makeMetric('sheared', 'Sheared', isVelour, 'PCS', shearedPcs, orderPcs, shearedAgg.hasRows),
      csp: makeMetric('csp', 'CSP', true, 'PCS', cspPackedPcs, orderPcs, cspRows.length > 0),
      dispatched: makeMetric('dispatched', 'Dispatched', true, 'PCS', dispatchedPcs, orderPcs),
    };

    // Flow Check Validations: Each stage <= feeding applicable stage
    const warnings: string[] = [];
    if (orderPcs > 0 && beamedPcs > orderPcs) {
      warnings.push(`Beamed (${beamedPcs}) exceeds Order (${orderPcs})`);
    }
    if (wovenPcs > beamedPcs) {
      warnings.push(`Woven (${wovenPcs}) exceeds Beamed (${beamedPcs})`);
    }
    if (greyFoldedPcs > wovenPcs) {
      warnings.push(`Grey Fold (${greyFoldedPcs}) exceeds Woven (${wovenPcs})`);
    }

    let postDyeOrFoldFeed = greyFoldedPcs;
    if (order.dyeing === OrderDyeingType.FABRIC) {
      if (dyedPcs > greyFoldedPcs) {
        warnings.push(`Dyed (${dyedPcs}) exceeds Grey Fold (${greyFoldedPcs})`);
      }
      postDyeOrFoldFeed = dyedPcs;
    } else {
      // YARN dyeing occurs upstream of beaming/weaving
      if (orderPcs > 0 && dyedPcs > orderPcs) {
        warnings.push(`Yarn Dyed (${dyedPcs}) exceeds Order (${orderPcs})`);
      }
      postDyeOrFoldFeed = greyFoldedPcs;
    }

    let cspFeed = postDyeOrFoldFeed;
    if (isVelour) {
      if (shearedPcs > postDyeOrFoldFeed) {
        warnings.push(
          `Sheared (${shearedPcs}) exceeds prior stage (${postDyeOrFoldFeed})`,
        );
      }
      cspFeed = shearedPcs;
    }

    if (cspPackedPcs > cspFeed) {
      warnings.push(`CSP Packed (${cspPackedPcs}) exceeds prior stage (${cspFeed})`);
    }
    if (dispatchedPcs > cspPackedPcs) {
      warnings.push(
        `Dispatched (${dispatchedPcs}) exceeds CSP Packed (${cspPackedPcs})`,
      );
    }

    // Current Stage resolution (last applicable stage with active/non-zero work)
    let currentStage = 'Order Live';
    if (dispatchedPcs >= orderPcs && orderPcs > 0) {
      currentStage = 'Dispatched';
    } else if (dispatchedPcs > 0) {
      currentStage = 'Dispatch';
    } else if (cspPackedPcs > 0 || cspInTotal > 0 || cspRows.length > 0) {
      currentStage = 'CSP';
    } else if (isVelour && (shearedPcs > 0 || shearedAgg.hasRows)) {
      currentStage = 'Shearing';
    } else if (
      order.dyeing === OrderDyeingType.FABRIC &&
      (dyedPcs > 0 || dyedAgg.hasRows)
    ) {
      currentStage = 'Dyeing';
    } else if (greyFoldedPcs > 0 || greyFoldAgg.hasRows) {
      currentStage = 'Grey Folding';
    } else if (wovenPcs > 0 || (order.loomAllocations || []).length > 0) {
      currentStage = 'Weaving';
    } else if (
      order.dyeing === OrderDyeingType.YARN &&
      (dyedPcs > 0 || dyedAgg.hasRows)
    ) {
      currentStage = 'Dyeing';
    } else if (beamedPcs > 0 || beams.length > 0) {
      currentStage = 'Beaming';
    } else if (yarnIssuedKg > 0) {
      currentStage = 'Yarn';
    }

    // Blocker & Dispatch Readiness check
    const trims = order.trimItems || [];
    const pendingTrims = trims.filter((t) => t.status === TrimStatus.PENDING);
    const orderedTrims = trims.filter((t) => t.status === TrimStatus.ORDERED);
    let blocker: string | null = null;

    if (!order.buyerClarityOk) {
      blocker = 'Buyer Clarification Pending';
    } else if (pendingTrims.length > 0) {
      blocker = 'Trims Pending';
    } else if (orderedTrims.length > 0) {
      blocker = 'Trims Ordered';
    } else if (cspPackedPcs < orderPcs) {
      blocker = 'Packing Pending';
    }

    // Rolled-up Status
    let rolledUpStatus: PlantOrderStatus = order.status;
    if (order.status !== PlantOrderStatus.CANCELLED) {
      const hasAnyActivity =
        yarnIssuedKg > 0 ||
        beams.length > 0 ||
        (order.loomAllocations || []).length > 0 ||
        stageRows.length > 0 ||
        (order.dispatches || []).length > 0;

      const allTrimsInHouse = trims.every(
        (t) => t.status === TrimStatus.IN_HOUSE,
      );

      if (orderPcs > 0 && dispatchedPcs >= orderPcs) {
        rolledUpStatus = PlantOrderStatus.DISPATCHED;
      } else if (
        orderPcs > 0 &&
        cspPackedPcs >= orderPcs &&
        allTrimsInHouse &&
        order.buyerClarityOk
      ) {
        rolledUpStatus = PlantOrderStatus.READY;
      } else if (!order.buyerClarityOk || pendingTrims.length > 0) {
        rolledUpStatus = PlantOrderStatus.BLOCKED;
      } else if (hasAnyActivity) {
        rolledUpStatus = PlantOrderStatus.RUNNING;
      } else {
        rolledUpStatus = PlantOrderStatus.LIVE;
      }
    }

    return {
      id: order.id,
      soNumber: order.soNumber,
      buyerPo: order.buyerPo ?? null,
      customerId: order.customerId,
      customerName: order.customer.name,
      customerCode: order.customer.code,
      design: order.design,
      orderType: order.orderType,
      weave: order.weave,
      dyeing: order.dyeing,
      finish: order.finish,
      jobWork: order.jobWork,
      orderPcs,
      dispatchDate: order.dispatchDate,
      orderValue: order.orderValue ? Number(order.orderValue) : null,
      buyerClarityOk: order.buyerClarityOk,
      delayCause: order.delayCause ?? null,
      rolledUpStatus,
      balancePcs,
      currentStage,
      flowCheck: {
        hasWarning: warnings.length > 0,
        warnings,
      },
      blocker,
      stages,
      metrics: {
        yarnRequiredKg: Number(yarnRequiredKg.toFixed(4)),
        yarnIssuedKg: Number(yarnIssuedKg.toFixed(4)),
        beamedPcs,
        pileBeamedPcs,
        groundBeamedPcs,
        wovenPcs,
        greyFoldedPcs,
        dyedPcs,
        shearedPcs,
        cspCutPcs,
        cspStitchPcs,
        cspPackedPcs,
        dispatchedPcs,
        totalRejectsPcs,
      },
    };
  }

  async getProductionFlow(filter: ProductionFlowFilter = {}) {
    const cacheKey = `flow:list:${JSON.stringify(filter)}`;
    return this.cacheService.getOrSet(
      cacheKey,
      async () => {
        const where: any = {
          status: { not: PlantOrderStatus.CANCELLED },
        };

        if (filter.customerId) {
          where.customerId = filter.customerId;
        }
        if (filter.search?.trim()) {
          const q = filter.search.trim();
          where.OR = [
            { soNumber: { contains: q, mode: 'insensitive' } },
            { buyerPo: { contains: q, mode: 'insensitive' } },
            { design: { contains: q, mode: 'insensitive' } },
            { customer: { name: { contains: q, mode: 'insensitive' } } },
          ];
        }

        const orders = await this.prisma.salesOrder.findMany({
          where,
          include: {
            customer: { select: { id: true, name: true, code: true } },
            yarnRequirements: {
              select: {
                requiredKg: true,
                issuedKg: true,
                isActive: true,
                isArchived: true,
              },
            },
            transactions: {
              where: { type: TransactionType.ISSUED },
              select: { type: true, kilos: true },
            },
            beams: {
              select: { beamType: true, piecesEquivalent: true },
            },
            loomAllocations: {
              select: {
                monActualPcs: true,
                tueActualPcs: true,
                wedActualPcs: true,
                thuActualPcs: true,
                friActualPcs: true,
                satActualPcs: true,
                sunActualPcs: true,
              },
            },
            stageRows: {
              select: {
                stage: true,
                subStep: true,
                inPcs: true,
                outPcs: true,
                rejectsPcs: true,
                wipPcs: true,
              },
            },
            trimItems: {
              select: { status: true, trimItem: true },
            },
            dispatches: {
              select: { dispatchedPcs: true },
            },
          },
          orderBy: [{ dispatchDate: 'asc' }, { createdAt: 'desc' }],
        });

        let computed = orders.map((o) => this.computeOrderFlow(o));

        if (filter.stage && filter.stage !== 'ALL') {
          const st = filter.stage.toLowerCase();
          computed = computed.filter((c) =>
            c.currentStage.toLowerCase().includes(st),
          );
        }
        if (filter.warningsOnly) {
          computed = computed.filter((c) => c.flowCheck.hasWarning);
        }

        const summary = {
          totalOrders: computed.length,
          flowWarningsCount: computed.filter((c) => c.flowCheck.hasWarning)
            .length,
          runningCount: computed.filter(
            (c) => c.rolledUpStatus === PlantOrderStatus.RUNNING,
          ).length,
          readyCount: computed.filter(
            (c) => c.rolledUpStatus === PlantOrderStatus.READY,
          ).length,
          blockedCount: computed.filter(
            (c) => c.rolledUpStatus === PlantOrderStatus.BLOCKED,
          ).length,
          dispatchedCount: computed.filter(
            (c) => c.rolledUpStatus === PlantOrderStatus.DISPATCHED,
          ).length,
        };

        return { rows: computed, summary };
      },
      20,
    );
  }

  async getOrderFlow(idOrSoNumber: string): Promise<ComputedOrderFlow> {
    const order = await this.prisma.salesOrder.findFirst({
      where: {
        OR: [
          { id: idOrSoNumber },
          { soNumber: { equals: idOrSoNumber.trim(), mode: 'insensitive' } },
        ],
      },
      include: {
        customer: { select: { id: true, name: true, code: true } },
        yarnRequirements: {
          select: {
            requiredKg: true,
            issuedKg: true,
            isActive: true,
            isArchived: true,
          },
        },
        transactions: {
          where: { type: TransactionType.ISSUED },
          select: { type: true, kilos: true },
        },
        beams: {
          select: { beamType: true, piecesEquivalent: true },
        },
        loomAllocations: {
          select: {
            monActualPcs: true,
            tueActualPcs: true,
            wedActualPcs: true,
            thuActualPcs: true,
            friActualPcs: true,
            satActualPcs: true,
            sunActualPcs: true,
          },
        },
        stageRows: {
          select: {
            stage: true,
            subStep: true,
            inPcs: true,
            outPcs: true,
            rejectsPcs: true,
            wipPcs: true,
          },
        },
        trimItems: {
          select: { status: true, trimItem: true },
        },
        dispatches: {
          select: { dispatchedPcs: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Sales Order "${idOrSoNumber}" not found`);
    }

    return this.computeOrderFlow(order);
  }
}
