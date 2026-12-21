import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { DispatchService } from './dispatch.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
  PlantStageType,
  TrimStatus,
} from '@prisma/client';

describe('DispatchService', () => {
  let service: DispatchService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: any = {
      salesOrder: { findFirst: jest.fn(), findMany: jest.fn() },
      dispatchRecord: { create: jest.fn(), findMany: jest.fn() },
      trimItem: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn((fn) => fn(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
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

    service = module.get<DispatchService>(DispatchService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  const baseOrder = (overrides: any = {}) => ({
    id: 'so-1',
    soNumber: '5985',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Suprem', code: 'SUP' },
    design: 'Jacquard Bath',
    orderType: 'EXPORT',
    weave: OrderWeaveType.JACQUARD,
    dyeing: OrderDyeingType.YARN,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: false,
    orderPcs: 300,
    dispatchDate: new Date('2026-12-24'),
    status: PlantOrderStatus.READY,
    buyerClarityOk: true,
    yarnRequirements: [],
    transactions: [],
    beams: [],
    loomAllocations: [],
    stageRows: [
      { stage: PlantStageType.CSP, subStep: 'PACK', inPcs: 300, outPcs: 300, rejectsPcs: 0, wipPcs: 0 },
    ],
    trimItems: [{ id: 't-1', trimItem: 'Label', status: TrimStatus.IN_HOUSE }],
    dispatches: [],
    ...overrides,
  });

  it('blocks dispatch when trims are not IN_HOUSE', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(
      baseOrder({
        trimItems: [{ id: 't-1', trimItem: 'Wash Care', status: TrimStatus.ORDERED }],
      }),
    );

    await expect(
      service.createDispatch({ soNumber: '5985', dispatchedPcs: 100 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks dispatch when buyer clarity is pending', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(
      baseOrder({ buyerClarityOk: false }),
    );

    await expect(
      service.createDispatch({ soNumber: '5985', dispatchedPcs: 100 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents duplicate / over-dispatch exceeding packed balance', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(
      baseOrder({ dispatches: [{ dispatchedPcs: 200 }] }),
    );

    await expect(
      service.createDispatch({ soNumber: '5985', dispatchedPcs: 150 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('dispatches eligible packed pieces cleanly when trims in-house and clarity OK', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(baseOrder());
    prisma.dispatchRecord.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'd-1', ...data }),
    );

    const res = await service.createDispatch({
      soNumber: '5985',
      dispatchedPcs: 300,
      manifestNumber: 'MAN-01',
    });

    expect(res.dispatchedPcs).toBe(300);
    expect(res.soNumber).toBe('5985');
  });
});
