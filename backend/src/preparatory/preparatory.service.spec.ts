import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PreparatoryService } from './preparatory.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import { BeamStatus, BeamType } from '@prisma/client';

describe('PreparatoryService', () => {
  let service: PreparatoryService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: any = {
      salesOrder: { findFirst: jest.fn() },
      beam: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn((fn) => fn(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PreparatoryService,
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

    service = module.get<PreparatoryService>(PreparatoryService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('computes Yarn Used = Length * Ends / (Count * 1693)', () => {
    // 320 * 4200 / (10 * 1693) = 1344000 / 16930 = 79.3857 kg
    const yarnKg = service.calculateYarnConsumedKg(320, 4200, 10);
    expect(yarnKg).toBeCloseTo(79.3857, 4);
  });

  it('converts 2/20 count to effective count 10 and computes 1,000m * 2,000 ends = ~118.13 kg', async () => {
    expect(service.resolveNumericYarnCount('2/20')).toBe(10);
    expect(service.resolveNumericYarnCount('2/20 KW')).toBe(10);

    prisma.salesOrder.findFirst.mockResolvedValue({ id: 'so-1', soNumber: '5992' });
    prisma.beam.findFirst.mockResolvedValue(null);
    prisma.beam.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'b-220', ...data }));

    const beam = await service.create({
      soNumber: '5992',
      beamNumber: 'B-220',
      beamType: BeamType.PILE,
      totalEnds: 2000,
      yarnCount: '2/20',
      lengthMade: 1000,
    });

    expect(beam.yarnCountNum).toBe(10);
    expect(beam.yarnConsumedKg).toBeCloseTo(118.13, 2);
  });

  it('sends direct-warp beams to SIZING_QUEUE by default and blocks loom allocation until READY', async () => {
    prisma.salesOrder.findFirst.mockResolvedValue({ id: 'so-1', soNumber: '5992' });
    prisma.beam.findFirst.mockResolvedValue(null);
    prisma.beam.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'b-1', ...data }));

    const created = await service.create({
      soNumber: '5992',
      beamNumber: 'B-14',
      beamType: BeamType.PILE,
      totalEnds: 4200,
      tapePerPc: 1.6,
      yarnCount: '1/10 KW',
      yarnCountNum: 10,
      lengthMade: 320,
      isDirectWarp: true,
    });

    expect(created.status).toBe(BeamStatus.SIZING_QUEUE);
    expect(created.piecesEquivalent).toBe(200);

    prisma.beam.findUnique.mockResolvedValue(created);
    await expect(service.allocateToLoom('b-1', 'L-7')).rejects.toThrow(BadRequestException);
  });
});
