import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import { PlantOrderStatus, TransactionType, TrimStatus } from '@prisma/client';
import {
  CreateDispatchDto,
  CreateTrimItemDto,
  UpdateTrimItemDto,
} from './dto/dispatch.dto';

@Injectable()
export class DispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
    private readonly productionFlowService: ProductionFlowService,
  ) {}

  public invalidateCaches() {
    this.cacheService.delPattern(/^dispatch/);
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^dashboard/);
  }

  private generateDispatchNumber(): string {
    const ts = Date.now().toString().slice(-6);
    const rnd = Math.floor(100 + Math.random() * 900);
    return `DSP-${ts}-${rnd}`;
  }

  async getDispatchPlan(filter: { search?: string } = {}) {
    const where: any = { status: { not: PlantOrderStatus.CANCELLED } };
    if (filter.search?.trim()) {
      const q = filter.search.trim();
      where.OR = [
        { soNumber: { contains: q, mode: 'insensitive' } },
        { buyerPo: { contains: q, mode: 'insensitive' } },
        { customer: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const orders = await this.prisma.salesOrder.findMany({
      where,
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
          select: { stage: true, subStep: true, inPcs: true, outPcs: true, rejectsPcs: true, wipPcs: true },
        },
        trimItems: { orderBy: { createdAt: 'asc' } },
        dispatches: { orderBy: { dispatchDate: 'desc' } },
      },
      orderBy: [{ dispatchDate: 'asc' }],
    });

    const plan = orders.map((order) => {
      const flow = this.productionFlowService.computeOrderFlow(order);
      const packedPcs = flow.metrics.cspPackedPcs;
      const dispatchedPcs = flow.metrics.dispatchedPcs;
      const eligibleToDispatchPcs = Math.max(0, packedPcs - dispatchedPcs);

      const trims = order.trimItems || [];
      const hasPendingTrim = trims.some((t) => t.status === TrimStatus.PENDING);
      const hasOrderedTrim = trims.some((t) => t.status === TrimStatus.ORDERED);
      const trimsDisplay =
        trims.length === 0
          ? 'In-house'
          : hasPendingTrim
            ? 'Pending'
            : hasOrderedTrim
              ? 'Ordered'
              : 'In-house';

      const allTrimsInHouse = !hasPendingTrim && !hasOrderedTrim;

      // Exact readiness rule from Slide 10 & prompt Module 7
      let blocker: string | null = null;
      if (!order.buyerClarityOk) {
        blocker = 'Buyer Clarification Pending';
      } else if (hasPendingTrim) {
        blocker = 'Trims Pending';
      } else if (hasOrderedTrim) {
        blocker = 'Trims Ordered';
      } else if (packedPcs < order.orderPcs && eligibleToDispatchPcs === 0) {
        blocker = 'Packing Pending';
      }

      const isReadyToDispatch =
        eligibleToDispatchPcs > 0 && allTrimsInHouse && order.buyerClarityOk;

      let statusLabel: 'Dispatched' | 'Ready' | 'Progress' | 'Blocked' = 'Progress';
      if (dispatchedPcs >= order.orderPcs && order.orderPcs > 0) {
        statusLabel = 'Dispatched';
      } else if (!order.buyerClarityOk || hasPendingTrim) {
        statusLabel = 'Blocked';
      } else if (
        isReadyToDispatch &&
        packedPcs >= order.orderPcs &&
        allTrimsInHouse &&
        order.buyerClarityOk
      ) {
        statusLabel = 'Ready';
      } else if (hasOrderedTrim) {
        statusLabel = 'Progress';
      }

      return {
        salesOrderId: order.id,
        soNumber: order.soNumber,
        buyerPo: order.buyerPo,
        customerName: order.customer.name,
        dispatchDate: order.dispatchDate,
        orderPcs: order.orderPcs,
        packedPcs,
        dispatchedPcs,
        eligibleToDispatchPcs,
        trimsDisplay,
        trimsCount: trims.length,
        buyerClarityOk: order.buyerClarityOk,
        isReadyToDispatch,
        statusLabel,
        blocker,
        dispatches: order.dispatches,
      };
    });

    const recentDispatches = await this.prisma.dispatchRecord.findMany({
      include: {
        salesOrder: { include: { customer: { select: { name: true } } } },
        recordedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { dispatchDate: 'desc' },
      take: 30,
    });

    const summary = {
      readyCount: plan.filter((p) => p.statusLabel === 'Ready').length,
      progressCount: plan.filter((p) => p.statusLabel === 'Progress').length,
      blockedCount: plan.filter((p) => p.statusLabel === 'Blocked').length,
      dispatchedCount: plan.filter((p) => p.statusLabel === 'Dispatched').length,
    };

    return { plan, recentDispatches, summary };
  }

  async createDispatch(dto: CreateDispatchDto, userId?: string) {
    if (!dto.salesOrderId && !dto.soNumber?.trim()) {
      throw new BadRequestException('Sales Order (SO) is required');
    }

    const order = await this.prisma.salesOrder.findFirst({
      where: dto.salesOrderId
        ? { id: dto.salesOrderId }
        : { soNumber: { equals: dto.soNumber!.trim(), mode: 'insensitive' } },
      include: {
        customer: { select: { id: true, name: true, code: true } },
        yarnRequirements: { select: { requiredKg: true, issuedKg: true, isActive: true, isArchived: true } },
        transactions: { where: { type: TransactionType.ISSUED }, select: { type: true, kilos: true } },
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
          select: { stage: true, subStep: true, inPcs: true, outPcs: true, rejectsPcs: true, wipPcs: true },
        },
        trimItems: true,
        dispatches: true,
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Sales Order "${dto.soNumber || dto.salesOrderId}" not found`,
      );
    }

    if (!order.buyerClarityOk) {
      throw new BadRequestException(
        `Dispatch Blocked: Buyer Clarification Pending for SO "${order.soNumber}".`,
      );
    }

    const unreadyTrim = (order.trimItems || []).find(
      (t) => t.status !== TrimStatus.IN_HOUSE,
    );
    if (unreadyTrim) {
      const label =
        unreadyTrim.status === TrimStatus.PENDING
          ? 'Trims Pending'
          : 'Trims Ordered';
      throw new BadRequestException(
        `Dispatch Blocked: ${label} ("${unreadyTrim.trimItem}") for SO "${order.soNumber}".`,
      );
    }

    const flow = this.productionFlowService.computeOrderFlow(order);
    const packedPcs = flow.metrics.cspPackedPcs;
    const alreadyDispatched = flow.metrics.dispatchedPcs;
    const availablePacked = packedPcs - alreadyDispatched;

    if (packedPcs <= 0 || availablePacked <= 0) {
      throw new BadRequestException(
        `Dispatch Blocked: Packing Pending — no eligible CSP-packed pieces available for SO "${order.soNumber}".`,
      );
    }

    if (dto.dispatchedPcs > availablePacked) {
      throw new BadRequestException(
        `Duplicate / Over-Dispatch Prevented: Requested ${dto.dispatchedPcs} pcs exceeds available CSP-packed balance (${availablePacked} pcs) for SO "${order.soNumber}".`,
      );
    }

    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.dispatchRecord.create({
        data: {
          dispatchNumber: this.generateDispatchNumber(),
          salesOrderId: order.id,
          soNumber: order.soNumber,
          dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : new Date(),
          dispatchedPcs: dto.dispatchedPcs,
          vehicleNumber: dto.vehicleNumber?.trim() || null,
          manifestNumber: dto.manifestNumber?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          recordedById: userId || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CREATE_DISPATCH',
          module: 'PLANT_DISPATCH',
          entityType: 'DispatchRecord',
          entityId: created.id,
          newValue: {
            dispatchNumber: created.dispatchNumber,
            soNumber: order.soNumber,
            dispatchedPcs: dto.dispatchedPcs,
            manifestNumber: created.manifestNumber,
          },
        },
      });

      return created;
    });

    this.invalidateCaches();
    return record;
  }

  async listTrims(filter: { status?: string; search?: string } = {}) {
    const where: any = {};
    if (filter.status && filter.status !== 'ALL') {
      where.status = filter.status;
    }
    if (filter.search?.trim()) {
      const q = filter.search.trim();
      where.OR = [
        { soNumber: { contains: q, mode: 'insensitive' } },
        { trimItem: { contains: q, mode: 'insensitive' } },
      ];
    }

    const trims = await this.prisma.trimItem.findMany({
      where,
      include: {
        salesOrder: {
          include: { customer: { select: { name: true, code: true } } },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    const summary = {
      total: trims.length,
      pending: trims.filter((t) => t.status === TrimStatus.PENDING).length,
      ordered: trims.filter((t) => t.status === TrimStatus.ORDERED).length,
      inHouse: trims.filter((t) => t.status === TrimStatus.IN_HOUSE).length,
    };

    return { trims, summary };
  }

  async createTrim(dto: CreateTrimItemDto, userId?: string) {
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

    const status = dto.status || TrimStatus.PENDING;
    const created = await this.prisma.$transaction(async (tx) => {
      const trim = await tx.trimItem.create({
        data: {
          salesOrderId: order.id,
          soNumber: order.soNumber,
          trimItem: dto.trimItem.trim(),
          status,
          orderedDate: dto.orderedDate
            ? new Date(dto.orderedDate)
            : status === TrimStatus.ORDERED
              ? new Date()
              : null,
          inHouseDate: dto.inHouseDate
            ? new Date(dto.inHouseDate)
            : status === TrimStatus.IN_HOUSE
              ? new Date()
              : null,
          remarks: dto.remarks?.trim() || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CREATE_TRIM_ITEM',
          module: 'COMMERCIAL_TRIMS',
          entityType: 'TrimItem',
          entityId: trim.id,
          newValue: {
            soNumber: order.soNumber,
            trimItem: trim.trimItem,
            status: trim.status,
          },
        },
      });

      return trim;
    });

    this.invalidateCaches();
    return created;
  }

  async updateTrim(id: string, dto: UpdateTrimItemDto, userId?: string) {
    const existing = await this.prisma.trimItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Trim item "${id}" not found`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.trimItem.update({
        where: { id },
        data: {
          status: dto.status,
          orderedDate: dto.orderedDate
            ? new Date(dto.orderedDate)
            : dto.status === TrimStatus.ORDERED && !existing.orderedDate
              ? new Date()
              : undefined,
          inHouseDate: dto.inHouseDate
            ? new Date(dto.inHouseDate)
            : dto.status === TrimStatus.IN_HOUSE && !existing.inHouseDate
              ? new Date()
              : undefined,
          remarks: dto.remarks !== undefined ? dto.remarks.trim() || null : undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'UPDATE_TRIM_STATUS',
          module: 'COMMERCIAL_TRIMS',
          entityType: 'TrimItem',
          entityId: id,
          oldValue: { status: existing.status },
          newValue: { status: res.status },
        },
      });

      return res;
    });

    this.invalidateCaches();
    return updated;
  }
}
