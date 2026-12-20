# Task 4: Yarn Requirement & Procurement - Gap Analysis Report

## Executive Summary

This report documents the gap analysis for implementing **Yarn Requirement & Procurement** functionality in YarnTrace. The assessment identifies that current implementation lacks critical allocation, procurement ordering, and inventory management logic. Key gaps prevent automatic yarn requirement fulfillment from production orders into purchase orders.

---

## 1. Current Implementation State

### 1.1 Database Schema (Prisma)
The following models exist and are ready for reuse:

| Model | Purpose | Readiness |
|-------|---------|-----------|
| `PurchaseOrder` | Store procurement transactions | ✅ Exists |
| `PORequirement` | Link purchase orders to yarn requirements | ✅ Exists |
| `Party` | Supplier/vendor management | ✅ Exists (basic CRUD) |
| `Lot` | Track production inventory lots | ✅ Exists |
| `Transaction` | Inventory transaction records | ✅ Exists |
| `StockBalance` | Current stock levels | ✅ Exists |

**Yarn Types Supported:** GREY, DYED, COMBED, CARDED, OPEN_END, COMPACT, BLENDED, SYNTHETIC

### 1.2 Existing Services

#### **PartiesService** (`parties.service.ts`)
**What it does:**
- ✅ CRUD operations for suppliers (create, read, update)
- ✅ Basic party information management (code, name, GST number, contact info)
- ✅ Party deactivation
- ✅ Caching mechanism for performance

**Gaps for Yarn Procurement:**
- ❌ No supplier selection logic or supplier preferences
- ❌ No procurement history tracking per supplier
- ❌ No lead time information management
- ❌ No minimum/maximum order quantity rules

#### **YarnService** (`yarn.service.ts`)
**What it does:**
- ✅ Find all active yarn types with lot count
- ❌ **No allocation logic** - Cannot distribute yarn requirements to stock lots
- ❌ **No procurement calculation** - Cannot determine purchase quantities
- ❌ **No priority-based processing** - Cannot prioritize urgent requirements

**Critical Gap:** YarnService exists but only provides read operations. Zero allocation, processing, or procurement logic.

#### **SalesOrdersService** (`sales-orders.service.ts`)
**What it does:**
- ✅ Creates sales orders with product details
- ✅ Basic inventory validation via `findFirst()`
- ❌ **No automatic stock allocation** - Returns first matching lot without business logic
- ❌ **No consumption tracking** - No transaction creation upon allocation

#### **ProductionService** (`production.service.ts`)
**What it does:**
- ✅ Full production order CRUD operations
- ✅ Production team and party assignment
- ✅ Target quantity and priority management
- ❌ **No yarn requirement generation logic** - Does not create PORequirements automatically
- ❌ **No consumption calculation** - Cannot determine yarn requirements from production target
- ❌ **No process-loss implementation** - Process loss is referenced but NOT implemented

---

## 2. Missing Functionality

### 2.1 Core Gaps (Critical)

| Feature | Description | Priority |
|---------|-------------|----------|
| **Automatic PO Requirement Creation** | Generate `PORequirement` records when production order requires yarn | 🔴 Critical |
| **Stock Allocation Logic** | Distribute available yarn lots to fulfill requirements based on priority | 🔴 Critical |
| **Purchase Order Processing** | Create and process purchase orders with proper validation | 🔴 Critical |
| **Process Loss Calculation** | Dynamic calculation of additional yarn required for production losses | 🟡 High |

### 2.2 Supporting Gaps (High Priority)

| Feature | Description | Priority |
|---------|-------------|----------|
| **Supplier Selection Logic** | Select best supplier based on cost, lead time, or preferences | 🟡 High |
| **Yarn Type Validation** | Enforce yarn type matching between production and procurement | 🟢 Medium |
| **Inventory Deduction Tracking** | Update stock balance after allocation | 🟢 Medium |
| **Transaction Recording** | Create `Transaction` records for all allocations/processing | 🟢 Medium |

---

## 3. Proposed Implementation Approach

### 3.1 Architecture Overview

```mermaid
graph TD
    A[Production Order Created] -->|Triggers| B[Yarn Requirement Generator]
    B -->|Creates| C[PORequirement Records]
    C -->|Queue| D[Procurement Service]
    D -->|Selects Supplier| E[Create Purchase Order]
    E -->|Validates Inventory| F[Stock Allocation Logic]
    F -->|Records| G[YarnService Allocation Handler]
    G -->|Creates| H[Transaction Records]
    H -->|Updates| I[StockBalance Model]
```

