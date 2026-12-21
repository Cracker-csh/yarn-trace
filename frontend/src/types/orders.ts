export type OrderWeaveType = 'DOBBY' | 'JACQUARD';
export type OrderDyeingType = 'FABRIC' | 'YARN';
export type OrderFinishType = 'VELOUR' | 'NON_VELOUR';
export type PlantOrderStatus =
  | 'LIVE'
  | 'RUNNING'
  | 'READY'
  | 'BLOCKED'
  | 'DISPATCHED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface RoutingPreset {
  code: string;
  label: string;
  weave: OrderWeaveType;
  dyeing: OrderDyeingType;
  finish: OrderFinishType;
  jobWork: boolean;
}

export interface OrderSizeLine {
  id?: string;
  size: string;
  gsm?: number | null;
  weightPerPcG?: number | null;
  pcs: number;
  remarks?: string | null;
}

export interface OrderYarnRequirement {
  id: string;
  salesOrderId: string | null;
  soNumber: string | null;
  purchaseOrderId: string | null;
  poNumber: string | null;
  yarnCount: string | null;
  purpose: string | null;
  quality: string | null;
  size: string | null;
  useFor: string | null;
  pcs: number | null;
  requiredKg: number;
  issuedKg: number;
  ceiling103Kg: number;
  remainingKg: number;
  fulfillmentPct: number;
  status: 'PENDING' | 'PARTIAL' | 'COMPLETED';
  notes: string | null;
  transactions?: Array<{
    id: string;
    transactionNumber: string;
    transactionDate: string;
    lotNumber: string | null;
    kilos: number;
    bags: number;
    createdByName: string | null;
  }>;
}

export interface SpineStageMetric {
  key:
    | 'yarn'
    | 'beam'
    | 'woven'
    | 'greyFold'
    | 'dyed'
    | 'sheared'
    | 'csp'
    | 'dispatched';
  label: string;
  applicable: boolean;
  unit: 'KG' | 'PCS';
  completed: number;
  target: number;
  pct: number;
  status: 'DONE' | 'IN_PROGRESS' | 'PENDING' | 'N/A';
  displayValue: string;
}

export interface ComputedOrderFlow {
  id: string;
  soNumber: string;
  buyerPo: string | null;
  customerId: string;
  customerName: string;
  customerCode: string;
  design: string;
  orderType: string;
  weave: OrderWeaveType;
  dyeing: OrderDyeingType;
  finish: OrderFinishType;
  jobWork: boolean;
  orderPcs: number;
  dispatchDate: string;
  orderValue: number | null;
  buyerClarityOk: boolean;
  delayCause: string | null;
  rolledUpStatus: PlantOrderStatus;
  balancePcs: number;
  currentStage: string;
  flowCheck: {
    hasWarning: boolean;
    warnings: string[];
  };
  blocker: string | null;
  stages: {
    yarn: SpineStageMetric;
    beam: SpineStageMetric;
    woven: SpineStageMetric;
    greyFold: SpineStageMetric;
    dyed: SpineStageMetric;
    sheared: SpineStageMetric;
    csp: SpineStageMetric;
    dispatched: SpineStageMetric;
  };
  metrics: {
    yarnRequiredKg: number;
    yarnIssuedKg: number;
    beamedPcs: number;
    pileBeamedPcs: number;
    groundBeamedPcs: number;
    wovenPcs: number;
    greyFoldedPcs: number;
    dyedPcs: number;
    shearedPcs: number;
    cspCutPcs: number;
    cspStitchPcs: number;
    cspPackedPcs: number;
    dispatchedPcs: number;
    totalRejectsPcs: number;
  };
}

export interface SalesOrderSummaryItem {
  id: string;
  soNumber: string;
  buyerPo: string | null;
  customerId: string;
  customer: { id: string; name: string; code: string };
  productId: string | null;
  product?: { id: string; productCode: string; name: string } | null;
  design: string;
  orderType: string;
  weave: OrderWeaveType;
  dyeing: OrderDyeingType;
  finish: OrderFinishType;
  jobWork: boolean;
  orderPcs: number;
  dispatchDate: string;
  orderValue: number | null;
  buyerClarityOk: boolean;
  delayCause: string | null;
  status: PlantOrderStatus;
  currentStage: string;
  balancePcs: number;
  blocker: string | null;
  flowCheck: {
    hasWarning: boolean;
    warnings: string[];
  };
  metrics: ComputedOrderFlow['metrics'];
}

export interface OrdersListSummary {
  live: number;
  running: number;
  ready: number;
  blocked: number;
  dispatched: number;
}

export interface SalesOrderDetail extends SalesOrderSummaryItem {
  jobWorkNotes?: string | null;
  clarityNotes?: string | null;
  remarks?: string | null;
  sizeLines: OrderSizeLine[];
  yarnRequirements: OrderYarnRequirement[];
  flow: ComputedOrderFlow;
  beams: any[];
  loomAllocations: any[];
  stageRows: any[];
  trimItems: any[];
  dispatches: any[];
  activityHistory: Array<{
    id: string;
    action: string;
    module: string;
    timestamp: string;
    oldValue?: any;
    newValue?: any;
    user?: { firstName: string; lastName: string; email: string } | null;
  }>;
}
