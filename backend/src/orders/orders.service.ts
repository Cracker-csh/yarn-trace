import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
  TransactionType,
} from '@prisma/client';
import {
  CreateOrderDto,
  ORDER_TYPE_PRESETS,
  OrderYarnRequirementDto,
} from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { OrderFilterDto } from './dto/order-filter.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
    private readonly productionFlowService: ProductionFlowService,
  ) {}

  public invalidateOrderCaches() {
    this.cacheService.delPattern(/^orders/);
    this.cacheService.delPattern(/^flow/);
    this.cacheService.delPattern(/^preparatory/);
    this.cacheService.delPattern(/^loom-plan/);
    this.cacheService.delPattern(/^dispatch/);
    this.cacheService.delPattern(/^plant-rollup/);
    this.cacheService.delPattern(/^po/);
    this.cacheService.delPattern(/^dashboard/);
    this.cacheService.delPattern(/^inventory:po-requirements/);
  }

  getRoutingPresets() {
    return ORDER_TYPE_PRESETS;
  }

  private resolveRoutingFromInput(dto: {
    orderType?: string;
    weave?: OrderWeaveType;
    dyeing?: OrderDyeingType;
    finish?: OrderFinishType;
    jobWork?: boolean;
  }) {
    const preset = dto.orderType
      ? ORDER_TYPE_PRESETS.find(
          (p) => p.code.toUpperCase() === dto.orderType!.trim().toUpperCase(),
        )
      : undefined;

    return {
      orderType: dto.orderType?.trim() || preset?.code || 'STANDARD',
      weave: dto.weave || preset?.weave || OrderWeaveType.DOBBY,
      dyeing: dto.dyeing || preset?.dyeing || OrderDyeingType.FABRIC,
      finish: dto.finish || preset?.finish || OrderFinishType.NON_VELOUR,
      jobWork: dto.jobWork ?? preset?.jobWork ?? false,
    };
  }

  async findAll(filter: OrderFilterDto = {}) {
    const allOrders = await this.cacheService.getOrSet(
      'orders:all-base',
      async () => {
        const orders = await this.prisma.salesOrder.findMany({
          include: {
            customer: { select: { id: true, name: true, code: true } },
            product: { select: { id: true, productCode: true, name: true } },
            yarnRequirements: {
              select: {
                id: true,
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
              select: {
                stage: true,
                subStep: true,
                inPcs: true,
                outPcs: true,
                rejectsPcs: true,
                wipPcs: true,
              },
            },
            trimItems: { select: { status: true, trimItem: true } },
            dispatches: { select: { dispatchedPcs: true } },
          },
          orderBy: [{ dispatchDate: 'asc' }, { createdAt: 'desc' }],
        });

        return orders.map((order) => {
          const flow = this.productionFlowService.computeOrderFlow(order);
          return {
            id: order.id,
            soNumber: order.soNumber,
            buyerPo: order.buyerPo,
            customerId: order.customerId,
            customer: order.customer,
            productId: order.productId,
            product: order.product,
            design: order.design,
            orderType: order.orderType,
            weave: order.weave,
            dyeing: order.dyeing,
            finish: order.finish,
            jobWork: order.jobWork,
            orderPcs: order.orderPcs,
            dispatchDate: order.dispatchDate,
            orderValue: order.orderValue ? Number(order.orderValue) : null,
            buyerClarityOk: order.buyerClarityOk,
            delayCause: order.delayCause,
            status: flow.rolledUpStatus,
            currentStage: flow.currentStage,
            balancePcs: flow.balancePcs,
            blocker: flow.blocker,
            flowCheck: flow.flowCheck,
            metrics: flow.metrics,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
          };
        });
      },
      300,
    );

    const searchQ = filter.search?.trim().toLowerCase() || '';
    const filtered = allOrders.filter((o) => {
      if (filter.customerId && o.customerId !== filter.customerId) return false;
      if (filter.weave && filter.weave !== 'ALL' && o.weave !== filter.weave.toUpperCase()) return false;
      if (filter.dyeing && filter.dyeing !== 'ALL' && o.dyeing !== filter.dyeing.toUpperCase()) return false;
      if (filter.finish && filter.finish !== 'ALL' && o.finish !== filter.finish.toUpperCase()) return false;
      if (filter.status && filter.status !== 'ALL' && o.status !== filter.status.toUpperCase()) return false;
      if (searchQ) {
        const hay = `${o.soNumber} ${o.buyerPo || ''} ${o.design} ${o.customer?.name || ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const activeOrders = allOrders.filter(
      (o) => o.status !== PlantOrderStatus.CANCELLED,
    );

    const summary = {
      live: activeOrders.length,
      running: activeOrders.filter((o) => o.status === PlantOrderStatus.RUNNING).length,
      ready: activeOrders.filter((o) => o.status === PlantOrderStatus.READY).length,
      blocked: activeOrders.filter((o) => o.status === PlantOrderStatus.BLOCKED).length,
      dispatched: activeOrders.filter((o) => o.status === PlantOrderStatus.DISPATCHED).length,
    };

    return { orders: filtered, summary };
  }

  async findOne(idOrSoNumber: string) {
    const cacheKey = `orders:one:${idOrSoNumber.trim().toLowerCase()}`;
    return this.cacheService.getOrSet(
      cacheKey,
      async () => {
        const order = await this.prisma.salesOrder.findFirst({
          where: {
            OR: [
              { id: idOrSoNumber },
              { soNumber: { equals: idOrSoNumber.trim(), mode: 'insensitive' } },
            ],
          },
          include: {
            customer: true,
            product: true,
            sizeLines: { orderBy: { createdAt: 'asc' } },
            yarnRequirements: {
              where: { isArchived: false },
              include: {
                purchaseOrder: { select: { id: true, poNumber: true, status: true } },
                transactions: {
                  where: { type: TransactionType.ISSUED },
                  include: {
                    lot: { select: { lotNumber: true } },
                    createdBy: { select: { firstName: true, lastName: true } },
                  },
                  orderBy: { transactionDate: 'desc' },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
            transactions: {
              include: {
                lot: { select: { lotNumber: true } },
                party: { select: { name: true, code: true } },
              },
              orderBy: { transactionDate: 'desc' },
            },
            beams: { orderBy: { createdAt: 'desc' } },
            loomAllocations: { orderBy: { weekStart: 'desc' } },
            stageRows: { orderBy: { date: 'desc' } },
            trimItems: { orderBy: { createdAt: 'asc' } },
            dispatches: { orderBy: { dispatchDate: 'desc' } },
          },
        });

        if (!order) {
          throw new NotFoundException(`Sales Order "${idOrSoNumber}" not found`);
        }

        const flow = this.productionFlowService.computeOrderFlow(order);

        const yarnRequirements = order.yarnRequirements.map((req) => {
          const requiredKg = Number(req.requiredKg);
          const txIssued = req.transactions.reduce(
            (acc, t) => acc + Number(t.kilos),
            0,
          );
          const issuedKg = Math.max(txIssued, Number(req.issuedKg));
          const ceiling103Kg = Number((requiredKg * 1.03).toFixed(4));
          const remainingKg = Math.max(0, Number((requiredKg - issuedKg).toFixed(4)));
          const fulfillmentPct =
            requiredKg > 0 ? Number(((issuedKg / requiredKg) * 100).toFixed(2)) : 0;

          return {
            id: req.id,
            salesOrderId: req.salesOrderId,
            soNumber: req.soNumber,
            purchaseOrderId: req.purchaseOrderId,
            poNumber: req.purchaseOrder?.poNumber || req.poNumber,
            yarnCount: req.yarnCount,
            purpose: req.purpose,
            quality: req.quality,
            size: req.size,
            useFor: req.useFor,
            pcs: req.pcs,
            requiredKg,
            issuedKg,
            ceiling103Kg,
            remainingKg,
            fulfillmentPct,
            status:
              issuedKg >= requiredKg - 0.0001
                ? 'COMPLETED'
                : issuedKg > 0
                  ? 'PARTIAL'
                  : 'PENDING',
            notes: req.notes,
            transactions: req.transactions.map((t) => ({
              id: t.id,
              transactionNumber: t.transactionNumber,
              transactionDate: t.transactionDate,
              lotNumber: t.lot?.lotNumber || null,
              kilos: Number(t.kilos),
              bags: t.bags,
              createdByName: t.createdBy
                ? `${t.createdBy.firstName} ${t.createdBy.lastName}`
                : null,
            })),
          };
        });

        const activityHistory = await this.prisma.auditLog.findMany({
          where: {
            entityType: 'SalesOrder',
            entityId: order.id,
          },
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
          orderBy: { timestamp: 'desc' },
          take: 30,
        });

        return {
          ...order,
          orderValue: order.orderValue ? Number(order.orderValue) : null,
          status: flow.rolledUpStatus,
          currentStage: flow.currentStage,
          balancePcs: flow.balancePcs,
          blocker: flow.blocker,
          flowCheck: flow.flowCheck,
          metrics: flow.metrics,
          flow,
          yarnRequirements,
          activityHistory,
        };
      },
      300,
    );
  }

  async create(dto: CreateOrderDto, userId?: string) {
    const soNumber = dto.soNumber.trim();
    const existing = await this.prisma.salesOrder.findFirst({
      where: { soNumber: { equals: soNumber, mode: 'insensitive' } },
    });
    if (existing) {
      throw new ConflictException(`Sales Order "${soNumber}" already exists`);
    }

    const customer = await this.prisma.party.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) {
      throw new NotFoundException('Selected customer not found in Party Master');
    }

    if (dto.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
      });
      if (!product) {
        throw new NotFoundException('Selected product not found');
      }
    }

    const routing = this.resolveRoutingFromInput(dto);

    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.create({
        data: {
          soNumber,
          buyerPo: dto.buyerPo?.trim() || null,
          customerId: customer.id,
          productId: dto.productId || null,
          design: dto.design.trim(),
          orderType: routing.orderType,
          weave: routing.weave,
          dyeing: routing.dyeing,
          finish: routing.finish,
          jobWork: routing.jobWork,
          jobWorkNotes: dto.jobWorkNotes?.trim() || null,
          orderPcs: dto.orderPcs,
          dispatchDate: new Date(dto.dispatchDate),
          orderValue: dto.orderValue !== undefined ? dto.orderValue : null,
          buyerClarityOk: dto.buyerClarityOk ?? true,
          clarityNotes: dto.clarityNotes?.trim() || null,
          delayCause: dto.delayCause?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          status:
            dto.buyerClarityOk === false
              ? PlantOrderStatus.BLOCKED
              : PlantOrderStatus.LIVE,
          createdById: userId || null,
        },
      });

      if (dto.sizeLines && dto.sizeLines.length > 0) {
        await tx.salesOrderSizeLine.createMany({
          data: dto.sizeLines.map((line) => ({
            salesOrderId: order.id,
            size: line.size.trim(),
            gsm: line.gsm ?? null,
            weightPerPcG: line.weightPerPcG ?? null,
            pcs: line.pcs,
            remarks: line.remarks?.trim() || null,
          })),
        });
      }

      if (dto.yarnRequirements && dto.yarnRequirements.length > 0) {
        for (const reqLine of dto.yarnRequirements) {
          await this.upsertYarnRequirementLine(tx, order, reqLine);
        }
      }

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CREATE_ORDER',
          module: 'ORDERS',
          entityType: 'SalesOrder',
          entityId: order.id,
          newValue: {
            soNumber: order.soNumber,
            buyerPo: order.buyerPo,
            customer: customer.name,
            design: order.design,
            routing,
            orderPcs: order.orderPcs,
            dispatchDate: order.dispatchDate,
          },
        },
      });

      return order;
    });

    this.invalidateOrderCaches();
    return this.findOne(created.id);
  }

  private async upsertYarnRequirementLine(
    tx: any,
    order: { id: string; soNumber: string; buyerPo: string | null },
    line: OrderYarnRequirementDto,
  ) {
    if (line.id) {
      const existing = await tx.pORequirement.findUnique({
        where: { id: line.id },
      });
      if (!existing) {
        throw new NotFoundException(`Yarn requirement ${line.id} not found`);
      }
      return tx.pORequirement.update({
        where: { id: line.id },
        data: {
          salesOrderId: order.id,
          soNumber: order.soNumber,
          yarnCount: line.yarnCount.trim(),
          purpose: line.purpose.trim().toUpperCase(),
          quality: line.quality?.trim() || existing.quality,
          size: line.size?.trim() || existing.size,
          useFor: line.useFor?.trim() || existing.useFor,
          pcs: line.pcs ?? existing.pcs,
          requiredKg: line.requiredKg,
          notes: line.notes?.trim() ?? existing.notes,
        },
      });
    }

    return tx.pORequirement.create({
      data: {
        salesOrderId: order.id,
        soNumber: order.soNumber,
        purchaseOrderId: line.purchaseOrderId || null,
        poNumber: line.poNumber?.trim() || order.buyerPo || order.soNumber,
        yarnCount: line.yarnCount.trim(),
        purpose: line.purpose.trim().toUpperCase(),
        quality: line.quality?.trim() || null,
        size: line.size?.trim() || null,
        useFor: line.useFor?.trim() || null,
        pcs: line.pcs ?? null,
        requiredKg: line.requiredKg,
        issuedKg: 0,
        status: 'PENDING',
        notes: line.notes?.trim() || null,
      },
    });
  }

  async addYarnRequirements(
    idOrSoNumber: string,
    requirements: OrderYarnRequirementDto[],
    userId?: string,
  ) {
    if (!requirements || requirements.length === 0) {
      throw new BadRequestException('At least one yarn requirement line is required');
    }

    const order = await this.prisma.salesOrder.findFirst({
      where: {
        OR: [
          { id: idOrSoNumber },
          { soNumber: { equals: idOrSoNumber.trim(), mode: 'insensitive' } },
        ],
      },
    });
    if (!order) {
      throw new NotFoundException(`Sales Order "${idOrSoNumber}" not found`);
    }
    if (order.status === PlantOrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot add yarn requirements to a cancelled order');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const line of requirements) {
        await this.upsertYarnRequirementLine(tx, order, line);
      }
      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'ADD_YARN_REQUIREMENT',
          module: 'ORDERS',
          entityType: 'SalesOrder',
          entityId: order.id,
          newValue: {
            soNumber: order.soNumber,
            addedCount: requirements.length,
            lines: requirements.map((r) => ({
              yarnCount: r.yarnCount,
              purpose: r.purpose,
              requiredKg: r.requiredKg,
            })),
          },
        },
      });
    });

    this.invalidateOrderCaches();
    return this.findOne(order.id);
  }

  async update(idOrSoNumber: string, dto: UpdateOrderDto, userId?: string) {
    const existing = await this.prisma.salesOrder.findFirst({
      where: {
        OR: [
          { id: idOrSoNumber },
          { soNumber: { equals: idOrSoNumber.trim(), mode: 'insensitive' } },
        ],
      },
    });
    if (!existing) {
      throw new NotFoundException(`Sales Order "${idOrSoNumber}" not found`);
    }
    if (existing.status === PlantOrderStatus.CANCELLED) {
      throw new BadRequestException('Cancelled orders cannot be modified');
    }

    if (dto.customerId) {
      const cust = await this.prisma.party.findUnique({
        where: { id: dto.customerId },
      });
      if (!cust) {
        throw new NotFoundException('Selected customer not found');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.salesOrder.update({
        where: { id: existing.id },
        data: {
          buyerPo: dto.buyerPo !== undefined ? dto.buyerPo.trim() || null : undefined,
          customerId: dto.customerId,
          productId: dto.productId !== undefined ? dto.productId || null : undefined,
          design: dto.design !== undefined ? dto.design.trim() : undefined,
          orderType: dto.orderType !== undefined ? dto.orderType.trim() : undefined,
          weave: dto.weave,
          dyeing: dto.dyeing,
          finish: dto.finish,
          jobWork: dto.jobWork,
          jobWorkNotes:
            dto.jobWorkNotes !== undefined ? dto.jobWorkNotes.trim() || null : undefined,
          orderPcs: dto.orderPcs,
          dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : undefined,
          orderValue: dto.orderValue,
          buyerClarityOk: dto.buyerClarityOk,
          clarityNotes:
            dto.clarityNotes !== undefined ? dto.clarityNotes.trim() || null : undefined,
          delayCause:
            dto.delayCause !== undefined ? dto.delayCause.trim() || null : undefined,
          remarks: dto.remarks !== undefined ? dto.remarks.trim() || null : undefined,
        },
      });

      if (dto.sizeLines) {
        await tx.salesOrderSizeLine.deleteMany({
          where: { salesOrderId: existing.id },
        });
        if (dto.sizeLines.length > 0) {
          await tx.salesOrderSizeLine.createMany({
            data: dto.sizeLines.map((line) => ({
              salesOrderId: existing.id,
              size: line.size.trim(),
              gsm: line.gsm ?? null,
              weightPerPcG: line.weightPerPcG ?? null,
              pcs: line.pcs,
              remarks: line.remarks?.trim() || null,
            })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'UPDATE_ORDER',
          module: 'ORDERS',
          entityType: 'SalesOrder',
          entityId: existing.id,
          oldValue: {
            weave: existing.weave,
            dyeing: existing.dyeing,
            finish: existing.finish,
            orderPcs: existing.orderPcs,
            dispatchDate: existing.dispatchDate,
            buyerClarityOk: existing.buyerClarityOk,
          },
          newValue: {
            weave: updated.weave,
            dyeing: updated.dyeing,
            finish: updated.finish,
            orderPcs: updated.orderPcs,
            dispatchDate: updated.dispatchDate,
            buyerClarityOk: updated.buyerClarityOk,
          },
        },
      });
    });

    this.invalidateOrderCaches();
    return this.findOne(existing.id);
  }

  async cancel(idOrSoNumber: string, reason?: string, userId?: string) {
    const existing = await this.prisma.salesOrder.findFirst({
      where: {
        OR: [
          { id: idOrSoNumber },
          { soNumber: { equals: idOrSoNumber.trim(), mode: 'insensitive' } },
        ],
      },
    });
    if (!existing) {
      throw new NotFoundException(`Sales Order "${idOrSoNumber}" not found`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.salesOrder.update({
        where: { id: existing.id },
        data: {
          status: PlantOrderStatus.CANCELLED,
          remarks: reason
            ? `${existing.remarks ? existing.remarks + ' | ' : ''}Cancelled: ${reason}`
            : existing.remarks,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: userId || null,
          action: 'CANCEL_ORDER',
          module: 'ORDERS',
          entityType: 'SalesOrder',
          entityId: existing.id,
          oldValue: { status: existing.status },
          newValue: { status: PlantOrderStatus.CANCELLED, reason: reason || null },
        },
      });
    });

    this.invalidateOrderCaches();
    return { id: existing.id, soNumber: existing.soNumber, status: PlantOrderStatus.CANCELLED };
  }
}
