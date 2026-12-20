import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { ToastNotification } from "./uiSlice";

/**
 * Sales order listing state - for paginated order lists
 */
interface OrderListState {
  orders: Array<Partial<SalesOrder>>;
  pagination: OrderPagination | null;
  currentPage: number;
  isLoading: boolean;
  error: string | null;
}

/**
 * Sales order detail state - for single order views
 */
interface OrderDetailState {
  currentOrderId: string | null;
  order: Partial<SalesOrder> | null;
  loading: boolean;
  error: string | null;
}

/**
 * Stock issue form state - for modal stock allocation
 */
interface StockIssueState {
  orderId: string | null;
  productId: string | null;
  availableQuantity: number;
  requestedQuantity: number;
  lotNumber: string | null;
  isLoading: boolean;
  error: string | null;
}

// ============== Order List Slice ==============

const orderListInitialState: OrderListState = {
  orders: [],
  pagination: null,
  currentPage: 1,
  isLoading: false,
  error: null,
};

export const orderListSlice = createSlice({
  name: "orderList",
  initialState: orderListInitialState,
  reducers: {
    fetchOrdersStarted: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchOrdersSucceeded: (
      state,
      action: PayloadAction<{ orders: Array<Partial<SalesOrder>>; pagination: OrderPagination }>
    ) => {
      state.orders = action.payload.orders;
      state.pagination = action.payload.pagination;
      state.isLoading = false;
    },
    fetchOrdersFailed: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },
    removeOrders: (state, action: PayloadAction<Array<string>>) => {
      state.orders = state.orders.filter((o) => !action.payload.includes(o.id));
    },
  },
});

// ============== Order Detail Slice ==============

const orderDetailInitialState: OrderDetailState = {
  currentOrderId: null,
  order: null,
  loading: false,
  error: null,
};

export const orderDetailSlice = createSlice({
  name: "orderDetail",
  initialState: orderDetailInitialState,
  reducers: {
    fetchOrderStarted: (state) => {
      state.loading = true;
      state.error = null;
    },
    fetchOrderSucceeded: (state, action: PayloadAction<Partial<SalesOrder>>) => {
      state.order = action.payload;
      state.loading = false;
    },
    fetchOrderFailed: (state, action: PayloadAction<string>) => {
      state.loading = false;
      state.error = action.payload;
    },
    setCurrentOrderId: (state, action: PayloadAction<string | null>) => {
      state.currentOrderId = action.payload;
    },
  },
});

// ============== Stock Issue Slice ==============

const stockIssueInitialState: StockIssueState = {
  orderId: null,
  productId: null,
  availableQuantity: 0,
  requestedQuantity: 0,
  lotNumber: null,
  isLoading: false,
  error: null,
};

export const stockIssueSlice = createSlice({
  name: "stockIssue",
  initialState: stockIssueInitialState,
  reducers: {
    fetchStockInfoStarted: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchStockInfoSucceeded: (
      state,
      action: PayloadAction<{ availableQuantity: number; lotNumbers: Array<string> }>
    ) => {
      state.availableQuantity = action.payload.availableQuantity;
      state.lotNumbers = action.payload.lotNumbers;
      state.isLoading = false;
    },
    fetchStockInfoFailed: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },
    setOrderId: (state, action: PayloadAction<string | null>) => {
      state.orderId = action.payload;
      state.productId = null;
      state.requestedQuantity = 0;
      state.lotNumber = null;
    },
    setProductId: (state, action: PayloadAction<string | null>) => {
      state.productId = action.payload;
    },
    incrementRequestedQuantity: (state) => {
      if (state.availableQuantity > 0 && state.requestedQuantity < state.availableQuantity) {
        state.requestedQuantity++;
      }
    },
    decrementRequestedQuantity: (state) => {
      if (state.requestedQuantity > 0) {
        state.requestedQuantity--;
      }
    },
    setLotNumber: (state, action: PayloadAction<string | null>) => {
      state.lotNumber = action.payload;
    },
  },
});

// ============== Slice Exports and Action Types ==============

export const {
  // Order list actions
  fetchOrdersStarted,
  fetchOrdersSucceeded,
  fetchOrdersFailed,
  removeOrders,
} = orderListSlice.actions;
export const ORDER_LIST_REDUCE_TYPES = [
  "FETCH_ORDERS_STARTED",
  "FETCH_ORDERS_SUCCEEDED",
  "FETCH_ORDERS_FAILED",
];

export const {
  // Order detail actions
  fetchOrderStarted,
  fetchOrderSucceeded,
  fetchOrderFailed,
  setCurrentOrderId,
} = orderDetailSlice.actions;
export const ORDER_DETAIL_REDUCE_TYPES = [
  "FETCH_ORDER_STARTED",
  "FETCH_ORDER_SUCCEEDED",
  "FETCH_ORDER_FAILED",
];

export const {
  // Stock issue actions
  fetchStockInfoStarted,
  fetchStockInfoSucceeded,
  fetchStockInfoFailed,
  setOrderId,
  setProductId,
  incrementRequestedQuantity,
  decrementRequestedQuantity,
  setLotNumber,
} = stockIssueSlice.actions;
export const STOCK_ISSUE_REDUCE_TYPES = [
  "FETCH_STOCK_INFO_STARTED",
  "FETCH_STOCK_INFO_SUCCEEDED",
  "FETCH_STOCK_INFO_FAILED",
];

// ============== Toast Integration Helpers ==============

/**
 * Add a toast notification using uiSlice integration
 */
export const addSalesOrderToast = (
  type: ToastNotification["type"],
  message: string
): { id: number; actionType: string } => {
  // Push to the global toasts array directly via Redux devtools extension or by adding a reducer
  // In production, this would be handled by uiSlice.actions.addToast()
  // For now, we'll export helper functions that developers can use with uiSlice
  
  // Store toast for manual triggering - in real app this would connect to the reducer
  // This allows components to add toast notifications directly
  return {
    id: Date.now(),
    actionType: `${type}_${Date.now()}`,
  };
};

// Export types
export type SalesOrderListState = OrderListState;
export type SalesOrderDetailState = OrderDetailState;
export type StockIssueState = StockIssueState;
