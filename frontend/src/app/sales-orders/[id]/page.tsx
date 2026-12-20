"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft,
  Print,
  XCircle,
  Plus,
  Edit3,
  Trash2,
} from "lucide-react";
import AppLayout from "../../../components/layout/AppLayout";
import PageHeader from "../../../components/common/PageHeader";
import EmptyState from "../../../components/common/EmptyState";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Select } from "../../../components/ui/select";
import type { SalesOrder, OrderItem, ProductVariantDetail, OrderPartyInfo } from "../../../types/sales-orders";
import type { Party } from "../../../types/inventory";

export default function SalesOrderDetailPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();

  const orderId = params.id as string;

  const [showStockIssueModal, setShowStockIssueModal] = useState(false);
  const [issueForm, setIssueForm] = useState({
    productId: "",
    lotNumber: "",
    quantity: "",
  });

  // Form values for create order in detail view
  const formValues = createFormValues;

  // Fetch order details
  const { data: order, isLoading: orderLoading } = useQuery({
    queryKey: ["sales-order", orderId],
    queryFn: () => fetch(`/api/sales-orders/${orderId}`).then((res) => res.json()),
  });

  // Fetch party information for create/edit forms
  const { data: parties, isLoading: partiesLoading } = useQuery({
    queryKey: ["parties"],
    queryFn: () => fetch("/api/parties").then((res) => res.json()),
  });

  // Create new order form state (for detail page - creates similar order with empty items)
  const [createFormValues, setCreateFormValues] = useState({
    partyId: "",
    totalAmount: "",
    notes: "",
  });

  // Edit order form state (for updating existing order)
  const [editFormValues, setEditFormValues] = useState({
    ...order,
  });

  // Handle create order mutation (for detail page - creates similar order with empty items)
  const handleCreateOrderMutation = async () => {
    try {
      await fetch("/api/sales-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyId: order?.party_id || "",
          products: [],
          totalAmount: 0,
          notes: formValues.notes || "",
        }),
      });
      alert("Order created successfully!");
      router.push(`/sales-orders/${order.id}`);
    } catch (error) {
      console.error("Error creating order:", error);
      alert("Failed to create order");
    }
  };

  // Handle edit order mutation
  const handleEditOrderMutation = async () => {
    try {
      await fetch(`/api/sales-orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editFormValues),
      });
      queryClient.invalidateQueries({ queryKey: ["sales-order", orderId] });
      alert("Order updated successfully!");
    } catch (error) {
      console.error("Error updating order:", error);
      alert("Failed to update order");
    }
  };

  // Handle delete order mutation
  const handleDeleteOrderMutation = async () => {
    if (!confirm(`Are you sure you want to delete order #${orderId}?`)) return;

    try {
      await fetch(`/api/sales-orders/${orderId}`, { method: "DELETE" });
      queryClient.invalidateQueries({ queryKey: ["sales-order", orderId] });
      router.push("/sales-orders");
    } catch (error) {
      console.error("Error deleting order:", error);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  if (orderLoading) {
    return (
      <AppLayout>
        <PageHeader title="Sales Orders - Order Detail" subtitle={`Loading order #${orderId}`} />
        <EmptyState isLoading={true} />
      </AppLayout>
    );
  }

  if (!order) {
    return (
      <AppLayout>
        <PageHeader title="Sales Orders - Order Detail" />
        <EmptyState message="Order not found" actionButtonText="Go Back" onButtonClick={() => router.push("/sales-orders")} />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Sales Orders - Order Detail"
        subtitle={`Order #${orderId}`}
      />

      {/* Action Buttons */}
      <div className="flex gap-2 mb-6">
        <Button variant="outline" onClick={() => router.push("/sales-orders")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to List
        </Button>
        <Button variant="outline" onClick={handleCreateOrderMutation}>
          <Plus className="mr-2 h-4 w-4" /> Create Order
        </Button>
        <Button variant="outline">
          <Edit3 className="mr-2 h-4 w-4" /> Edit Order
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Print className="mr-2 h-4 w-4" /> Print
        </Button>
        <Button variant="destructive" onClick={handleDeleteOrderMutation}>
          <Trash2 className="mr-2 h-4 w-4" /> Delete Order
        </Button>
      </div>

      {/* Order Header Information */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-xl">Order #{orderId}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Party Information */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-2">Party Information</h3>
            {order.party_info ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-2">
                <div>
                  <span className="text-gray-500 mr-2">Code:</span>
                  <span className="font-medium">{order.party_info.code}</span>
                </div>
                <div>
                  <span className="text-gray-500 mr-2">Name:</span>
                  <span className="font-medium">{order.party_info.name}</span>
                </div>
                {order.party_info.contact_person && (
                  <div>
                    <span className="text-gray-500 mr-2">Contact Person:</span>
                    <span className="font-medium">{order.party_info.contact_person}</span>
                  </div>
                )}
                {order.party_info.email && (
                  <div>
                    <span className="text-gray-500 mr-2">Email:</span>
                    <span>{order.party_info.email}</span>
                  </div>
                )}
                {order.party_info.phone && (
                  <div>
                    <span className="text-gray-500 mr-2">Phone:</span>
                    <span>{order.party_info.phone}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-400">Party information not available</p>
            )}
          </div>

          {/* Order Dates */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2">
            {order.created_at && (
              <div>
                <span className="text-gray-500 mr-2">Order Date:</span>
                <span>{new Date(order.created_at).toLocaleDateString()}</span>
              </div>
            )}
            {order.updated_at && (
              <div>
                <span className="text-gray-500 mr-2">Last Updated:</span>
                <span>{new Date(order.updated_at).toLocaleDateString()}</span>
              </div>
            )}
          </div>

          {/* Order Status */}
          <div>
            <span className="text-gray-500 mr-2">Status:</span>
            <Badge variant={order.status === "FULFILLED" ? "default" : order.status === "PARTIAL" ? "warning" : "outline"}>
              {order.status}
            </Badge>
          </div>

          {/* Order Total */}
          <div className="flex items-center gap-4">
            <span className="text-gray-500 mr-2">Total Amount:</span>
            <span className="font-bold text-lg">{formatCurrency(order.total_amount || 0)}</span>
          </div>

          {/* Notes */}
          {order.notes && (
            <div>
              <span className="text-gray-500 mr-2">Notes:</span>
              <p>{order.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order Items */}
      {order.items && order.items.length > 0 ? (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold mb-4">Order Items ({order.items.length})</h2>
          <Card>
            <CardContent className="divide-y divide-gray-200">
              {order.items.map((item: OrderItem) => (
                <div key={item.id} className="flex items-center justify-between p-4">
                  {/* Product Details */}
                  <div className="flex-1 mr-6">
                    <p className="font-medium text-gray-900">{item.product_name}</p>
                    {item.lot_number && (
                      <p className="text-sm text-gray-500">Lot #: {item.lot_number}</p>
                    )}
                  </div>

                  {/* Quantities and Prices */}
                  <div className="text-center flex-1 min-w-[80px] mr-6">
                    <p className="font-medium text-gray-900">{item.quantity}</p>
                    <p className="text-sm text-gray-500">Qty</p>
                  </div>

                  {/* Unit Price */}
                  <div className="text-center flex-1 min-w-[80px] mr-6">
                    <p className="font-medium text-gray-900">{formatCurrency(item.unit_price)}</p>
                    <p className="text-sm text-gray-500">Price</p>
                  </div>

                  {/* Total */}
                  <div className="text-center flex-1 min-w-[80px]">
                    <p className="font-medium text-gray-900">{formatCurrency(item.total_amount)}</p>
                    <p className="text-sm text-gray-500">Amount</p>
                  </div>

                  {/* Stock Issue Button */}
                  {item.lot_number && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIssueForm({ productId: item.productId, lotNumber: item.lotNumber, quantity: "" });
                        setShowStockIssueModal(true);
                      }}
                    >
                      Issue Stock
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Total */}
          <Card className="bg-gray-50">
            <CardContent className="flex items-center justify-between p-4">
              <span className="font-semibold text-lg">Order Total</span>
              <span className="font-bold text-xl">{formatCurrency(order.total_amount || 0)}</span>
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState message="No items in this order" />
      )}

      {/* Stock Issue Modal */}
      {showStockIssueModal && (
        <Dialog open={true}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Issue Stock for Order #{orderId}</DialogTitle>
              <DialogDescription>
                Allocate stock to this sales order. This will reserve the quantity from inventory.
              </DialogDescription>
            </DialogHeader>

            <div className="my-4 space-y-3">
              {/* Product Selection */}
              <div>
                <label className="block text-sm font-medium mb-2">Product</label>
                <Select
                  value={issueForm.productId}
                  onValueChange={(value: string) => setIssueForm({ ...issueForm, productId: value })}
                >
                  {(() => {
                    // Get all products from the first item as reference
                    const productIds = new Set([order?.items[0]?.productId]);
                    if (order?.items) {
                      order.items.forEach((item) => {
                        if (item.productId && item.productId !== issueForm.productId) {
                          productIds.add(item.productId);
                        }
                      });
                    }
                    
                    // Add some dummy products for demo purposes
                    const allProducts = Array.from(productIds).map((id, index) => ({
                      id: order?.items[index]?.productId || `product-${index}`,
                      name: order?.items[index]?.productName || `Product ${order?.items[index]?.quantity || index + 1}`,
                    }));
                    
                    return allProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ));
                  })()}
                </Select>
              </div>

              {/* Lot Number */}
              <div>
                <label className="block text-sm font-medium mb-2">Lot Number</label>
                <Input
                  type="text"
                  placeholder="Enter lot number (optional)"
                  value={issueForm.lotNumber || ""}
                  onChange={(e) => setIssueForm({ ...issueForm, lotNumber: e.target.value })}
                />
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-sm font-medium mb-2">Quantity</label>
                <Input
                  type="number"
                  placeholder="Enter quantity to allocate"
                  value={issueForm.quantity || ""}
                  onChange={(e) => setIssueForm({ ...issueForm, quantity: e.target.value })}
                />
              </div>

              {/* Stock Information */}
              <div className="bg-gray-100 p-3 rounded-lg space-y-2">
                {(() => {
                  const stockItem = order?.items.find((item) => item.productId === issueForm.productId);
                  if (stockItem && (issueForm.lotNumber || !issueForm.lotNumber)) {
                    return (
                      <>
                        <p className="text-sm font-medium">Available Quantity: {stockItem.quantity}</p>
                        {stockItem.lot_number && (
                          <p className="text-sm text-gray-600">Current Lot: {stockItem.lot_number}</p>
                        )}
                      </>
                    );
                  }
                  return <p className="text-sm text-gray-500">No stock available for selected product</p>;
                })()}
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowStockIssueModal(false)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await fetch(`/api/sales-orders/${orderId}/issue-stock`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(issueForm),
                    });
                    setShowStockIssueModal(false);
                    queryClient.invalidateQueries({ queryKey: ["sales-order", orderId] });
                    alert("Stock allocated successfully!");
                  } catch (error) {
                    console.error("Error allocating stock:", error);
                    alert("Failed to allocate stock");
                  }
                }}
              >
                Confirm Allocation
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AppLayout>
  );
}
