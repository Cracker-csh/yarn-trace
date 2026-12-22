import { Test, TestingModule } from '@nestjs/testing';
import { PlantRollupService } from './plant-rollup.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
} from '@prisma/client';

describe('PlantRollupService', () => {
  let service: PlantRollupService;
  let prisma: any;
  let flowService: ProductionFlowService;

  beforeEach(async () => {
    const mockPrisma: any = {
      pORequirement: { findMany: jest.fn() },
      lot: { findMany: jest.fn() },
      salesOrder: { findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlantRollupService,
        ProductionFlowService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: AppCacheService,
          useValue: {
            getOrSet: jest.fn((_k, fn) => fn()),
            delPattern: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PlantRollupService>(PlantRollupService);
    prisma = module.get<PrismaService>(PrismaService);
    flowService = module.get<ProductionFlowService>(ProductionFlowService);
  });

  it('computes Net to Procure = Outstanding Required - Available Stock (covering negative/zero)', async () => {
    prisma.pORequirement.findMany.mockResolvedValue([
      {
        yarnCount: '2/20 KW',
        requiredKg: 4200,
        issuedKg: 0,
        soNumber: '5992',
      },
      {
        yarnCount: '1/16 OE',
        requiredKg: 12500,
        issuedKg: 0,
        soNumber: '5985',
      },
    ]);
    prisma.lot.findMany.mockResolvedValue([
      { yarnCount: '2/20 KW', currentWeightKg: 8368 },
      { yarnCount: '1/16 OE', currentWeightKg: 9280 },
    ]);

    const res = await service.getNetToProcure();
    const row220 = res.rows.find((r) => r.yarnCount === '2/20 KW');
    const row116 = res.rows.find((r) => r.yarnCount === '1/16 OE');

    expect(row220?.isCovered).toBe(true);
    expect(row220?.netToProcureKg).toBe(0);
    expect(row116?.isCovered).toBe(false);
    expect(row116?.netToProcureKg).toBe(3220);
    expect(res.summary.shortCounts).toBe(1);
    expect(res.summary.coveredCounts).toBe(1);
  });

  it('computes Days Late = Today - Dispatch Date for unfinished orders only', async () => {
    jest.spyOn(flowService, 'getProductionFlow').mockResolvedValue({
      rows: [
        {
          id: '1',
          soNumber: '6002',
          buyerPo: 'PO-6002',
          customerId: 'c1',
          customerName: 'MD Decor',
          customerCode: 'MDD',
          design: 'Bath',
          orderType: 'EXPORT',
          weave: OrderWeaveType.DOBBY,
          dyeing: OrderDyeingType.FABRIC,
          finish: OrderFinishType.NON_VELOUR,
          jobWork: false,
          orderPcs: 500,
          dispatchDate: new Date('2026-12-15T00:00:00.000Z'),
          orderValue: 120000,
          buyerClarityOk: false,
          delayCause: null,
          rolledUpStatus: PlantOrderStatus.BLOCKED,
          balancePcs: 500,
          currentStage: 'Beaming',
          flowCheck: { hasWarning: false, warnings: [] },
          blocker: 'Buyer Clarification Pending',
          stages: {} as any,
          metrics: {} as any,
        },
      ],
      summary: {} as any,
    });

    const delays = await service.getManagementDelays(
      new Date('2026-12-22T10:00:00.000Z'),
    );

    expect(delays.summary.lateCount).toBe(1);
    expect(delays.orders[0].daysLate).toBe(7);
    expect(delays.orders[0].delayLabel).toBe('+7');
    expect(delays.summary.totalValueAtRisk).toBe(120000);
  });

  it('computes Buyer-PO DPR cspPackedPcs from PACK subStep only and null shearing for NON_VELOUR', async () => {
    prisma.salesOrder.findMany.mockResolvedValue([
      {
        id: 'so-1',
        soNumber: '6050',
        buyerPo: 'PO-6050',
        customerId: 'c1',
        customer: { id: 'c1', name: 'Mafatlal', code: 'MAF' },
        design: 'Dobby Plain',
        orderType: 'STANDARD',
        weave: OrderWeaveType.DOBBY,
        dyeing: OrderDyeingType.FABRIC,
        finish: OrderFinishType.NON_VELOUR,
        jobWork: false,
        orderPcs: 500,
        dispatchDate: new Date('2026-12-30'),
        orderValue: null,
        status: PlantOrderStatus.RUNNING,
        buyerClarityOk: true,
        yarnRequirements: [],
        transactions: [],
        beams: [],
        loomAllocations: [],
        stageRows: [
          { stage: 'CSP', subStep: 'CUT', date: new Date('2026-12-22'), inPcs: 300, outPcs: 300, rejectsPcs: 0, wipPcs: 0 },
          { stage: 'CSP', subStep: 'STITCH', date: new Date('2026-12-22'), inPcs: 300, outPcs: 290, rejectsPcs: 10, wipPcs: 0 },
          { stage: 'CSP', subStep: 'PACK', date: new Date('2026-12-22'), inPcs: 290, outPcs: 280, rejectsPcs: 10, wipPcs: 0 },
        ],
        trimItems: [],
        dispatches: [],
      },
    ]);

    const dpr = await service.getDprReport();
    expect(dpr.rows[0].cspPackedPcs).toBe(280);
    expect(dpr.rows[0].shearedOutPcs).toBeNull();
  });

  it('classifies ON_TIME (>5d), AT_RISK (<=5d), and LATE (>0d overdue) and groups by stuck stage & cause', async () => {
    jest.spyOn(flowService, 'getProductionFlow').mockResolvedValue({
      rows: [
        {
          id: 'on-time',
          soNumber: '6101',
          buyerPo: 'PO-1',
          customerId: 'c1',
          customerName: 'A',
          customerCode: 'A',
          design: 'D1',
          orderType: 'STANDARD',
          weave: OrderWeaveType.DOBBY,
          dyeing: OrderDyeingType.FABRIC,
          finish: OrderFinishType.NON_VELOUR,
          jobWork: false,
          orderPcs: 100,
          dispatchDate: new Date('2026-12-30T00:00:00.000Z'), // -8d from Dec 22 -> ON_TIME
          orderValue: 50000,
          buyerClarityOk: true,
          delayCause: null,
          rolledUpStatus: PlantOrderStatus.RUNNING,
          balancePcs: 100,
          currentStage: 'Weaving',
          flowCheck: { hasWarning: false, warnings: [] },
          blocker: null,
          stages: {} as any,
          metrics: {} as any,
        },
        {
          id: 'at-risk',
          soNumber: '6102',
          buyerPo: 'PO-2',
          customerId: 'c1',
          customerName: 'B',
          customerCode: 'B',
          design: 'D2',
          orderType: 'STANDARD',
          weave: OrderWeaveType.DOBBY,
          dyeing: OrderDyeingType.FABRIC,
          finish: OrderFinishType.NON_VELOUR,
          jobWork: false,
          orderPcs: 200,
          dispatchDate: new Date('2026-12-26T00:00:00.000Z'), // -4d from Dec 22 -> AT_RISK (within 5 days)
          orderValue: 80000,
          buyerClarityOk: true,
          delayCause: 'Trims Pending',
          rolledUpStatus: PlantOrderStatus.BLOCKED,
          balancePcs: 200,
          currentStage: 'CSP',
          flowCheck: { hasWarning: false, warnings: [] },
          blocker: 'Trims Pending',
          stages: {} as any,
          metrics: {} as any,
        },
        {
          id: 'dispatched-done',
          soNumber: '6103',
          buyerPo: 'PO-3',
          customerId: 'c1',
          customerName: 'C',
          customerCode: 'C',
          design: 'D3',
          orderType: 'STANDARD',
          weave: OrderWeaveType.DOBBY,
          dyeing: OrderDyeingType.FABRIC,
          finish: OrderFinishType.NON_VELOUR,
          jobWork: false,
          orderPcs: 100,
          dispatchDate: new Date('2026-12-10T00:00:00.000Z'), // Finished -> excluded
          orderValue: 99000,
          buyerClarityOk: true,
          delayCause: null,
          rolledUpStatus: PlantOrderStatus.DISPATCHED,
          balancePcs: 0,
          currentStage: 'Dispatched',
          flowCheck: { hasWarning: false, warnings: [] },
          blocker: null,
          stages: {} as any,
          metrics: {} as any,
        },
      ],
      summary: {} as any,
    });

    const delays = await service.getManagementDelays(new Date('2026-12-22T10:00:00.000Z'));

    expect(delays.summary.totalActiveOrders).toBe(2);
    expect(delays.summary.onTimeCount).toBe(1);
    expect(delays.summary.atRiskCount).toBe(1);
    expect(delays.summary.lateCount).toBe(0);
    expect(delays.summary.totalValueAtRisk).toBe(80000);
    expect(delays.byStage).toEqual([{ stage: 'CSP', count: 1 }]);
    expect(delays.byCause).toEqual([{ cause: 'Trims Pending', count: 1 }]);
  });
});
