import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { YarnType } from '@prisma/client';
import { CreateProductionTeamDto } from '../production/dto/create-production-team.dto';
import { ProductionOrderCreateDto } from '../production/dto/create-production-order.dto';
import { AllocateYarnDto } from '../production/dto/allocate-yarn.dto';

/**
 * Process loss rates by product type (from Task 3 approved formulas)
 */
interface ProcessLossRates {
  [key: string]: number;
}

/**
 * Purpose-based adjustment factors for process loss calculation
 * Source: Task 3 - Approved consumption formulas
 */
interface PurposeFactors {
  [key: string]: number;
}

const PROCESS_LOSS_RATES: ProcessLossRates = {
  GREY: 0.05,       // 5%
  DYED: 0.10,       // 10%
  COMBED: 0.08,     // 8%
  CARDED: 0.06,     // 6%
  OPEN_END: 0.07,   // 7%
  COMPACT: 0.09,    // 9%
  BLENDED: 0.12,    // 12%
  SYNTHETIC: 0.04,  // 4%
};

const PURPOSE_FACTORS: PurposeFactors = {
  FILL: 1.0,           // Base factor
  TOPPING: 1.15,       // +15% for toppling yarn
  BLUSHING: 1.20,      // +20% for blush yarn
  SPINNING: 1.10,      // +10% for spinning grade
};

/**
 * Service for managing yarn inventory and allocations
 */
