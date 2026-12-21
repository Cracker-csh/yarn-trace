import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { ProductionFlowService } from '../production-flow/production-flow.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
} from '@prisma/client';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: any = {
      salesOrder: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      party: { findUnique: jest.fn() },
      product: { findUnique: jest.fn() },
      salesOrderSizeLine: { createMany: jest.fn(), deleteMany: jest.fn() },
      pORequirement: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      auditLog: { create: jest.fn(), findMany: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn((fn) => fn(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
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

    service = module.get<OrdersService>(OrdersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('throws ConflictException when creating duplicate SO number', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue({ id: 'existing', soNumber: '5992' });

    await expect(
      service.create({
        soNumber: '5992',
        customerId: 'cust-1',
        design: 'Towel',
        orderPcs: 500,
        dispatchDate: '2026-12-31',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when customer is not in Party Master', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue(null);
    prisma.party.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        soNumber: '6010',
        customerId: 'missing-party',
        design: 'Towel',
        orderPcs: 500,
        dispatchDate: '2026-12-31',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('resolves routing from orderType preset and creates SO-linked yarn requirement', async () => {
    prisma.salesOrder.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'so-new',
        soNumber: '6011',
        buyerPo: 'PO-6011',
        customerId: 'cust-1',
        customer: { id: 'cust-1', name: 'Mafatlal', code: 'MAF' },
        product: null,
        design: 'Jacquard Bath',
        orderType: 'JACQ_YARN_VELOUR',
        weave: OrderWeaveType.JACQUARD,
        dyeing: OrderDyeingType.YARN,
        finish: OrderFinishType.VELOUR,
        jobWork: false,
        orderPcs: 1200,
        dispatchDate: new Date('2026-12-31'),
        orderValue: null,
        status: PlantOrderStatus.LIVE,
        buyerClarityOk: true,
        sizeLines: [],
        yarnRequirements: [],
        transactions: [],
        beams: [],
        loomAllocations: [],
        stageRows: [],
        trimItems: [],
        dispatches: [],
      });
    prisma.party.findUnique.mockResolvedValue({ id: 'cust-1', name: 'Mafatlal', code: 'MAF' });
    prisma.salesOrder.create.mockResolvedValue({
      id: 'so-new',
      soNumber: '6011',
      buyerPo: 'PO-6011',
      design: 'Jacquard Bath',
      orderPcs: 1200,
      dispatchDate: new Date('2026-12-31'),
    });
    prisma.auditLog.findMany.mockResolvedValue([]);

    const result = await service.create(
      {
        soNumber: '6011',
        buyerPo: 'PO-6011',
        customerId: 'cust-1',
        design: 'Jacquard Bath',
        orderType: 'JACQ_YARN_VELOUR',
        orderPcs: 1200,
        dispatchDate: '2026-12-31',
        yarnRequirements: [{ yarnCount: '1/10 KW', purpose: 'PILE', requiredKg: 400 }],
      },
      'user-1',
    );

    expect(prisma.salesOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          weave: OrderWeaveType.JACQUARD,
          dyeing: OrderDyeingType.YARN,
          finish: OrderFinishType.VELOUR,
        }),
      }),
    );
    expect(prisma.pORequirement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          salesOrderId: 'so-new',
          soNumber: '6011',
          yarnCount: '1/10 KW',
          purpose: 'PILE',
          requiredKg: 400,
        }),
      }),
    );
    expect(result.soNumber).toBe('6011');
    expect(result.balancePcs).toBe(1200);
    expect(result.currentStage).toBe('Order Live');
    expect(result.blocker).toBe('Packing Pending');
  });
});
