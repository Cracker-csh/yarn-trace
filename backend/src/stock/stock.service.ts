import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectPrisma } from '../common/decorators/prisma.decorator';
import { PrismaService } from './prisma.service';

@Injectable()
export class StockService {
  constructor(
    @InjectPrisma() private readonly prisma: PrismaService,
  ) {}

  async getStockSummary(filter?: { limit?: number; archived?: string }) {
    try {
      const { limit = 100, archived } = filter;
      
      let query = this.prisma.stock.findMany({
        where: archived === 'true' ? { archived: true } : {},
        select: {
          id: true,
          partyId: true,
          lotNumber: true,
          bags: true,
          kilos: true,
          totalWeight: true,
          createdDate: true,
          updatedDate: true,
        },
      });

      if (limit) {
        query.push({ limit });
      }

      const result = await this.prisma.$queryRaw(...query);

      return result;
    } catch (error) {
      console.error('Error in getStockSummary:', error);
      throw error;
    }
  }

  async getLiveLots(filter?: { partyId?: string | null; lotNumber?: string | null }) {
    try {
      const result = await this.prisma.stock.findMany({
        where: filter?.partyId 
          ? { partyId: filter.partyId, archived: false } 
          : undefined,
        select: {
          id: true,
          partyId: true,
          lotNumber: true,
          bags: true,
          kilos: true,
          totalWeight: true,
          createdDate: true,
        },
      });

      return result;
    } catch (error) {
      console.error('Error in getLiveLots:', error);
      throw error;
    }
  }

  async getRecentMovements(limit?: number) {
    try {
      const result = await this.prisma.inventoryMovement.findMany({
        orderBy: { createdDate: 'desc' },
        take: limit || 50,
        select: {
          id: true,
          stockId: true,
          transactionType: true,
          partyName: true,
          quantity: true,
          notes: true,
          createdBy: true,
          createdDate: true,
        },
      });

      return result;
    } catch (error) {
      console.error('Error in getRecentMovements:', error);
      throw error;
    }
  }

  async getLots(filter?: { partyId?: string | null; lotNumber?: string | null }) {
    try {
      const result = await this.prisma.stock.findMany({
        where: filter?.partyId || filter?.lotNumber 
          ? { AND: [{ partyId: filter.partyId }, { lotNumber: filter.lotNumber }] } 
          : undefined,
        select: {
          id: true,
          partyId: true,
          lotNumber: true,
          bags: true,
          kilos: true,
          totalWeight: true,
          createdDate: true,
        },
      });

      return result;
    } catch (error) {
      console.error('Error in getLots:', error);
      throw error;
    }
  }

  async getPoRequirements(poNumber?: string, includeArchived?: boolean | string) {
    try {
      let where: any = { poNumber };
      
      if (includeArchived === 'true' || (typeof includeArchived === 'boolean' && includeArchived)) {
        // Include all POs
      } else {
        where.archived = false;
      }

      const purchaseOrders = await this.prisma.purchaseOrder.findMany({
        where,
        select: {
          id: true,
          poNumber: true,
          partyId: true,
          orderDate: true,
          archived: true,
        },
      });

      // Get unique lots per PO
      const lotCounts = await this.prisma.stock.aggregate({
        _sum: { kilos: true },
        _count: { lotNumber: true },
        where: {
          partyId: {
            in: purchaseOrders.map((po) => po.partyId),
          },
        },
      });

      return {
        purchaseOrders,
        lotCounts,
      };
    } catch (error) {
      console.error('Error in getPoRequirements:', error);
      throw error;
    }
  }

  // === ADD OPENING STOCK TRANSACTION ===

  async addOpeningStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Check if yarnCount is provided, default to empty string
      const yarnCount = dto.yarnCount || '';

