import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, TransactionType, LotStatus, POStatus } from '@prisma/client';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { UpdateSalesOrderDto } from './dto/update-sales-order.dto';
import { DeleteSalesOrderDto } from './dto/delete-sales-order.dto';
import { SalesOrderFilterDto } from './dto/sales-order-filter.dto';
import { IssueStockDto } from '../inventory/dto/issue-stock.dto';
import { AppCacheService } from '../common/cache/app-cache.service';

@Injectable()
export class SalesOrdersService {
  private readonly logger = new Logger(SalesOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: AppCacheService,
  ) {}

  /**
   * Create a sales order with products (no auto-inventory update)
   */
  async createSalesOrder(dto: CreateSalesOrderDto): Promise<any> {
    try {
      // Audit log entry before transaction
      const auditLog = await this.prisma.auditLog.create({
        data: {
          userId: dto.userId,
          action: 'CREATE',
          module: 'sales-orders',
          entityType: 'SalesOrder',
          entityId: dto.orderId,
          oldValue: null,
          newValue: JSON.stringify(dto),
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      // Generate order number if not provided
      let orderId = dto.orderId;
      if (!orderId) {
        const existingOrders = await this.prisma.salesOrder.findMany({
          orderBy: { createdAt: 'desc' },
          take: 1,
        });
        if (existingOrders.length > 0) {
          const lastOrder = existingOrders[0];
          orderId = `SO-${(lastOrder.orderNumber as string).split('-')[1]}`;
        } else {
          orderId = 'SO-0001';
        }
      }

      // Start transaction for order creation
      return await this.prisma.$transaction(async (tx: any) => {
        const order = await tx.salesOrder.create({
          data: {
            orderNumber: orderId,
            partyId: dto.partyId,
            totalAmount: 0,
            currency: 'USD',
            status: 'PENDING', // Pending until products are allocated
            notes: dto.notes || null,
          },
        });

        // Audit log for successful creation with new state
        const updatedOrder = await this.prisma.salesOrder.findUnique({
          where: { id: order.id },
        });
        await tx.auditLog.create({
          data: {
            userId: dto.userId,
            action: 'CREATE',
            module: 'sales-orders',
            entityType: 'SalesOrder',
            entityId: order.id,
            oldValue: null,
            newValue: JSON.stringify(updatedOrder),
          },
        });

        return order;
      });
    } catch (error) {
      this.logger.error(
        `Failed to create sales order: ${JSON.stringify(dto)}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Update a sales order
   */
  async updateSalesOrder(
    id: string,
    dto: UpdateSalesOrderDto,
    userId: string,
  ): Promise<any> {
    try {
      // Get current state for audit log comparison
      const currentOrder = await this.prisma.salesOrder.findUnique({
        where: { id },
        include: {
          party: { select: { id: true } },
          products: {
            select: {
              id: true,
              quantity: true,
              price: true,
            },
          },
        },
      });

      if (!currentOrder) {
        throw new NotFoundException(`Sales order ${id} not found`);
      }

      // Audit log for modification
      const auditLog = await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'UPDATE',
          module: 'sales-orders',
          entityType: 'SalesOrder',
          entityId: id,
          oldValue: JSON.stringify(currentOrder),
          newValue: null,
        },
      });

      return await this.prisma.salesOrder.update({
        where: { id },
        data: { ...dto },
      });
    } catch (error) {
      this.logger.error(
        `Failed to update sales order ${id}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Soft delete a sales order
   */
  async deleteSalesOrder(id: string, userId: string): Promise<any> {
    try {
      // Get current state for audit log comparison
      const currentOrder = await this.prisma.salesOrder.findUnique({
        where: { id },
        include: {
          products: true,
        },
      });

      if (!currentOrder) {
        throw new NotFoundException(`Sales order ${id} not found`);
      }

      // Check if order has associated products that need cleanup
      const productIds = currentOrder.products.map((p: any) => p.id);

      // Audit log for deletion
      const auditLog = await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'DELETE',
          module: 'sales-orders',
          entityType: 'SalesOrder',
          entityId: id,
          oldValue: JSON.stringify(currentOrder),
          newValue: null,
        },
      });

      // Soft delete the order
      await this.prisma.salesOrder.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      return auditLog;
    } catch (error) {
      this.logger.error(
        `Failed to delete sales order ${id}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Get a single sales order with related data
   */
  async getSalesOrder(id: string): Promise<any> {
    const order = await this.prisma.salesOrder.findUnique({
      where: { id },
      include: {
        party: {
          select: {
            id: true,
            name: true,
            email: true,
            commercialModule: true,
            address: {
              select: {
                street: true,
                city: true,
                state: true,
                zipCode: true,
              },
            },
          },
        },
        products: {
          select: {
            id: true,
            productCode: true,
            productName: true,
            quantity: true,
            price: true,
            total: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Sales order ${id} not found`);
    }

    // Calculate totals
    const totalAmount = order.products.reduce((sum, p) => sum + (p.total as number), 0);
    order.totalAmount = Math.round(totalAmount * 100) / 100;

    return order;
  }

  /**
   * Get sales orders with filtering and pagination
   */
  async getSalesOrders(filter: SalesOrderFilterDto): Promise<any> {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filter.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { deletedAt: null };

    if (filter.orderNumber) {
      where.orderNumber = filter.orderNumber;
    }
    if (filter.partyId) {
      where.partyId = filter.partyId;
    }
    if (filter.status) {
      where.status = filter.status;
    }
    if (filter.keyword) {
      where.OR = [
        { orderNumber: { contains: filter.keyword, mode: 'insensitive' } },
        { partyName: { contains: filter.keyword, mode: 'insensitive' } },
        { productName: { contains: filter.keyword, mode: 'insensitive' } },
      ];
    }

    const [total, orders] = await Promise.all([
      this.prisma.salesOrder.count({ where }),
      this.prisma.salesOrder.findMany({
        where,
        take: limit,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          party: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          products: {
            select: {
              id: true,
              productCode: true,
              productName: true,
              quantity: true,
              price: true,
              total: true,
            },
          },
        },
      }),
    ]);

    // Calculate totals for each order
    const calculatedOrders = orders.map((order) => {
      const totalAmount = order.products.reduce((sum, p) => sum + (p.total as number), 0);
      return { ...order, totalAmount: Math.round(totalAmount * 100) / 100 };
    });

    return {
      data: calculatedOrders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get sales order count by module
   */
  async getCountByModule(moduleCode: string): Promise<number> {
    const [total, orders] = await Promise.all([
      this.prisma.salesOrder.count({
        where: { partyId: moduleCode },
      }),
      this.prisma.salesOrder.findMany({
        where: { partyId: moduleCode },
        select: { id: true, status: true },
      }),
    ]);

    return total;
  }

  /**
   * Issue stock for sales order (manual inventory update)
   */
  async issueStockForOrder(
    orderId: string,
    dto: IssueStockDto,
    userId: string,
  ): Promise<any> {
    try {
      // Get the order to verify it exists and get partyId
      const order = await this.prisma.salesOrder.findUnique({
        where: { id: orderId },
        include: { party: true },
      });

      if (!order) {
        throw new NotFoundException(`Sales order ${orderId} not found`);
      }

      // Audit log entry before transaction
      const auditLog = await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'ISSUE_STOCK',
          module: 'sales-orders',
          entityType: 'SalesOrder',
          entityId: orderId,
          oldValue: null,
          newValue: JSON.stringify(dto),
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      // Start transaction for order and inventory updates
      return await this.prisma.$transaction(async (tx: any) => {
        // Get existing stock levels
        const stockLevels = await tx.inventoryStock.findMany({
          where: { productId: { in: dto.productId } },
          include: { product: true },
        });

        // Calculate total quantity to issue
        const totalQuantity = dto.quantity.reduce((sum, q) => sum + (q as number), 0);

        // Verify sufficient stock for each product variant
        for (const item of dto.productId) {
          if (!(item as any).productId) continue;
          const variantId = (item as any).productId;
          const existingStock = stockLevels.find((s: any) => s.variantId === variantId);

          if (!existingStock || existingStock.quantity < (item as number)) {
            throw new ConflictException(
              `Insufficient stock for product variant ${variantId}`,
            );
          }
        }

        // Issue the stock manually without auto-update pattern
        for (const item of dto.productId) {
          if (!(item as any).productId) continue;
          const quantity = item as number;
          await tx.inventoryStock.issue({
            data: {
              variantId: (item as any).productId,
              quantity,
            },
          });

          // Update inventory level (manual issue tracking)
          await tx.inventoryLevel.updateMany({
            where: { variantId: (item as any).productId },
            data: {
              currentStock: Math.max(0, (item as any).currentStock - quantity),
              minStock: (item as any).minStock || 0,
            },
          });
        }

        // Update order status to 'FILLED'
        const updatedOrder = await tx.salesOrder.update({
          where: { id: orderId },
          data: {
            status: 'FILLED',
          },
        });

        // Audit log for stock issue with new state
        await tx.auditLog.create({
          data: {
            userId,
            action: 'ISSUE_STOCK',
            module: 'sales-orders',
            entityType: 'SalesOrder',
            entityId: orderId,
            oldValue: JSON.stringify(updatedOrder),
            newValue: JSON.stringify({ totalQuantity }),
          },
        });

        return updatedOrder;
      });
    } catch (error) {
      this.logger.error(
        `Failed to issue stock for order ${orderId}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Get inventory status by product variant for sales orders
   */
  async getInventoryByProductVariant(productId: string): Promise<any> {
    const products = await this.prisma.inventoryStock.findMany({
      where: { variantId: productId },
      include: {
        product: true,
      },
    });

    return products.map((p: any) => ({
      ...p,
      currentStock: Math.round(p.currentStock as number),
    }));
  }

  /**
   * Invalidate caches for sales orders and related entities
   */
  invalidateSalesOrderCaches() {
    this.cacheService.delPattern(/^sales-orders/);
    this.cacheService.delPattern(/^parties/);
    this.cacheService.delPattern(/^products/);
  }
}
