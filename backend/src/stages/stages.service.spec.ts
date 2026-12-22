import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { StagesService } from './stages.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import {
  DyeingRouteType,
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
  PlantStageType,
} from '@prisma/client';

describe('StagesService', () => {
  let service: StagesService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: any = {
      salesOrder: { findFirst: jest.fn() },
      stageRow: { create: jest.fn(), findMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn((fn) => fn(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StagesService,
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

    service = module.get<StagesService>(StagesService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  const makeOrder = (overrides: any = {}) => ({
    id: 'so-1',
    soNumber: '5992',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Mafatlal', code: 'MAF' },
    design: 'Terry',
    orderType: 'EXPORT',
    weave: OrderWeaveType.DOBBY,
    dyeing: OrderDyeingType.FABRIC,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: false,
    orderPcs: 1000,
    dispatchDate: new Date('2026-12-31'),
    status: PlantOrderStatus.RUNNING,
    buyerClarityOk: true,
    yarnRequirements: [],
    transactions: [],
    beams: [],
    loomAllocations: [
      { monActualPcs: 600, tueActualPcs: 0, wedActualPcs: 0, thuActualPcs: 0, friActualPcs: 0, satActualPcs: 0, sunActualPcs: 0 },
    ],
    stageRows: [],
    trimItems: [],
    dispatches: [],
    ...overrides,
  });

  it('rejects Shearing stage entry on NON_VELOUR order', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(makeOrder());
    await expect(
      service.create({
        soNumber: '5992',
        stage: PlantStageType.SHEARING,
        inPcs: 100,
        outPcs: 100,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects stage input exceeding prior feeding stage output', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(makeOrder());
    await expect(
      service.create({
        soNumber: '5992',
        stage: PlantStageType.GREY_FOLDING,
        inPcs: 700, // Woven is 600
        outPcs: 600,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects negative WIP when Out + Rejects > Opening + In', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(makeOrder());
    await expect(
      service.create({
        soNumber: '5992',
        stage: PlantStageType.GREY_FOLDING,
        inPcs: 400,
        outPcs: 390,
        rejectsPcs: 20, // 410 > 400
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes WIP = Opening + In - Out - Rejects and preserves Dyeing route', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(
      makeOrder({
        stageRows: [
          { stage: PlantStageType.GREY_FOLDING, subStep: null, inPcs: 600, outPcs: 500, rejectsPcs: 0, wipPcs: 100 },
        ],
      }),
    );
    prisma.stageRow.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'sr-1', ...data }));

    const res = await service.create({
      soNumber: '5992',
      stage: PlantStageType.DYEING,
      route: DyeingRouteType.FABRIC,
      lotShade: 'D-221',
      inPcs: 450,
      outPcs: 300,
      rejectsPcs: 10,
    });

    expect(res.wipPcs).toBe(140);
    expect(res.route).toBe(DyeingRouteType.FABRIC);
  });

  it('verifies exact WIP compliance scenario: 0 + 4,600 - 2,760 - 31 = 1,809 pieces', async () => {
    expect(service.computeWip(0, 4600, 2760, 31)).toBe(1809);

    prisma.salesOrder.findFirst.mockResolvedValue(
      makeOrder({
        orderPcs: 5000,
        loomAllocations: [
          { monActualPcs: 4600, tueActualPcs: 0, wedActualPcs: 0, thuActualPcs: 0, friActualPcs: 0, satActualPcs: 0, sunActualPcs: 0 },
        ],
      }),
    );
    prisma.stageRow.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'sr-wip', ...data }));

    const row = await service.create({
      soNumber: '5992',
      stage: PlantStageType.GREY_FOLDING,
      inPcs: 4600,
      outPcs: 2760,
      rejectsPcs: 31,
    });

    expect(row.openingPcs).toBe(0);
    expect(row.wipPcs).toBe(1809);
  });
});