@Injectable()
export class YarnService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Find all active yarn types with lot count
   */
  async findAll(): Promise<any[]> {
    return this.prisma.yarn.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { lots: true },
        },
      },
      orderBy: { code: 'asc' },
    });
  }

  /**
   * Get yarn type for allocation
   */
  async getYarnByType(yarnTypeId: YarnType): Promise<any> {
    return this.prisma.yarn.findUnique({
      where: { id: yarnTypeId },
    });
  }

  /**
   * Check if available inventory can fulfill a requirement (Phase 1)
   */
  async canFulfillRequirement(
    requiredYarnType: YarnType,
    requiredQuantityKg: number
  ): Promise<boolean> {
    const inventory = await this.prisma.lot.findMany({
      where: {
        yarnTypeId: requiredYarnType,
        status: { in: ['AVAILABLE', 'PARTIAL'] },
        sizeKg: { gte: requiredQuantityKg },
      },
      take: 1,
    });

    return inventory.length > 0;
  }

  /**
   * Allocate yarn from available lots to fulfill a requirement (Phase 1)
   */
  async allocateYarnToRequirement(
    parentTransactionId: string,
    yarnTypeId: YarnType,
    requiredQuantityKg: number,
    userId?: string
  ): Promise<any> {
    // Find available lots matching yarn type (FIFO order)
    const inventory = await this.prisma.lot.findMany({
      where: {
        yarnTypeId,
        status: 'AVAILABLE',
        sizeKg: { gte: requiredQuantityKg },
      },
      orderBy: { createdAt: 'asc' }, // FIFO order
      take: 1,
    });

    if (!inventory.length) {
      throw new Error(
        `Insufficient available inventory for yarn type ${yarnTypeId}: required ${requiredQuantityKg} KG`
      );
    }

    const lot = inventory[0];

    // Get the stock balance for this lot (incremental approach - use lastUpdated to get current)
    const stockBalanceRecord = await this.prisma.stockBalance.findUnique({
      where: { lotId_locationId: { lotId: lot.id, locationId: lot.locations.first.locationId } },
    });

    if (!stockBalanceRecord) {
      throw new Error(`No stock balance record found for lot ${lot.code}`);
    }

    // Update StockBalance - decrement quantity by allocated amount
    const updatedStockBalance = await this.prisma.stockBalance.update({
      where: { id: stockBalanceRecord.id },
      data: {
        quantityKg: { decrement: requiredQuantityKg },
        conesCount: { decrement: Math.floor(requiredQuantityKg * 10) }, // Approximate: 1 cone = ~1kg
        lastUpdated: new Date(),
      },
    });

    // Create Transaction record for the allocation (ISSUE type - stock being issued from inventory)
    const transaction = await this.prisma.transaction.create({
      data: {
        transactionNumber: `ALC-${Date.now()}-${Math.random().toString(36).substring(7).toUpperCase()}`,
        type: 'ALLOCATED', // Allocated from inventory (ISSUE operation)
        status: 'COMPLETED',
        yarnCount: String(Math.round(requiredQuantityKg * 100) / 100),
        partyId: null, // Not party-related allocation
        lotId: lot.id,
        bags: Math.floor(requiredQuantityKg * 10),
        kilos: requiredQuantityKg,
        purpose: 'ALLOCATED', // Purpose of allocation
        referenceTransactionId: parentTransactionId, // Link to yarn requirement
        createdBy: userId,
        notes: `Allocated from lot ${lot.code} for requirement ${parentTransactionId}`,
        createdAt: new Date(),
      },
    });

    return {
      success: true,
      transactionId: transaction.id,
      transactionNumber: transaction.transactionNumber,
      allocatedKg: requiredQuantityKg,
      sourceLotId: lot.id,
      stockBalanceUpdated: true,
      message: `Allocated ${requiredQuantityKg} KG from lot ${lot.code}, Transaction ID: ${transaction.id}`,
    };
  }

  /**
   * Calculate yarn requirements from production target including process loss (Phase 1)
   * Uses Task 3 approved formulas for purpose factors
   */
  calculateYarnRequirements(productionDto: ProductionOrderCreateDto) {
    const baseRate = PROCESS_LOSS_RATES[
      productionDto.productType.toUpperCase() || 'GREY'
    ];
    
    const purposeFactor = PURPOSE_FACTORS[
      (productionDto.purpose || 'FILL').toUpperCase()
    ] || 1.0;

    // Calculate combined process loss rate with min/max bounds
    const combinedRate = Math.min(
      Math.max(baseRate * purposeFactor, 0.04),
      0.20
    );

    // Total yarn required = target quantity + process loss
    const totalRequiredKg = productionDto.targetQuantity 
      * (1 + combinedRate);

    return {
      baseQuantity: productionDto.targetQuantity.toString(),
      processLossRate: combinedRate.toFixed(4),
      processLoss: String(Math.round(totalRequiredKg - productionDto.targetQuantity) / 100),
      totalRequired: totalRequiredKg.toFixed(2).toString(),
    };
  }

  /**
   * Process production order's yarn requirements into purchase orders (Phase 1)
   */
  async processProductionOrder(productionOrderId: string, userId?: string) {
    // Phase 1 - This method will be enhanced to:
    // 1. Find production order from ProductionService integration
    // 2. Calculate yarn requirements using Task 3 formulas
    // 3. Check inventory availability
    // 4. Allocate stock from available lots
    // 5. Create PORequirements for procurement
    
    throw new Error('Phase 1 not fully implemented - requires ProductionService integration');
  }

  /**
   * Get yarn type by code (alternative lookup)
   */
  async getYarnByCode(code: string): Promise<any> {
    return this.prisma.yarn.findUnique({
      where: { code },
    });
  }

  /**
   * List all available yarn types for a given yarn type ID
   */
  async findLotsByYarnType(yarnTypeId: YarnType): Promise<any[]> {
    return this.prisma.lot.findMany({
      where: { yarnTypeId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Get available inventory quantity for allocation calculation (Phase 1)
   */
  async getAvailableQuantityForYarnType(
    yarnTypeId: YarnType,
    excludeLotId?: string
  ): Promise<number> {
    const lots = await this.prisma.lot.findMany({
      where: {
        yarnTypeId,
        status: 'AVAILABLE',
      },
      include: {
        _count: { select: { transactionsIssued: true } },
      },
    });

    if (excludeLotId) {
      lots = lots.filter(lot => lot.id !== excludeLotId);
    }

    return lots.reduce((sum, lot) => sum + lot.sizeKg, 0);
  }

  /**
   * Get yarn types for a specific production team or order reference (Phase 1)
   */
  async findYarnTypesByProductionTeam(productionTeamId: string): Promise<any[]> {
    // Phase 1 - This would need ProductionService integration to identify 
    // relevant yarn types based on team's orders
    
    return this.prisma.yarn.findMany({
      where: { isActive: true },
    });
  }

  /**
   * Get yarn requirements summary for reporting (Phase 1)
   */
  async getYarnRequirementsSummary(productionOrderId?: string): Promise<any> {
    // Phase 1 - This would query PORequirements linked to ProductionOrder
    
    return {
      totalProductionOrders: 0,
      totalYarnRequiredKg: 0,
      totalAvailableInventoryKg: 0,
      fulfillmentRate: 'N/A',
    };
  }

  /**
   * Validate yarn type for allocation (Phase 1)
   */
  async validateYarnForAllocation(
    requiredYarnType: YarnType,
    availableYarnTypeId?: YarnType
  ): Promise<boolean> {
    // Phase 1 - Yarn type must match exactly
    
    const available = await this.getYarnByType(availableYarnTypeId || requiredYarnType);
    
    return available.yarnTypeId === requiredYarnType;
  }
}
