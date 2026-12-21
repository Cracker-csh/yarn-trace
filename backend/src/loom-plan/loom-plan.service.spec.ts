import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { LoomPlanService } from './loom-plan.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { BeamStatus } from '@prisma/client';

describe('LoomPlanService', () => {
  let service: LoomPlanService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: any = {
      salesOrder: { findFirst: jest.fn() },
      beam: { findUnique: jest.fn(), update: jest.fn() },
      loomAllocation: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn((fn) => fn(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoomPlanService,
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

    service = module.get<LoomPlanService>(LoomPlanService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('computes Efficiency % = Actual / Plan at 60% * 100', () => {
    // 260 actual / 448 plan@60% * 100 = 58.04%
    expect(service.computeEfficiencyPct(260, 448)).toBe(58.04);
  });

  it('blocks loom allocation when no READY beam exists for the Sales Order', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue({
      id: 'so-1',
      soNumber: '6002',
      design: 'Bath Towel',
      beams: [{ id: 'b-1', beamNumber: 'B-15', status: BeamStatus.SIZING_QUEUE }],
      yarnRequirements: [],
      transactions: [],
    });

    await expect(
      service.create({
        loomNumber: 'L-12',
        weekStart: '2026-12-22',
        soNumber: '6002',
        monPlanPcs: 200,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