### 3.2 Required Service Methods

#### **YarnService Enhancements** (Priority: 🔴 Critical)

```typescript
/**
 * Process production order's yarn requirements into purchase orders
 * Automatically allocates inventory and records transactions
 */
async processProductionOrder(productionOrderId: string, userId?: string) {
  // 1. Find production order
  // 2. Calculate yarn requirements including process loss
  // 3. Create PORequirement records if needed
  // 4. Allocate stock to fulfill requirements
  // 5. Process purchase orders with supplier selection
  // 6. Record all transactions and update inventory
}

/**
 * Allocate yarn from available lots to fulfill a requirement
 */
async allocateYarnToRequirement(requirementId: string, userId?: string) {
  // Select lots based on:
  // - Yarn type match
  // - Lot size >= required quantity
  // - Priority-based selection (urgent first)
  // - FIFO/FEFO logic if applicable
  // Create transaction records for each allocation
}

/**
 * Calculate yarn requirements from production target including process loss
 */
async calculateYarnRequirements(productionDto: ProductionOrderCreateDto) {
  const baseQuantity = new Prisma.Decimal(dto.targetQuantity);
  
  // Process loss calculation (needs implementation)
  const processLossRate = calculateProcessLoss(dto.productType, dto.purpose);
  const additionalYarn = baseQuantity * processLossRate;
  
  const totalRequired = baseQuantity + additionalYarn;
  
  return {
    baseQuantity: baseQuantity.toString(),
    processLoss: additionalYarn.toString(),
    totalRequired: totalRequired.toString(),
  };
}
```

#### **ProcurementService** (New - Priority: 🔴 Critical)

```typescript
async createPurchaseOrder(dto: CreatePurchaseOrderDto, userId?: string) {
  // Validate yarn type against Party's supply capabilities
  // Check party's existing orders to avoid duplicate purchases
  // Verify supplier can meet quantity requirements
  // Create PurchaseOrder with PORequirement links
  // Record initial inventory position (not consumption yet)
}

async processPurchaseOrders(batchId?: string) {
  // Process queued purchase orders:
  // - Deduct from available stock
  // - Update StockBalance records
  // - Generate Transaction records
  // - Release held requirements
}
```

#### **ProductionOrderService Enhancements** (Priority: 🟡 High)

```typescript
async create(dto: ProductionOrderCreateDto, userId?: string) {
  await super.create(...);
  
  // NEW: Auto-generate PORequirements after production order creation
  const yarnRequirements = await this.calculateYarnRequirements(dto);
  await this.autoGeneratePORequirements(productionId, yarnRequirements);
}

async autoGeneratePORequirements(
  productionId: string, 
  yarnRequirements: { baseQuantity: string; totalRequired: string }
) {
  // Check if PORequirements already exist for this requirement
  // If not, create them and link to ProductionOrder and PurchaseOrder
}
```

---

## 4. Process Loss Calculation Implementation

### 4.1 Dynamic Calculation Approach (Not Hardcoded)

**Current Gap:** Process loss calculation should be dynamic, based on yarn type and production parameters.

**Recommended Implementation:**

```typescript
function calculateProcessLoss(productType: string, purpose: string): number {
  // Base loss rates by product type
  const baseRates: Record<string, number> = {
    'GREY': 0.05,      // 5%
    'DYED': 0.10,      // 10%
    'COMBED': 0.08,    // 8%
    'CARDED': 0.06,    // 6%
    'OPEN_END': 0.07,  // 7%
    'COMPACT': 0.09,   // 9%
    'BLENDED': 0.12,   // 12%
    'SYNTHETIC': 0.04, // 4%
  };
  
  // Purpose-based adjustment factors
  const purposeFactors: Record<string, number> = {
    'FILL': 1.0,           // Base factor
    'TOPPING': 1.15,       // +15% for toppling yarn
    'BLUSHING': 1.20,      // +20% for blush yarn
    'SPINNING': 1.10,      // +10% for spinning grade
  };
  
  const baseRate = baseRates[productType.toUpperCase()] || 0.05;
  const purposeFactor = purposeFactors[purpose?.toUpperCase()] || 1.0;
  
  // Combine rates with min/max bounds
  const combinedRate = Math.min(Math.max(baseRate * purposeFactor, 0.04), 0.20);
  
  return combinedRate;
}
```

**Usage in Allocation:**
```typescript
// In allocation logic:
const processLossRate = await calculateProcessLoss(
  dto.productType, 
  dto.purpose
);

const requiredQuantity = originalTarget * (1 + processLossRate);

// Allocate enough stock to cover both base and loss quantity
```

