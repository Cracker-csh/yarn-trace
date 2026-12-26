import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { BeamStatus, TransactionType } from '@prisma/client';
import {
  CreateLoomAllocationDto,
  UpdateWeavingActualsDto,
} from './dto/loom-plan.dto';

@Injectable()
export class LoomPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
  ) {}

  public invalidateCaches() {
    this.cacheService.delPattern(/^loom-plan/);
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^preparatory/);
    this.cacheService.delPattern(/^plant-rollup/);
    this.cacheService.delPattern(/^dashboard/);
  }

  /**
   * Efficiency formula (Slide 8):
   * Efficiency % = Actual Production / Plan at 60% * 100
   */
  public computeEfficiencyPct(actualPcs: number, planAt60Pct: number): number {
    if (planAt60Pct <= 0) return 0;
    return Number(((actualPcs / planAt60Pct) * 100).toFixed(2));
  }

  async findAll(filter: {
    weekStart?: string;
    search?: string;
    loomNumber?: string;
  } = {}) {
    const allRows = await this.cacheService.getOrSet(
      'loom-plan:all-base',
      async () => {
        const [allocations, availableLots] = await Promise.all([
          this.prisma.loomAllocation.findMany({
            include: {
              salesOrder: {
                include: {
                  customer: { select: { name: true, code: true } },
                  beams: { select: { id: true, beamNumber: true, status: true, beamType: true } },
                  yarnRequirements: {
                    where: { isActive: true, isArchived: false },
                    select: { yarnCount: true, requiredKg: true, issuedKg: true },
                  },
                  transactions: {
                    where: { type: TransactionType.ISSUED },
                    select: { kilos: true },
                  },
                },
              },
              beam: { select: { id: true, beamNumber: true, status: true } },
            },
            orderBy: [{ weekStart: 'desc' }, { loomNumber: 'asc' }],
          }),
          this.prisma.lot.findMany({
            where: {
              currentWeightKg: { gt: 0 },
              status: { notIn: ['RETIRED', 'EXHAUSTED'] },
            },
            select: { yarnCount: true, currentWeightKg: true },
          }),
        ]);

        const stockByCount = new Map<string, number>();
        for (const lot of availableLots) {
          const key = (lot.yarnCount || '').trim().toUpperCase();
          stockByCount.set(key, (stockByCount.get(key) || 0) + Number(lot.currentWeightKg || 0));
        }

        return allocations.map((la) => {
          const totalPlanned =
            la.monPlanPcs +
            la.tuePlanPcs +
            la.wedPlanPcs +
            la.thuPlanPcs +
            la.friPlanPcs +
            la.satPlanPcs +
            la.sunPlanPcs;
          const totalActual =
            la.monActualPcs +
            la.tueActualPcs +
            la.wedActualPcs +
            la.thuActualPcs +
            la.friActualPcs +
            la.satActualPcs +
            la.sunActualPcs;

          const orderBeams = la.salesOrder.beams || [];
          const readyStatuses: BeamStatus[] = [
            BeamStatus.READY,
            BeamStatus.ALLOCATED,
            BeamStatus.CONSUMED,
          ];
          const hasReadyBeam = la.beam
            ? readyStatuses.includes(la.beam.status)
            : orderBeams.some((b) => readyStatuses.includes(b.status));

          const reqs = la.salesOrder.yarnRequirements || [];
          const reqKg = reqs.reduce((a, r) => a + Number(r.requiredKg || 0), 0);
          const issKg = Math.max(
            reqs.reduce((a, r) => a + Number(r.issuedKg || 0), 0),
            (la.salesOrder.transactions || []).reduce(
              (a, t) => a + Number(t.kilos || 0),
              0,
            ),
          );
          const hasCountShortage = reqs.some((r) => {
            const needed = Math.max(0, Number(r.requiredKg || 0) - Number(r.issuedKg || 0));
            if (needed <= 0.0001) return false;
            const countKey = (r.yarnCount || '').trim().toUpperCase();
            const availableForCount = stockByCount.get(countKey) || 0;
            return availableForCount + 0.0001 < needed;
          });
          const liveYarnStatus =
            (reqKg > 0 && issKg < reqKg * 0.5) || hasCountShortage ? 'SHORT' : 'OK';

          const plan60 = la.planAt60Pct > 0 ? la.planAt60Pct : Math.round(totalPlanned * 0.6);
          const eff = this.computeEfficiencyPct(totalActual, plan60);

          return {
            ...la,
            efficiencyPct: eff,
            totalPlanned,
            totalActual,
            planAt60Pct: plan60,
            beamReady: hasReadyBeam,
            yarnStatus: liveYarnStatus,
          };
        });
      },
      300,
    );

    const searchQ = filter.search?.trim().toLowerCase() || '';
    const loomTarget = filter.loomNumber?.trim().toLowerCase() || '';
    const weekTarget = filter.weekStart ? new Date(filter.weekStart).toISOString().split('T')[0] : '';

    const rows = allRows.filter((la) => {
      if (weekTarget && new Date(la.weekStart).toISOString().split('T')[0] !== weekTarget) return false;
      if (loomTarget && la.loomNumber.toLowerCase() !== loomTarget) return false;
      if (searchQ) {
        const hay = `${la.loomNumber} ${la.soNumber} ${la.designGsm || ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const summary = {
      activeLooms: rows.length,
      beamWaitCount: rows.filter((r) => !r.beamReady).length,
      yarnShortCount: rows.filter((r) => r.yarnStatus === 'SHORT').length,
      totalActualPcs: rows.reduce((a, r) => a + r.totalActual, 0),
      avgEfficiencyPct:
        rows.length > 0
          ? Number(
              (
                rows.reduce((a, r) => a + r.efficiencyPct, 0) / rows.length
              ).toFixed(1),
            )
          : 0,
    };

    return { allocations: rows, summary };
  }

  async create(dto: CreateLoomAllocationDto, userId?: string) {
    if (!dto.salesOrderId && !dto.soNumber?.trim()) {
      throw new BadRequestException('Sales Order (SO) is required');
    }

    const order = await this.prisma.salesOrder.findFirst({
      where: dto.salesOrderId
        ? { id: dto.salesOrderId }
        : { soNumber: { equals: dto.soNumber!.trim(), mode: 'insensitive' } },
      include: {
        beams: true,
        yarnRequirements: {
          where: { isActive: true, isArchived: false },
        },
        transactions: {
          where: { type: TransactionType.ISSUED },
        },
      },
    });
    if (!order) {
      throw new NotFoundException(
        `Sales Order "${dto.soNumber || dto.salesOrderId}" not found`,
      );
    }

    // Gate check: Required beams must be READY (or already ALLOCATED to this SO)
    let readyBeam = null as any;
    if (dto.beamId) {
      readyBeam = await this.prisma.beam.findUnique({ where: { id: dto.beamId } });
      if (!readyBeam) {
        throw new NotFoundException(`Beam "${dto.beamId}" not found`);
      }
      if (
        readyBeam.status !== BeamStatus.READY &&
        readyBeam.status !== BeamStatus.ALLOCATED
      ) {
        throw new BadRequestException(
          `Allocation blocked: Beam "${readyBeam.beamNumber}" is "${readyBeam.status}", not READY.`,
        );
      }
    } else {
      readyBeam = (order.beams || []).find(
        (b) => b.status === BeamStatus.READY || b.status === BeamStatus.ALLOCATED,
      );
      if (!readyBeam) {
        throw new BadRequestException(
          `Allocation blocked: No READY beam found for SO "${order.soNumber}". Please mark a beam READY in Preparatory first.`,
        );
      }
    }

    // Check yarn availability status
    const reqKg = (order.yarnRequirements || []).reduce(
      (a, r) => a + Number(r.requiredKg || 0),
      0,
    );
    const issuedKg = Math.max(
      (order.yarnRequirements || []).reduce((a, r) => a + Number(r.issuedKg || 0), 0),
      (order.transactions || []).reduce((a, t) => a + Number(t.kilos || 0), 0),
    );
    const yarnStatus = reqKg > 0 && issuedKg <= 0 ? 'SHORT' : 'OK';

    const weekStart = new Date(dto.weekStart);
    const loomNo = dto.loomNumber.trim().toUpperCase();

    const existing = await this.prisma.loomAllocation.findFirst({
      where: {
        loomNumber: loomNo,
        weekStart,
        salesOrderId: order.id,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Loom ${loomNo} already has an allocation for SO ${order.soNumber} in week ${dto.weekStart}`,
      );
    }

    const totalPlanned =
      (dto.monPlanPcs ?? 0) +
      (dto.tuePlanPcs ?? 0) +
      (dto.wedPlanPcs ?? 0) +
      (dto.thuPlanPcs ?? 0) +
      (dto.friPlanPcs ?? 0) +
      (dto.satPlanPcs ?? 0) +
      (dto.sunPlanPcs ?? 0);

    const planAt60Pct =
      dto.planAt60Pct !== undefined && dto.planAt60Pct > 0
        ? dto.planAt60Pct
        : Math.round(totalPlanned * 0.6);

    const created = await this.prisma.$transaction(async (tx) => {
      if (readyBeam.status === BeamStatus.READY) {
        await tx.beam.update({
          where: { id: readyBeam.id },
          data: { status: BeamStatus.ALLOCATED, loomNumber: loomNo },
        });
      }

      const alloc = await tx.loomAllocation.create({
        data: {
          loomNumber: loomNo,
          weekStart,
          salesOrderId: order.id,
          soNumber: order.soNumber,
          beamId: readyBeam.id,
          designGsm: dto.designGsm?.trim() || order.design,
          monPlanPcs: dto.monPlanPcs ?? 0,
          tuePlanPcs: dto.tuePlanPcs ?? 0,
          wedPlanPcs: dto.wedPlanPcs ?? 0,
          thuPlanPcs: dto.thuPlanPcs ?? 0,
          friPlanPcs: dto.friPlanPcs ?? 0,
          satPlanPcs: dto.satPlanPcs ?? 0,
          sunPlanPcs: dto.sunPlanPcs ?? 0,
          planAt60Pct,
          beamReady: true,
          yarnStatus,
          efficiencyPct: 0,
          remarks: dto.remarks?.trim() || null,
          createdById: userId || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CREATE_LOOM_ALLOCATION',
          module: 'PLANT_LOOM_PLAN',
          entityType: 'LoomAllocation',
          entityId: alloc.id,
          newValue: {
            loomNumber: loomNo,
            soNumber: order.soNumber,
            weekStart: dto.weekStart,
            totalPlanned,
            planAt60Pct,
            yarnStatus,
          },
        },
      });

      return alloc;
    });

    this.invalidateCaches();
    return created;
  }

  async updateActuals(
    id: string,
    dto: UpdateWeavingActualsDto,
    userId?: string,
  ) {
    const existing = await this.prisma.loomAllocation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Loom allocation "${id}" not found`);
    }

    const monActual = dto.monActualPcs ?? existing.monActualPcs;
    const tueActual = dto.tueActualPcs ?? existing.tueActualPcs;
    const wedActual = dto.wedActualPcs ?? existing.wedActualPcs;
    const thuActual = dto.thuActualPcs ?? existing.thuActualPcs;
    const friActual = dto.friActualPcs ?? existing.friActualPcs;
    const satActual = dto.satActualPcs ?? existing.satActualPcs;
    const sunActual = dto.sunActualPcs ?? existing.sunActualPcs;

    const totalActual =
      monActual +
      tueActual +
      wedActual +
      thuActual +
      friActual +
      satActual +
      sunActual;

    const totalPlanned =
      existing.monPlanPcs +
      existing.tuePlanPcs +
      existing.wedPlanPcs +
      existing.thuPlanPcs +
      existing.friPlanPcs +
      existing.satPlanPcs +
      existing.sunPlanPcs;

    const planAt60 =
      dto.planAt60Pct !== undefined
        ? dto.planAt60Pct
        : existing.planAt60Pct > 0
          ? existing.planAt60Pct
          : Math.round(totalPlanned * 0.6);

    const efficiencyPct = this.computeEfficiencyPct(totalActual, planAt60);

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.loomAllocation.update({
        where: { id },
        data: {
          monActualPcs: monActual,
          tueActualPcs: tueActual,
          wedActualPcs: wedActual,
          thuActualPcs: thuActual,
          friActualPcs: friActual,
          satActualPcs: satActual,
          sunActualPcs: sunActual,
          planAt60Pct: planAt60,
          efficiencyPct,
          remarks:
            dto.remarks !== undefined ? dto.remarks.trim() || null : undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'RECORD_WEAVING_ACTUALS',
          module: 'PLANT_WEAVING',
          entityType: 'LoomAllocation',
          entityId: id,
          newValue: {
            loomNumber: existing.loomNumber,
            soNumber: existing.soNumber,
            totalActual,
            planAt60,
            efficiencyPct,
          },
        },
      });

      return res;
    });

    this.invalidateCaches();
    return updated;
  }
}
