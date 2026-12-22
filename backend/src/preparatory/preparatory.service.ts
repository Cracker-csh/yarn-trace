import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { BeamStatus, BeamType, TransactionType } from '@prisma/client';
import { CreateBeamDto, UpdateBeamStatusDto } from './dto/beam.dto';

@Injectable()
export class PreparatoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
  ) {}

  public invalidateCaches() {
    this.cacheService.delPattern(/^preparatory/);
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^loom-plan/);
  }

  /**
   * Convert textile count labels (e.g. "2/20" -> 10, "1/10 KW" -> 10, "16s" -> 16)
   * into effective single Ne count for Length * Ends / (Count * 1693).
   */
  public resolveNumericYarnCount(
    yarnCount: string,
    explicitCountNum?: number,
  ): number {
    if (explicitCountNum !== undefined && explicitCountNum > 0) {
      return Number(explicitCountNum);
    }

    const label = (yarnCount || '').trim();
    const plyMatch = label.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (plyMatch) {
      const ply = Number(plyMatch[1]);
      const singleCount = Number(plyMatch[2]);
      if (ply > 0 && singleCount > 0) {
        return Number((singleCount / ply).toFixed(4));
      }
    }

    const singleMatch = label.match(/(\d+(?:\.\d+)?)/);
    if (singleMatch) {
      const val = Number(singleMatch[1]);
      if (val > 0) return val;
    }

    throw new BadRequestException(
      `Unable to resolve numeric yarn count from "${yarnCount}". Please provide yarnCountNum.`,
    );
  }

  /**
   * Presentation formula (Slide 7):
   * Yarn Used (KG) = Length * Ends / (Count * 1693)
   */
  public calculateYarnConsumedKg(
    lengthMade: number,
    totalEnds: number,
    yarnCountNum: number,
  ): number {
    if (yarnCountNum <= 0) {
      throw new BadRequestException('Numeric yarn count must be greater than 0');
    }
    return Number(((lengthMade * totalEnds) / (yarnCountNum * 1693)).toFixed(4));
  }

  public calculatePiecesEquivalent(
    lengthMade: number,
    tapePerPc?: number | null,
    explicitPieces?: number,
  ): number {
    if (explicitPieces !== undefined && explicitPieces > 0) {
      return explicitPieces;
    }
    if (tapePerPc && tapePerPc > 0) {
      return Math.floor(lengthMade / tapePerPc);
    }
    return 0;
  }

  async findAll(filter: {
    search?: string;
    status?: string;
    beamType?: string;
    salesOrderId?: string;
  } = {}) {
    const where: any = {};
    if (filter.salesOrderId) where.salesOrderId = filter.salesOrderId;
    if (filter.status && filter.status !== 'ALL') where.status = filter.status;
    if (filter.beamType && filter.beamType !== 'ALL') where.beamType = filter.beamType;
    if (filter.search?.trim()) {
      const q = filter.search.trim();
      where.OR = [
        { beamNumber: { contains: q, mode: 'insensitive' } },
        { soNumber: { contains: q, mode: 'insensitive' } },
        { yarnCount: { contains: q, mode: 'insensitive' } },
        { loomNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const beams = await this.prisma.beam.findMany({
      where,
      include: {
        salesOrder: {
          include: {
            customer: { select: { id: true, name: true, code: true } },
            yarnRequirements: {
              where: { isArchived: false, isActive: true },
              select: { purpose: true, yarnCount: true, requiredKg: true, issuedKg: true },
            },
            transactions: {
              where: { type: TransactionType.ISSUED },
              select: { purpose: true, kilos: true },
            },
          },
        },
        recordedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Compute per-SO running yarn balance across ALL beams of each matched SO (independent of status/type filter)
    const matchedSoIds = Array.from(new Set(beams.map((b) => b.salesOrderId)));
    const allSoBeams =
      matchedSoIds.length > 0
        ? await this.prisma.beam.findMany({
            where: { salesOrderId: { in: matchedSoIds } },
            select: {
              id: true,
              salesOrderId: true,
              beamType: true,
              yarnConsumedKg: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'asc' },
          })
        : [];

    const soPoolsById = new Map<string, (typeof beams)[number]['salesOrder']>();
    for (const b of beams) {
      if (!soPoolsById.has(b.salesOrderId)) {
        soPoolsById.set(b.salesOrderId, b.salesOrder);
      }
    }

    const runningConsumedBySoType: Record<string, number> = {};
    const beamBalanceMap: Record<string, number> = {};

    for (const b of allSoBeams) {
      const so = soPoolsById.get(b.salesOrderId);
      if (!so) continue;
      const key = `${b.salesOrderId}:${b.beamType}`;
      const issuedForPurpose = (so.transactions || [])
        .filter((t) => (t.purpose || '').toUpperCase() === b.beamType)
        .reduce((a, t) => a + Number(t.kilos || 0), 0);
      const reqForPurpose = (so.yarnRequirements || [])
        .filter((r) => (r.purpose || '').toUpperCase() === b.beamType)
        .reduce((a, r) => a + Math.max(Number(r.issuedKg || 0), Number(r.requiredKg || 0)), 0);

      const startingPool = issuedForPurpose > 0 ? issuedForPurpose : reqForPurpose;
      runningConsumedBySoType[key] =
        (runningConsumedBySoType[key] || 0) + Number(b.yarnConsumedKg);
      beamBalanceMap[b.id] = Number(
        (startingPool - runningConsumedBySoType[key]).toFixed(4),
      );
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const enriched = beams.map((b) => ({
      ...b,
      tapePerPc: b.tapePerPc ? Number(b.tapePerPc) : null,
      yarnCountNum: Number(b.yarnCountNum),
      lengthMade: Number(b.lengthMade),
      yarnConsumedKg: Number(b.yarnConsumedKg),
      remainingSoYarnBalanceKg: beamBalanceMap[b.id] ?? 0,
    }));

    const summary = {
      beamsToday: enriched.filter(
        (b) => new Date(b.createdAt).toISOString().split('T')[0] === todayStr,
      ).length,
      totalBeams: enriched.length,
      sizingQueue: enriched.filter((b) => b.status === BeamStatus.SIZING_QUEUE)
        .length,
      readyForLoom: enriched.filter((b) => b.status === BeamStatus.READY).length,
      totalYarnConsumedKg: Number(
        enriched.reduce((a, b) => a + b.yarnConsumedKg, 0).toFixed(2),
      ),
    };

    return { beams: enriched, summary };
  }

  async create(dto: CreateBeamDto, userId?: string) {
    if (!dto.salesOrderId && !dto.soNumber?.trim()) {
      throw new BadRequestException('Sales Order (SO) is required');
    }

    const order = await this.prisma.salesOrder.findFirst({
      where: dto.salesOrderId
        ? { id: dto.salesOrderId }
        : { soNumber: { equals: dto.soNumber!.trim(), mode: 'insensitive' } },
    });
    if (!order) {
      throw new NotFoundException(
        `Sales Order "${dto.soNumber || dto.salesOrderId}" not found`,
      );
    }

    const cleanBeamNo = dto.beamNumber.trim();
    const existing = await this.prisma.beam.findFirst({
      where: { beamNumber: { equals: cleanBeamNo, mode: 'insensitive' } },
    });
    if (existing) {
      throw new ConflictException(`Beam "${cleanBeamNo}" already exists`);
    }

    const resolvedCountNum = this.resolveNumericYarnCount(
      dto.yarnCount,
      dto.yarnCountNum,
    );
    const yarnConsumedKg = this.calculateYarnConsumedKg(
      dto.lengthMade,
      dto.totalEnds,
      resolvedCountNum,
    );
    const piecesEquivalent = this.calculatePiecesEquivalent(
      dto.lengthMade,
      dto.tapePerPc,
      dto.piecesEquivalent,
    );

    const initialStatus: BeamStatus =
      dto.status ||
      (dto.isDirectWarp ? BeamStatus.SIZING_QUEUE : BeamStatus.READY);

    const beam = await this.prisma.$transaction(async (tx) => {
      const created = await tx.beam.create({
        data: {
          salesOrderId: order.id,
          soNumber: order.soNumber,
          beamNumber: cleanBeamNo,
          beamType: dto.beamType,
          split: dto.split?.trim() || null,
          totalEnds: dto.totalEnds,
          tapePerPc: dto.tapePerPc ?? null,
          yarnCount: dto.yarnCount.trim(),
          yarnCountNum: resolvedCountNum,
          lengthMade: dto.lengthMade,
          yarnConsumedKg,
          piecesEquivalent,
          isDirectWarp: dto.isDirectWarp ?? false,
          status: initialStatus,
          remarks: dto.remarks?.trim() || null,
          recordedById: userId || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CREATE_BEAM',
          module: 'PLANT_PREPARATORY',
          entityType: 'Beam',
          entityId: created.id,
          newValue: {
            beamNumber: created.beamNumber,
            soNumber: order.soNumber,
            beamType: created.beamType,
            lengthMade: dto.lengthMade,
            totalEnds: dto.totalEnds,
            yarnCountNum: dto.yarnCountNum,
            yarnConsumedKg,
            piecesEquivalent,
            status: initialStatus,
          },
        },
      });

      return created;
    });

    this.invalidateCaches();
    return beam;
  }

  async updateStatus(id: string, dto: UpdateBeamStatusDto, userId?: string) {
    const beam = await this.prisma.beam.findUnique({ where: { id } });
    if (!beam) {
      throw new NotFoundException(`Beam "${id}" not found`);
    }

    if (dto.status === BeamStatus.ALLOCATED && beam.status !== BeamStatus.READY) {
      throw new BadRequestException(
        `Beam "${beam.beamNumber}" is currently "${beam.status}". Only READY beams can be allocated to a loom.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.beam.update({
        where: { id },
        data: {
          status: dto.status,
          loomNumber:
            dto.loomNumber !== undefined ? dto.loomNumber.trim() || null : undefined,
          remarks: dto.remarks !== undefined ? dto.remarks.trim() || null : undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'UPDATE_BEAM_STATUS',
          module: 'PLANT_PREPARATORY',
          entityType: 'Beam',
          entityId: id,
          oldValue: { status: beam.status, loomNumber: beam.loomNumber },
          newValue: { status: res.status, loomNumber: res.loomNumber },
        },
      });

      return res;
    });

    this.invalidateCaches();
    return updated;
  }

  async allocateToLoom(id: string, loomNumber: string, userId?: string) {
    const beam = await this.prisma.beam.findUnique({ where: { id } });
    if (!beam) {
      throw new NotFoundException(`Beam "${id}" not found`);
    }
    if (beam.status !== BeamStatus.READY) {
      throw new BadRequestException(
        `Beam "${beam.beamNumber}" is not ready (${beam.status}). Direct-warp beams in sizing queue or warping must be marked READY before loom allocation.`,
      );
    }

    return this.updateStatus(
      id,
      { status: BeamStatus.ALLOCATED, loomNumber: loomNumber.trim() },
      userId,
    );
  }
}
