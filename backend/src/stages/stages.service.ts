import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import {
  CspSubStep,
  DyeingRouteType,
  OrderDyeingType,
  OrderFinishType,
  PlantOrderStatus,
  PlantStageType,
  TransactionType,
} from '@prisma/client';
import { CreateStageRowDto } from './dto/stage-row.dto';

@Injectable()
export class StagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
    private readonly productionFlowService: ProductionFlowService,
  ) {}

  public invalidateCaches() {
    this.cacheService.delPattern(/^stages/);
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^dispatch/);
    this.cacheService.delPattern(/^plant-rollup/);
    this.cacheService.delPattern(/^dashboard/);
  }

  public computeWip(
    openingPcs: number,
    inPcs: number,
    outPcs: number,
    rejectsPcs: number,
  ): number {
    return openingPcs + inPcs - outPcs - rejectsPcs;
  }

  async findByStage(filter: {
    stage: PlantStageType;
    route?: string;
    subStep?: string;
    search?: string;
  }) {
    const allStageRows = await this.cacheService.getOrSet(
      `stages:stage:${filter.stage}`,
      async () => {
        return this.prisma.stageRow.findMany({
          where: { stage: filter.stage },
          include: {
            salesOrder: {
              include: {
                customer: { select: { name: true, code: true } },
              },
            },
            recordedBy: { select: { firstName: true, lastName: true } },
          },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        });
      },
      300,
    );

    const routeTarget = filter.route && filter.route !== 'ALL' ? filter.route.toUpperCase() : '';
    const subStepTarget = filter.subStep && filter.subStep !== 'ALL' ? filter.subStep.toUpperCase() : '';
    const searchQ = filter.search?.trim().toLowerCase() || '';

    const rows = allStageRows.filter((r) => {
      if (routeTarget && r.route !== routeTarget) return false;
      if (subStepTarget && r.subStep !== subStepTarget) return false;
      if (searchQ) {
        const hay = `${r.soNumber} ${r.lotShade || ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const todayStr = new Date().toISOString().split('T')[0];

    // Order-wise aggregated WIP for summary KPIs
    const latestWipBySo = new Map<string, number>();
    for (const r of rows) {
      const key = `${r.salesOrderId}:${r.subStep || 'MAIN'}`;
      if (!latestWipBySo.has(key)) {
        latestWipBySo.set(key, r.wipPcs);
      }
    }

    const totalInWip = Array.from(latestWipBySo.values()).reduce(
      (a, b) => a + b,
      0,
    );
    const outToday = rows
      .filter((r) => new Date(r.date).toISOString().split('T')[0] === todayStr)
      .reduce((a, r) => a + r.outPcs, 0);
    const totalOut = rows.reduce((a, r) => a + r.outPcs, 0);
    const totalRejects = rows.reduce((a, r) => a + r.rejectsPcs, 0);
    const distinctLots = new Set(
      rows.map((r) => r.lotShade).filter((x) => !!x),
    ).size;

    const rejectRatePct =
      totalOut + totalRejects > 0
        ? Number(((totalRejects / (totalOut + totalRejects)) * 100).toFixed(2))
        : 0;

    return {
      rows,
      summary: {
        inWip: totalInWip,
        outToday,
        totalOut,
        totalRejects,
        rejectRatePct,
        lotsCount: distinctLots,
      },
    };
  }

  async create(dto: CreateStageRowDto, userId?: string) {
    if (!dto.salesOrderId && !dto.soNumber?.trim()) {
      throw new BadRequestException('Sales Order (SO) is required');
    }

    const order = await this.prisma.salesOrder.findFirst({
      where: dto.salesOrderId
        ? { id: dto.salesOrderId }
        : { soNumber: { equals: dto.soNumber!.trim(), mode: 'insensitive' } },
      include: {
        customer: { select: { id: true, name: true, code: true } },
        yarnRequirements: {
          select: { requiredKg: true, issuedKg: true, isActive: true, isArchived: true },
        },
        transactions: {
          where: { type: TransactionType.ISSUED },
          select: { type: true, kilos: true },
        },
        beams: { select: { beamType: true, piecesEquivalent: true } },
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
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
        trimItems: { select: { status: true, trimItem: true } },
        dispatches: { select: { dispatchedPcs: true } },
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Sales Order "${dto.soNumber || dto.salesOrderId}" not found`,
      );
    }
    if (order.status === PlantOrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot log stage entries on a cancelled order');
    }

    // 1. Routing Gate: Shearing is ONLY for VELOUR orders
    if (
      dto.stage === PlantStageType.SHEARING &&
      order.finish !== OrderFinishType.VELOUR
    ) {
      throw new BadRequestException(
        `Stage rejected: SO "${order.soNumber}" has finish "Non-velour", so Shearing is N/A.`,
      );
    }

    // 2. Resolve Dyeing route vs CSP sub-step
    const resolvedRoute: DyeingRouteType | null =
      dto.stage === PlantStageType.DYEING
        ? dto.route ||
          (order.dyeing === OrderDyeingType.YARN
            ? DyeingRouteType.YARN
            : DyeingRouteType.FABRIC)
        : null;

    const resolvedSubStep: CspSubStep | null =
      dto.stage === PlantStageType.CSP ? dto.subStep || CspSubStep.PACK : null;

    // 3. Validate stage input <= feeding stage output
    const flow = this.productionFlowService.computeOrderFlow(order);
    const existingStageRows = order.stageRows.filter(
      (r) =>
        r.stage === dto.stage &&
        (dto.stage !== PlantStageType.CSP || r.subStep === resolvedSubStep),
    );
    const cumulativeIn =
      existingStageRows.reduce((a, r) => a + r.inPcs, 0) + dto.inPcs;

    let priorMaxOut = order.orderPcs;
    let priorStageName = 'Order Pcs';

    if (dto.stage === PlantStageType.GREY_FOLDING) {
      priorMaxOut = flow.metrics.wovenPcs;
      priorStageName = 'Woven';
    } else if (dto.stage === PlantStageType.DYEING) {
      if (resolvedRoute === DyeingRouteType.FABRIC) {
        priorMaxOut = flow.metrics.greyFoldedPcs;
        priorStageName = 'Grey Folding';
      } else {
        priorMaxOut = order.orderPcs;
        priorStageName = 'Order Pcs (Yarn Dyeing)';
      }
    } else if (dto.stage === PlantStageType.SHEARING) {
      if (order.dyeing === OrderDyeingType.FABRIC) {
        priorMaxOut = flow.metrics.dyedPcs;
        priorStageName = 'Dyeing';
      } else {
        priorMaxOut = flow.metrics.greyFoldedPcs;
        priorStageName = 'Grey Folding';
      }
    } else if (dto.stage === PlantStageType.CSP) {
      if (resolvedSubStep === CspSubStep.STITCH) {
        priorMaxOut =
          flow.metrics.cspCutPcs > 0
            ? flow.metrics.cspCutPcs
            : order.finish === OrderFinishType.VELOUR
              ? flow.metrics.shearedPcs
              : order.dyeing === OrderDyeingType.FABRIC
                ? flow.metrics.dyedPcs
                : flow.metrics.greyFoldedPcs;
        priorStageName =
          flow.metrics.cspCutPcs > 0 ? 'CSP Cut' : 'Prior Finishing Stage';
      } else if (resolvedSubStep === CspSubStep.PACK) {
        if (flow.metrics.cspStitchPcs > 0) {
          priorMaxOut = flow.metrics.cspStitchPcs;
          priorStageName = 'CSP Stitch';
        } else {
          priorMaxOut =
            order.finish === OrderFinishType.VELOUR
              ? flow.metrics.shearedPcs
              : order.dyeing === OrderDyeingType.FABRIC
                ? flow.metrics.dyedPcs
                : flow.metrics.greyFoldedPcs;
          priorStageName =
            order.finish === OrderFinishType.VELOUR
              ? 'Shearing'
              : order.dyeing === OrderDyeingType.FABRIC
                ? 'Dyeing'
                : 'Grey Folding';
        }
      } else {
        priorMaxOut =
          order.finish === OrderFinishType.VELOUR
            ? flow.metrics.shearedPcs
            : order.dyeing === OrderDyeingType.FABRIC
              ? flow.metrics.dyedPcs
              : flow.metrics.greyFoldedPcs;
        priorStageName =
          order.finish === OrderFinishType.VELOUR
            ? 'Shearing'
            : order.dyeing === OrderDyeingType.FABRIC
              ? 'Dyeing'
              : 'Grey Folding';
      }
    }

    if (cumulativeIn > priorMaxOut) {
      throw new BadRequestException(
        `Stage Limit Violation: Total ${dto.stage} In (${cumulativeIn} pcs) exceeds ${priorStageName} output (${priorMaxOut} pcs) for SO "${order.soNumber}".`,
      );
    }

    // 4. Opening WIP + WIP = Opening + In - Out - Rejects
    const openingPcs =
      existingStageRows.length > 0 ? existingStageRows[0].wipPcs : 0;
    const rejectsPcs = dto.rejectsPcs ?? 0;
    const wipPcs = this.computeWip(
      openingPcs,
      dto.inPcs,
      dto.outPcs,
      rejectsPcs,
    );

    if (wipPcs < 0) {
      throw new BadRequestException(
        `Invalid WIP: Out (${dto.outPcs}) + Rejects (${rejectsPcs}) exceeds Opening (${openingPcs}) + In (${dto.inPcs}).`,
      );
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.stageRow.create({
        data: {
          salesOrderId: order.id,
          soNumber: order.soNumber,
          stage: dto.stage,
          date: dto.date ? new Date(dto.date) : new Date(),
          route: resolvedRoute,
          subStep: resolvedSubStep,
          lotShade: dto.lotShade?.trim() || null,
          openingPcs,
          inPcs: dto.inPcs,
          outPcs: dto.outPcs,
          rejectsPcs,
          wipPcs,
          remarks: dto.remarks?.trim() || null,
          recordedById: userId || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: `STAGE_${dto.stage}`,
          module: `PLANT_${dto.stage}`,
          entityType: 'StageRow',
          entityId: created.id,
          newValue: {
            soNumber: order.soNumber,
            stage: dto.stage,
            route: resolvedRoute,
            subStep: resolvedSubStep,
            openingPcs,
            inPcs: dto.inPcs,
            outPcs: dto.outPcs,
            rejectsPcs,
            wipPcs,
          },
        },
      });

      return created;
    });

    this.invalidateCaches();
    return row;
  }
}
