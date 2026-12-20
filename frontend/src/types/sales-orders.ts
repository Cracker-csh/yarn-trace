import { Party } from "./inventory";

/**
 * Sales Order statuses as returned by the backend API
 */
export enum SalesOrderStatus {
  PENDING = "PENDING",
  PARTIAL = "PARTIAL",
  FULFILLED = "FULFILLED",
  CANCELLED = "CANCELLED",
}

/**
 * Product variant details for sales orders
 */
export interface ProductVariantDetail {
  id: string;
  name: string;
  cost: number;
  unitPrice: number;
  quantityInOrder: number;
  totalAmount: number;
  lotNumber?: string | null;
}

/**
 * Order items in a sales order
 */
export interface OrderItem {
  id: string;
  partyId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  lotNumber?: string | null;
}

/**
 * Customer/Party information for a sales order
 */
export interface OrderPartyInfo {
  id: string;
  name: string;
  code: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

/**
 * Sales order entity as returned by the backend API
 */
export interface SalesOrder {
  id: string;
  number: string;
  status: SalesOrderStatus;
  partyId: string;
  partyInfo: OrderPartyInfo;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string | null;
  totalAmount: number;
  items: OrderItem[];
}

/**
 * DTO for creating a sales order - matches backend CreateSalesOrderDto
 */
export interface CreateSalesOrderDto {
  partyId: string;
  products: ProductVariantDetail[];
}

/**
 * DTO for updating a sales order - matches backend UpdateSalesOrderDto
 */
export interface UpdateSalesOrderDto {
  id: string;
  status?: SalesOrderStatus;
  items?: OrderItem[];
}

/**
 * DTO for manual stock issue - matches backend IssueStockForOrderDto
 */
export interface IssueStockForOrderDto {
  orderId: string;
  productId: string;
  lotNumber?: string | null;
  quantity: number;
}

/**
 * Sales order filter as returned by the backend API
 */
export interface SalesOrderFilter {
  search?: string | null;
  status?: SalesOrderStatus | string | null;
  partyId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
}

/**
 * Pagination info for sales orders listing
 */
export interface OrderPagination {
  page: number;
  totalPages: number;
  totalItems: number;
}