      // Verify yarn count matches the lot's yarn count if available
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'OPENING',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'OPENING',
          quantity: Number(dto.kilos),
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Opening stock added successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in addOpeningStock:', error);
      throw error;
    }
  }

  // === RECEIVE STOCK TRANSACTION ===

  async receiveStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'RECEIVED',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'RECEIVED',
          quantity: Number(dto.kilos),
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Stock received successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in receiveStock:', error);
      throw error;
    }
  }

  // === ISSUE STOCK TRANSACTION ===

  async issueStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
    poNumber?: string | null;
    orderType?: string | null;
    orderReference?: string | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'ISSUED',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'ISSUED',
          quantity: Number(dto.kilos),
          poNumber: dto.poNumber,
          partyName: existingLot ? (await this.prisma.party.findUnique({ where: { id: dto.partyId } })).name : '',
          orderType: dto.orderType,
          orderReference: dto.orderReference,
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Stock issued successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in issueStock:', error);
      throw error;
    }
  }

  // === RETURN STOCK TRANSACTION ===

  async returnStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
    poNumber?: string | null;
    orderType?: string | null;
    orderReference?: string | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'RETURN',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'RETURN',
          quantity: Number(dto.kilos),
          poNumber: dto.poNumber,
          partyName: existingLot ? (await this.prisma.party.findUnique({ where: { id: dto.partyId } })).name : '',
          orderType: dto.orderType,
          orderReference: dto.orderReference,
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Stock returned successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in returnStock:', error);
      throw error;
    }
  }

  // === RETIRE STOCK TRANSACTION ===

  async retireStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
    poNumber?: string | null;
    orderType?: string | null;
    orderReference?: string | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'RETIRED',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'RETIRED',
          quantity: Number(dto.kilos),
          poNumber: dto.poNumber,
          partyName: existingLot ? (await this.prisma.party.findUnique({ where: { id: dto.partyId } })).name : '',
          orderType: dto.orderType,
          orderReference: dto.orderReference,
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Stock retired successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in retireStock:', error);
      throw error;
    }
  }

  // === SELL STOCK TRANSACTION ===

  async sellStock(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
    poNumber?: string | null;
    orderType?: string | null;
    orderReference?: string | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'SOLD',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'SOLD',
          quantity: Number(dto.kilos),
          poNumber: dto.poNumber,
          partyName: existingLot ? (await this.prisma.party.findUnique({ where: { id: dto.partyId } })).name : '',
          orderType: dto.orderType,
          orderReference: dto.orderReference,
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Stock sold successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in sellStock:', error);
      throw error;
    }
  }

  // === CORRECT TRANSACTION TRANSACTION ===

  async correctTransaction(dto: { 
    yarnCount?: string | null;
    partyId?: string | null;
    lotNumber?: string | null;
    bags?: number | null;
    kilos?: number | null;
    poNumber?: string | null;
    orderType?: string | null;
    orderReference?: string | null;
  }, userId?: string | null) {
    try {
      // Validate DTO fields
      if (!dto.partyId || !dto.lotNumber || !dto.bags || !dto.kilos) {
        throw new UnauthorizedException('Missing required fields: partyId, lotNumber, bags, kilos');
      }

      // Verify yarn count if provided
      const yarnCount = dto.yarnCount || '';
      
      const existingLot = await this.prisma.stock.findFirst({
        where: { partyId: dto.partyId, lotNumber: dto.lotNumber },
        select: { yarnCount: true },
      });

      if (existingLot && existingLot.yarnCount !== '0') {
        throw new UnauthorizedException(
          `Yarn count for lot ${dto.lotNumber} is already set to '${existingLot.yarnCount}'`,
        );
      }

      // Create the stock record
      const result = await this.prisma.stock.create({
        data: {
          yarnCount,
          partyId: dto.partyId as any,
          lotNumber: dto.lotNumber as any,
          bags: Number(dto.bags),
          kilos: Number(dto.kilos),
          totalWeight: Number(dto.kilos),
          transactionType: 'CORRECTION',
        },
      });

      // Create an inventory movement record
      await this.prisma.inventoryMovement.create({
        data: {
          stockId: result.id,
          transactionType: 'CORRECTION',
          quantity: Number(dto.kilos),
          poNumber: dto.poNumber,
          partyName: existingLot ? (await this.prisma.party.findUnique({ where: { id: dto.partyId } })).name : '',
          orderType: dto.orderType,
          orderReference: dto.orderReference,
          createdBy: userId || null,
        },
      });

      return {
        success: true,
        message: `Transaction corrected successfully for lot ${dto.lotNumber}`,
        data: result,
      };
    } catch (error) {
      console.error('Error in correctTransaction:', error);
      throw error;
    }
  }

  // === EXPORT INVENTORY TRANSACTION ===

  async exportInventory(format?: string, filter?: { limit?: number }) {
    try {
      const { limit = 100 } = filter || {};

      // Get all stock records
      const stocks = await this.prisma.stock.findMany({
        where: {},
        select: {
          id: true,
          partyId: true,
          lotNumber: true,
          bags: true,
          kilos: true,
          totalWeight: true,
          yarnCount: true,
          createdDate: true,
          updatedDate: true,
        },
      });

      // Get inventory movements
      const movements = await this.prisma.inventoryMovement.findMany({
        where: {},
        take: limit || 100,
        select: {
          id: true,
          stockId: true,
          transactionType: true,
          partyName: true,
          quantity: true,
          notes: true,
          createdBy: true,
          createdDate: true,
        },
      });

      const result = {
        format,
        stocks: stocks.length,
        movements: movements.length,
        data: { stocks, movements },
      };

      return result;
    } catch (error) {
      console.error('Error in exportInventory:', error);
      throw error;
    }
  }
}