---

## 5. Feature Implementation Checklist

### Phase 1: Core Allocation (2-3 weeks)
- [ ] Implement `processProductionOrder()` in YarnService
- [ ] Add dynamic process loss calculation function
- [ ] Create PORequirement auto-generation after production order creation
- [ ] Implement stock allocation with priority logic

### Phase 2: Procurement Execution (1-2 weeks)
- [ ] Build `ProcurementService` with purchase order creation
- [ ] Add supplier selection logic based on existing orders/preferences
- [ ] Implement purchase order processing and inventory deduction
- [ ] Create transaction recording for all allocations

### Phase 3: Supplier Management Enhancements (1 week)
- [ ] Add supplier lead time tracking
- [ ] Implement minimum/maximum order quantity rules
- [ ] Add procurement history tracking per supplier

### Phase 4: Validation & Reporting (0.5 week)
- [ ] Add yarn type validation between production and procurement
- [ ] Create inventory validation before allocation
- [ ] Build reporting endpoints for requirement fulfillment status

---

## 6. Technical Considerations

### 6.1 Transaction Management
All allocation operations should use database transactions:
```typescript
async processProductionOrder(transactionId?: string) {
  const tx = this.prisma.$transaction(async (t) => {
    // Create PORequirements
    // Allocate stock with transactions
    // Update StockBalance
    // Create PurchaseOrders
    return { allUpdates };
  });
}
```

### 6.2 Caching Strategy
- Cache yarn inventory levels for allocation decisions
- Invalidate cache on production order creation/processing
- Cache party procurement history

### 6.3 Data Integrity
- Use Prisma's unique constraints to prevent duplicate PORequirements
- Validate yarn type consistency across all linked entities
- Ensure StockBalance updates maintain accurate totals

---

## 7. Recommendation Summary

### Immediate Actions (Weeks 1-2)
1. **Add allocation logic to YarnService** - Current implementation is insufficient for any production
2. **Implement process loss calculation** - Must be dynamic, not hardcoded values
3. **Auto-generate PORequirements** - Link production orders to procurement automatically

### Short-term (Weeks 3-4)
4. **Build ProcurementService** - Handle purchase order creation and processing
5. **Add transaction recording** - Ensure all allocations create proper Transaction records

### Final Deliverable
By end of Phase 1, the system will have:
- ✅ Production orders automatically generate yarn requirements
- ✅ Stock allocation with process loss calculation
- ✅ PORequirements created and linked properly
- ✅ Supplier selection based on existing business rules

---

## 8. Comparison: Current vs Required Features

| Feature | Current State | Required for Task 4 | Status |
|---------|---------------|---------------------|--------|
| Production Order Management | ✅ Complete | ✅ Complete | Ready |
| Yarn Type Management | ✅ Enum values exist | ✅ Supported | Ready |
| Stock Lot Tracking | ✅ Exists | ✅ Exists | Ready |
| **Yarn Allocation Logic** | ❌ None | ✅ Required | 🔴 Gap |
| **Process Loss Calculation** | ❌ Not implemented | ✅ Required | 🔴 Gap |
| **PO Requirement Generation** | ❌ Manual only | ✅ Auto-needed | 🔴 Gap |
| Purchase Order Creation | ❌ Basic only | ✅ Enhanced needed | 🟡 Gap |
| Supplier Selection | ❌ Manual | ✅ Logic needed | 🟡 Gap |
| Transaction Recording | ❌ Minimal | ✅ Required for all ops | 🟡 Gap |

---

## 9. Conclusion

The existing codebase provides a solid foundation with proper database models and basic CRUD operations across all entity types. However, **critical gaps prevent automatic yarn requirement fulfillment**:

1. **YarnService lacks allocation logic** - Cannot distribute requirements to stock
2. **No process loss implementation** - Hardcoded or missing calculation
3. **No automatic PORequirement generation** - Must create manually
4. **Minimal transaction tracking** - Missing for inventory changes

**Priority Implementation Order:**
1. Add yarn allocation logic with process loss calculation (Week 1)
2. Auto-generate PORequirements on production order creation (Week 1)
3. Build ProcurementService for purchase order processing (Week 2-3)
4. Enhance transaction recording (Week 3)

This implementation will enable the full Yarn Requirement & Procurement workflow from production planning through procurement fulfillment, with proper inventory management and audit trails.

---

*Report generated on: December 19, 2026*
*For: Task 4 - Yarn Requirement & Procurement Implementation*
