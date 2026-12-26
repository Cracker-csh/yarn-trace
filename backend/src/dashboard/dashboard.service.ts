import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { TransactionType } from '@prisma/client';

export interface DashboardOverviewResponse {
  totalStockKg: number;
  totalStockBags: number;
  receivedKg: number;
  receivedBags: number;
  receivedLotsCount: number;
  issuedKg: number;
  issuedBags: number;
  productionTeamKg: number;
  consumedKg: number;
  pendingPurchaseOrders: number;
  pendingRequirementsCount: number;
  finalOutputKg: number;
  activeLotsCount: number;
  totalPartiesCount: number;
  liveLots: Array<{
    id: string;
    lotNumber: string;
    count: string;
    party: { id: string; name: string; code: string } | null;
    currentWeightKg: number;
    currentBags: number;
    status: string;
    lastMovementDate: string;
    lastMovementType: string;
  }>;
  recentMovements: Array<{
    id: string;
    transactionNumber: string;
    type: string;
    transactionDate: string;
    yarnCount: string;
    partyName: string | null;
    lotNumber: string;
    kilos: number;
    bags: number;
    createdByName: string;
    createdByEmail: string | null;
  }>;
}

import { AppCacheService } from '../common/cache/app-cache.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly cacheService: AppCacheService,
  ) {}

  private async runWithPoolRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: any) {
      const message = String(error?.message || '');
      const isTransientPoolError =
        error?.code === 'P1001' ||
        error?.code === 'P1017' ||
        message.includes("Can't reach database server") ||
        message.includes('Server has closed the connection');

      if (!isTransientPoolError) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 350));
      return operation();
    }
  }

  async getOverview(): Promise<DashboardOverviewResponse> {
    return this.cacheService.getOrSet(
      'dashboard:overview',
      async () =>
        this.runWithPoolRetry(async () => {
          const stockSummary = await this.inventoryService.getStockSummary();

          // Small batches of 2 concurrent queries max to avoid Supabase pooler saturation on cold boot
          const [receivedAgg, issuedAgg] = await Promise.all([
            this.prisma.transaction.aggregate({
              where: { type: TransactionType.RECEIVED },
              _sum: { kilos: true, bags: true },
              _count: { id: true },
            }),
            this.prisma.transaction.aggregate({
              where: { type: TransactionType.ISSUED },
              _sum: { kilos: true, bags: true },
              _count: { id: true },
            }),
          ]);

          const [poRequirements, lots] = await Promise.all([
            this.prisma.pORequirement.findMany({
              select: {
                id: true,
                requiredKg: true,
                issuedKg: true,
                poNumber: true,
                purchaseOrderId: true,
                purchaseOrder: {
                  select: {
                    status: true,
                    poNumber: true,
                  },
                },
              },
            }),
            this.prisma.lot.findMany({
              take: 25,
              orderBy: { updatedAt: 'desc' },
              select: {
                id: true,
                lotNumber: true,
                yarnCount: true,
                currentWeightKg: true,
                currentBags: true,
                status: true,
                receivedDate: true,
                supplier: {
                  select: {
                    id: true,
                    name: true,
                    code: true,
                  },
                },
                transactions: {
                  take: 1,
                  orderBy: { transactionDate: 'desc' },
                  select: {
                    type: true,
                    transactionDate: true,
                    transactionNumber: true,
                  },
                },
              },
            }),
          ]);

          const [allocationsAgg, consumptionAgg] = await Promise.all([
            this.prisma.yarnAllocation.aggregate({
              _sum: { allocatedKg: true, bags: true },
            }),
            this.prisma.consumptionRecord.aggregate({
              where: { isCorrected: false },
              _sum: { consumedKg: true, wasteKg: true, bags: true },
            }),
          ]);

          const [returnsAgg, outputsAgg] = await Promise.all([
            this.prisma.productionReturn.aggregate({
              _sum: { returnedKg: true, returnedBags: true },
            }),
            this.prisma.productionOutput.aggregate({
              _sum: { outputQuantityKg: true },
            }),
          ]);

          const recentTransactions = await this.prisma.transaction.findMany({
            take: 10,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              transactionNumber: true,
              type: true,
              transactionDate: true,
              yarnCount: true,
              kilos: true,
              bags: true,
              party: {
                select: {
                  name: true,
                },
              },
              lot: {
                select: {
                  lotNumber: true,
                  yarnCount: true,
                },
              },
              createdBy: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
            },
          });

    // Calculate Pending POs
    let pendingRequirementsCount = 0;
    const pendingPoIds = new Set<string>();

    for (const req of poRequirements) {
      const reqKg = Number(req.requiredKg);
      const issKg = Number(req.issuedKg);
      if (issKg < reqKg) {
        // Requirement is PENDING or PARTIAL
        if (
          !req.purchaseOrder ||
          (req.purchaseOrder.status !== 'FULFILLED' &&
            req.purchaseOrder.status !== 'CANCELLED')
        ) {
          pendingRequirementsCount++;
          if (req.purchaseOrderId) {
            pendingPoIds.add(req.purchaseOrderId);
          } else if (req.poNumber) {
            pendingPoIds.add(req.poNumber);
          }
        }
      }
    }

    // Compute Production Metrics
    const totalAllocatedKg = Number(allocationsAgg._sum.allocatedKg || 0);
    const totalConsumedKg = Number(consumptionAgg._sum.consumedKg || 0);
    const totalWasteKg = Number(consumptionAgg._sum.wasteKg || 0);
    const totalReturnedKg = Number(returnsAgg._sum.returnedKg || 0);
    const productionTeamKg = Math.max(0, totalAllocatedKg - totalConsumedKg - totalWasteKg - totalReturnedKg);
    const finalOutputKg = Number(outputsAgg._sum.outputQuantityKg || 0);

    // Format Live Lots
    const liveLots = lots.map((lot) => {
      const lastTx = lot.transactions && lot.transactions.length > 0 ? lot.transactions[0] : null;
      return {
        id: lot.id,
        lotNumber: lot.lotNumber,
        count: lot.yarnCount || '1/10 KW',
        party: lot.supplier
          ? {
              id: lot.supplier.id,
              name: lot.supplier.name,
              code: lot.supplier.code,
            }
          : null,
        currentWeightKg: Number(lot.currentWeightKg.toFixed(4)),
        currentBags: lot.currentBags,
        status: lot.status,
        lastMovementDate: lastTx
          ? lastTx.transactionDate.toISOString()
          : lot.receivedDate.toISOString(),
        lastMovementType: lastTx ? lastTx.type : 'OPENING',
      };
    });

    // Format Recent Movements
    const recentMovements = recentTransactions.map((tx) => ({
      id: tx.id,
      transactionNumber: tx.transactionNumber,
      type: tx.type,
      transactionDate: tx.transactionDate.toISOString(),
      yarnCount: tx.yarnCount || tx.lot?.yarnCount || '—',
      partyName: tx.party?.name || null,
      lotNumber: tx.lot?.lotNumber || '—',
      kilos: Number(tx.kilos.toFixed(4)),
      bags: tx.bags,
      createdByName: tx.createdBy
        ? `${tx.createdBy.firstName} ${tx.createdBy.lastName}`.trim()
        : 'System',
      createdByEmail: tx.createdBy?.email || null,
    }));

    const result: DashboardOverviewResponse = {
      totalStockKg: stockSummary.totalWeightKg,
      totalStockBags: stockSummary.totalBags,
      receivedKg: Number((Number(receivedAgg._sum.kilos || 0)).toFixed(4)),
      receivedBags: receivedAgg._sum.bags || 0,
      receivedLotsCount: receivedAgg._count.id || 0,
      issuedKg: Number((Number(issuedAgg._sum.kilos || 0)).toFixed(4)),
      issuedBags: issuedAgg._sum.bags || 0,
      productionTeamKg: Number(productionTeamKg.toFixed(4)),
      consumedKg: Number(totalConsumedKg.toFixed(4)),
      pendingPurchaseOrders: pendingPoIds.size,
      pendingRequirementsCount,
      finalOutputKg: Number(finalOutputKg.toFixed(4)),
      activeLotsCount: stockSummary.activeLotsCount,
      totalPartiesCount: stockSummary.totalParties,
      liveLots,
      recentMovements,
    };

    return result;
        }),
      300,
    );
  }
}
