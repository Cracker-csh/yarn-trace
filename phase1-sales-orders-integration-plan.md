# Phase 1: Frontend Integration Planning - Sales Orders Module

## Overview
This document outlines the API integration requirements and frontend component planning for the Sales Orders module. All endpoints require JWT authentication and permission-based authorization.

---

## 1. API Endpoints Reference

### Authentication & Permissions Required
- **JWT Token**: Required on ALL endpoints (via `/api/auth/token` endpoint)
- **Permissions**: Based on user roles and ApiTags validation

---

### Endpoint 1: CREATE Sales Order
```
POST /api/sales-orders/create
```

**Authentication**: JWT required  
**Permissions**: None (no party/product relationship yet)  

**Request DTO**: `CreateSalesOrderDto`
- `partyId` (string, required): Party UUID - customer/recipient of order
- `orderId` (string, required): Unique order identifier
- `products` (array, required): Array of `{ productVariantId, quantity }`
- `orderDate` (string, optional): ISO date format

**Response**: `SalesOrderDTO` with created order data including `status: 'PENDING'`  
**Status Code**: `201 Created` on success, `401 Unauthorized`, `403 Forbidden`, `500 Internal Server Error`

---

### Endpoint 2: UPDATE Sales Order
```
PUT /api/sales-orders/update
```

**Authentication**: JWT required  
**Permissions**: None  

**Request DTO**: `UpdateSalesOrderDto`
- `orderId` (string, required): Target order UUID
- `partyId` (string, optional): Update party reference
- `products` (array, optional): Update product list with `{ productVariantId, quantity }`
- `orderDate` (string, optional): Update order date

**Response**: Updated `SalesOrderDTO`  
**Status Code**: `200 OK`, `404 Not Found`, `409 Conflict` (duplicate entry), `500 Internal Server Error`

---

### Endpoint 3: DELETE Sales Order (Soft Delete)
```
DELETE /api/sales-orders/delete
```

**Authentication**: JWT required  
**Permissions**: None  

**Request DTO**: `DeleteSalesOrderDto`
- `orderId` (string, required): Target order UUID

**Response**: Confirmation object `{ deleted: true }`  
**Status Code**: `200 OK`, `404 Not Found`, `500 Internal Server Error`

---

### Endpoint 4: GET Sales Order by ID
```
GET /api/sales-orders/get-by-id/:orderId
```

**Authentication**: JWT required  
**Permissions**: None  

