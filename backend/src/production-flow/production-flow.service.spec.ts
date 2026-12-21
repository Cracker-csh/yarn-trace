import { Test, TestingModule } from '@nestjs/testing';
import { ProductionFlowService } from './production-flow.service';
import { PrismaService } from '../prisma/prisma.service';
import { AppCacheService } from '../common/cache/app-cache.service';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
  PlantOrderStatus,
  PlantStageType,
  TransactionType,
  TrimStatus,
} from '@prisma/client';

describe('ProductionFlowService', () => {
  let service: ProductionFlowService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductionFlowService,
        {
          provide: PrismaService,
          useValue: {
            salesOrder: { findMany: jest.fn(), findFirst: jest.fn() },
          },
        },
        {
          provide: AppCacheService,
          useValue: {
            getOrSet: jest.fn((_k, fn) => fn()),
            delPattern: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ProductionFlowService>(ProductionFlowService);
  });

  const baseOrder = {
    id: 'so-1',
    soNumber: '5992',
    buyerPo: 'PO-5992',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Mafatlal', code: 'MAF' },
    design: 'Royal Terry Bath',
    orderType: 'EXPORT',
    weave: OrderWeaveType.DOBBY,
    dyeing: OrderDyeingType.FABRIC,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: false,
    orderPcs: 1000,
    dispatchDate: new Date('2026-12-31'),
    status: PlantOrderStatus.LIVE,
    buyerClarityOk: true,
    yarnRequirements: [{ requiredKg: 500, issuedKg: 250, isActive: true, isArchived: false }],
    transactions: [{ type: TransactionType.ISSUED, kilos: 250 }],
    beams: [
      { beamType: 'PILE', piecesEquivalent: 1000 },
      { beamType: 'GROUND', piecesEquivalent: 1000 },
    ],
    loomAllocations: [
      {
        monActualPcs: 400,
        tueActualPcs: 400,
        wedActualPcs: 0,
        thuActualPcs: 0,
        friActualPcs: 0,
        satActualPcs: 0,
        sunActualPcs: 0,
      },
    ],
    stageRows: [
      { stage: PlantStageType.GREY_FOLDING, subStep: null, inPcs: 800, outPcs: 750, rejectsPcs: 10, wipPcs: 40 },
      { stage: PlantStageType.DYEING, subStep: null, inPcs: 750, outPcs: 600, rejectsPcs: 5, wipPcs: 145 },
    ],
    trimItems: [{ status: TrimStatus.IN_HOUSE, trimItem: 'Wash Label' }],
    dispatches: [],
  };

  it('marks Sheared stage as N/A when finish is NON_VELOUR', () => {
    const flow = service.computeOrderFlow(baseOrder);

    expect(flow.stages.sheared.applicable).toBe(false);
    expect(flow.stages.sheared.status).toBe('N/A');
    expect(flow.stages.sheared.displayValue).toBe('N/A');
    expect(flow.currentStage).toBe('Dyeing');
    expect(flow.balancePcs).toBe(1000);
    expect(flow.flowCheck.hasWarning).toBe(false);
    expect(flow.rolledUpStatus).toBe(PlantOrderStatus.RUNNING);
  });

  it('enables Sheared stage when finish is VELOUR', () => {
    const flow = service.computeOrderFlow({
      ...baseOrder,
      finish: OrderFinishType.VELOUR,
      stageRows: [
        ...baseOrder.stageRows,
        { stage: PlantStageType.SHEARING, subStep: null, inPcs: 500, outPcs: 450, rejectsPcs: 0, wipPcs: 50 },
      ],
    });

    expect(flow.stages.sheared.applicable).toBe(true);
    expect(flow.stages.sheared.completed).toBe(450);
    expect(flow.stages.sheared.displayValue).toBe('45%');
    expect(flow.currentStage).toBe('Shearing');
  });

  it('flags Flow Check warning when Woven exceeds Beamed or stage exceeds feeding stage', () => {
    const flow = service.computeOrderFlow({
      ...baseOrder,
      beams: [{ beamType: 'PILE', piecesEquivalent: 500 }],
      loomAllocations: [
        {
          monActualPcs: 700,
          tueActualPcs: 0,
          wedActualPcs: 0,
          thuActualPcs: 0,
          friActualPcs: 0,
          satActualPcs: 0,
          sunActualPcs: 0,
        },
      ],
    });

    expect(flow.flowCheck.hasWarning).toBe(true);
    expect(flow.flowCheck.warnings.some((w) => w.includes('Woven (700) exceeds Beamed (500)'))).toBe(true);
  });

  it('rolls up status to READY when CSP >= Order, trims IN_HOUSE, and clarity OK, and DISPATCHED when dispatched', () => {
    const readyFlow = service.computeOrderFlow({
      ...baseOrder,
      beams: [
        { beamType: 'PILE', piecesEquivalent: 1000 },
        { beamType: 'GROUND', piecesEquivalent: 1000 },
      ],
      loomAllocations: [
        { monActualPcs: 1000, tueActualPcs: 0, wedActualPcs: 0, thuActualPcs: 0, friActualPcs: 0, satActualPcs: 0, sunActualPcs: 0 },
      ],
      stageRows: [
        { stage: PlantStageType.GREY_FOLDING, subStep: null, inPcs: 1000, outPcs: 1000, rejectsPcs: 0, wipPcs: 0 },
        { stage: PlantStageType.DYEING, subStep: null, inPcs: 1000, outPcs: 1000, rejectsPcs: 0, wipPcs: 0 },
        { stage: PlantStageType.CSP, subStep: 'PACK', inPcs: 1000, outPcs: 1000, rejectsPcs: 0, wipPcs: 0 },
      ],
    });

    expect(readyFlow.rolledUpStatus).toBe(PlantOrderStatus.READY);

    const dispatchedFlow = service.computeOrderFlow({
      ...baseOrder,
      dispatches: [{ dispatchedPcs: 1000 }],
    });
    expect(dispatchedFlow.balancePcs).toBe(0);
    expect(dispatchedFlow.rolledUpStatus).toBe(PlantOrderStatus.DISPATCHED);
  });

  it('marks status BLOCKED when buyer clarity is false or trim is PENDING', () => {
    const blockedFlow = service.computeOrderFlow({
      ...baseOrder,
      trimItems: [{ status: TrimStatus.PENDING, trimItem: 'Hang Tag' }],
    });
    expect(blockedFlow.rolledUpStatus).toBe(PlantOrderStatus.BLOCKED);
    expect(blockedFlow.blocker).toBe('Trims Pending');
  });
});