**Response**: `SalesOrderDTO` with full order details including products array  
**Status Code**: `200 OK`, `404 Not Found` (order doesn't exist)

---

### Endpoint 5: GET Sales Orders with Filtering & Pagination
```
GET /api/sales-orders/get-with-filtering-pagination
```

**Authentication**: JWT required  
**Permissions**: None  

**Request DTO**: `SalesOrderFilterDto`
- `partyId` (string, optional): Filter by party UUID
- `page` (number, optional): Page number (default: 1)
- `perPage` (number, optional): Items per page (default: 10)

**Response**: 
```json
{
  "salesOrders": [...],
  "total": <total count>,
  "page": <current page>,
  "perPage": <items per page>
}
```
**Status Code**: `200 OK`

---

### Endpoint 6: ISSUE STOCK FOR ORDER
```
POST /api/sales-orders/issue-stock
```

**Authentication**: JWT required  
**Permissions**: None  

**Request DTO**: `IssueStockForOrderDto`
- `transactionDate` (string, optional): Effective date ISO format
- `productId` (string, required): Product variant UUID
- `quantity` (number, required): Quantity to issue (must be > 0)
- `notes` (string, optional): Stock issue notes

**Response**: Confirmation object `{ stockIssued: true }`  
**Status Code**: `200 OK`, `400 Bad Request` (invalid product variant), `500 Internal Server Error`

---

### Endpoint 7: GET INVENTORY BY PRODUCT VARIANT
```
GET /api/sales-orders/get-inventory/:productId
```

**Authentication**: JWT required  
**Permissions**: None  

**Request DTO**: `GetInventoryByProductVariantDto`
- `productId` (string, required): Product variant UUID

**Response**: Inventory data for product variant  
**Status Code**: `200 OK`, `404 Not Found`

---

## 2. Shared DTOs & Types (Frontend Reusable)

### SalesOrderDTO (All endpoints use this structure)
```typescript
{
  id: string;
  orderId: string;
  partyId: string;
  products: {
    productVariantId: string;
    quantity: number;
  }[];
  status: 'PENDING'; // Orders start in PENDING status
  orderDate: string;
}
```

### IssueStockConfirmationDTO (Endpoint 6)
```typescript
{ stockIssued: boolean }
```

---

## 3. Frontend Pages & Components Plan

### Page A: `/sales-orders` - Sales Orders List
**Purpose**: Display list of all sales orders with search/filter capability  
**Navigation**: Dashboard → Sales Orders (add link to dashboard/page.tsx)  

**Layout**:
- Filter bar (party ID dropdown, search input)
- Data table columns: Order ID, Party, Status, Date, Products Count, Actions
- Pagination controls (page numbers, items per page toggle)

**API Calls**:
- `GET /api/sales-orders/get-with-filtering-pagination` (on filter change and page navigation)

---

### Page B: `/sales-orders/[id]` - Sales Order Detail
**Purpose**: View/edit individual sales order  
**Navigation**: List page → Individual item card/row → Detail view  

**Layout**:
- Order information section (ID, party reference, date)
- Products table (product variant, quantity per product)
- Actions panel: Update Order button

**API Calls**:
- `GET /api/sales-orders/get-by-id/:orderId` (on page load)
- `PUT /api/sales-orders/update` (on order update)

---

### Component C: Stock Issue Modal/Dialog
**Purpose**: Allocate stock to fulfill pending orders  
**Trigger**: "Issue Stock" action from Order Detail page  

**Layout**:
- Product selection dropdown (searchable product variant list)
- Quantity input field (auto-calculate from available stock)
- Transaction date picker
- Notes text area
- Confirmation button

**API Calls**:
- `POST /api/sales-orders/issue-stock` (on form submission)

---

### Component D: Inventory Tracking Panel (Reusable)
**Purpose**: Display current inventory levels for a product variant  
**Usage**: Order Detail page (optional), Product detail pages  

**Layout**:
- Current stock level display
- Stock history table
- Alert if stock below threshold

**API Calls**:
- `GET /api/sales-orders/get-inventory/:productId` (on load)

---

## 4. State Management Strategy

### Redux Store Structure (`frontend/src/store/hooks.ts`)
```typescript
// salesOrdersSlice.ts
interface SalesOrder {
  id: string;
  orderId: string;
  partyId: string;
  products: ProductItem[];
  status: 'PENDING';
  orderDate: Date;
}

export interface SalesOrdersState {
  orders: SalesOrder[];
  loading: boolean;
  error: Error | null;
}
```

### Redux Hooks for Frontend
- `useSalesOrders()` - Fetch all orders with pagination
- `useSalesOrderDetail(id)` - Fetch single order by ID
- `useIssueStock(productId, quantity)` - Mutate stock allocation
- `useInventory(productId)` - Fetch product inventory

---

## 5. JWT Token & Permission Flow

### Authentication Sequence
1. User visits frontend page
2. `/login` redirects to protected pages (or shows login modal)
3. Client sends JWT token in Authorization header: `Authorization: Bearer <JWT_TOKEN>`

### Permission Validation
- **Party ID validation**: `GET /api/sales-orders/get-by-id/:orderId` returns party details, but no special permission check
- All endpoints use same guard structure as existing `/parties`, `/products`, etc.
- JWT validates user identity
- Permissions guard enforces access control

---

## 6. TypeScript Type Exports (Backend → Frontend)

### Option 1: Shared Types File
Create `backend/src/types/sales-orders.types.ts` with all DTOs exported for frontend consumption via API documentation or type generation tool.

### Option 2: OpenAPI Schema Reference
- Swagger UI already exposes all endpoints and request/response schemas
- Frontend developers can derive types from `/swagger.json` (if exposed)

---

## 7. Dashboard Navigation Update

### Files to Modify
- `frontend/src/app/dashboard/page.tsx`: Add "Sales Orders" navigation link

**Current pattern**: Refer to existing pages for reference structure  
**New feature**: Link should appear in main dashboard navigation area, matching style of `Parties`, `Products`, etc.

---

## 8. API Request/Response Format (JavaScript Object Example)

### CREATE Request
```javascript
POST /api/sales-orders/create
{
  "partyId": "550e8400-e29b-41d4-a716-446655440000",
  "orderId": "ORD-2026-001",
  "products": [
    { "productVariantId": "660f93c0-e29b-41d4-a716-446655440000", "quantity": 5 },
    { "productVariantId": "771a02d0-e29b-41d4-a716-446655440000", "quantity": 10 }
  ],
  "orderDate": "2026-12-18"
}
```

### UPDATE Request
```javascript
PUT /api/sales-orders/update
{
  "orderId": "ORD-2026-001",
  "products": [
    { "productVariantId": "660f93c0-e29b-41d4-a716-446655440000", "quantity": 8 }
  ]
}
```

### ISSUE STOCK Request
```javascript
POST /api/sales-orders/issue-stock
{
  "productId": "660f93c0-e29b-41d4-a716-446655440000",
  "quantity": 3,
  "notes": "Customer rush order - expedite shipping"
}
```

### FILTER REQUEST
```javascript
GET /api/sales-orders/get-with-filtering-pagination?page=2&perPage=10
```

---

## 9. Status Code Reference Table

| Endpoint | Success | Error Case | HTTP Code |
|----------|---------|------------|-----------|
| CREATE | `SalesOrderDTO` | Duplicate entry, invalid party | 201 / 409 / 400 |
| UPDATE | Updated DTO | Not found, conflict | 200 / 404 / 409 |
| DELETE | `{ deleted: true }` | Not found | 200 / 404 |
| GET BY ID | `SalesOrderDTO` | Not found | 200 / 404 |
| GET LIST | Pagination object | Server error | 200 / 500 |
| ISSUE STOCK | Confirmation object | Invalid product, insufficient stock | 200 / 400 / 500 |
| GET INVENTORY | Inventory data | Not found | 200 / 404 |

---

## 10. Next Steps for Implementation

### Immediate Actions (Frontend)
1. Create `/sales-orders` page component (`frontend/src/app/sales-orders/page.tsx`)
2. Create `/sales-orders/[id]` route template (`frontend/src/app/sales-orders/[id]/page.tsx`)
3. Implement Redux hooks for sales orders slice
4. Create Stock Issue Modal dialog component

### API Integration Tasks
1. Test all endpoints with JWT auth using `curl` or Postman first
2. Map DTO schemas to frontend TypeScript types
3. Add dashboard navigation link to Sales Orders

---

## Appendix: Reference Files (Backend)

| File | Purpose |
|------|---------|
| `backend/src/sales-orders/sales-orders.controller.ts` | All 7 REST endpoints with guards |
| `backend/src/sales-orders/create-sales-order.dto.ts` | CREATE payload structure |
| `backend/src/sales-orders/update-sales-order.dto.ts` | UPDATE payload structure |
| `backend/src/sales-orders/delete-sales-order.dto.ts` | DELETE payload structure |
| `backend/src/sales-orders/issue-stock-for-order.dto.ts` | STOCK ISSUE payload |
| `backend/src/sales-orders/get-inventory-by-product-variant.dto.ts` | INVENTORY query payload |
| `backend/src/sales-orders/sales-orders.service.ts` | Business logic for all operations |

---

*Document Version: 1.0*  
*Phase: Frontend Integration Planning*  
*Last Updated: 2026-12-18*
