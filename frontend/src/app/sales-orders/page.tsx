"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  XCircle,
} from "lucide-react";
import AppLayout from "../../../components/layout/AppLayout";
import PageHeader from "../../../components/common/PageHeader";
import EmptyState from "../../../components/common/EmptyState";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Select } from "../../../components/ui/select";
import { Badge } from "../../../components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import type { SalesOrder } from "../../../types/sales-orders";

interface OrderListFilters {
  search: string;
  partyId: string | "";
  status: string;
}

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "PAID", label: "Paid" },
];

export default function SalesOrdersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<OrderListFilters>({
    search: "",
    partyId: "",
    status: "",
  });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<SalesOrder | null>(null);

  // Fetch orders with pagination using React Query
  const { data: ordersData, isLoading, isError } = useQuery({
    queryKey: ["sales-orders", filters],
    queryFn: async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_BASE_URL}/sales-orders?page=1`
        );
        if (!response.ok) throw new Error("Failed to fetch orders");
        return response.json();
      } catch (error) {
        console.error("Error fetching orders:", error);
        throw error;
      }
    },
  });

  // Create order mutation with React Query
  const createOrderMutation = useMutation(
    async (values: Partial<SalesOrder>) => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/sales-orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        });
        if (!response.ok) throw new Error("Failed to create order");
        return response.json();
      } catch (error) {
        console.error("Error creating order:", error);
        throw error;
      }
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      },
    }
  );

  // Update order mutation
  const updateOrderMutation = useMutation(
    async ({ orderId, values }: { orderId: string; values: Partial<SalesOrder> }) => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/sales-orders/${orderId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        });
        if (!response.ok) throw new Error("Failed to update order");
        return response.json();
      } catch (error) {
        console.error("Error updating order:", error);
        throw error;
      }
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      },
    }
  );

  // Delete order mutation
  const deleteOrderMutation = useMutation(
    async (orderId: string) => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/sales-orders/${orderId}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error("Failed to delete order");
        return response.json();
      } catch (error) {
        console.error("Error deleting order:", error);
        throw error;
      }
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
        setDeleteDialogOpen(false);
        setItemToDelete(null);
      },
    }
  );

  // Create new order form state
  const [createFormValues, setCreateFormValues] = useState({
    party_id: "",
    total_amount: "",
    notes: "",
  });

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createOrderMutation.mutateAsync(createFormValues);
      router.push("/sales-orders");
    } catch (error) {
      console.error("Error creating order:", error);
    }
  };

  // Delete confirmation dialog handler
  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    try {
      await deleteOrderMutation.mutateAsync(itemToDelete.id);
    } catch (error) {
      console.error("Error deleting order:", error);
    }
  };

  // Get unique statuses from orders for filter dropdown
  const uniqueStatuses = [...new Set(ordersData.map((o: any) => o.status || "PENDING"))];

  return (
    <AppLayout>
      <PageHeader title="Sales Orders" subtitle="Manage sales orders, track allocations, and monitor revenue">
        <Button onClick={() => { setCreateFormValues({ party_id: "", total_amount: "", notes: "" }); }}>
          <Plus className="mr-2 h-4 w-4" /> New Order
        </Button>
      </PageHeader>

      {/* Filters Section */}
      <div className="mb-6 space-y-4">
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-3 flex items-center">
            <Search className="mr-2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search orders..."
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              value={filters.partyId || ""}
              onValueChange={(value: string) => setFilters((prev) => ({ ...prev, partyId: value }))}
            >
              {uniqueStatuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select
              value={filters.status || ""}
              onValueChange={(value: string) => setFilters((prev) => ({ ...prev, status: value }))}
            >
              <option value="">All Statuses</option>
              {uniqueStatuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-1 flex items-center justify-end">
            <Button variant="outline" onClick={() => {}} disabled>
              <Filter className="h-4 w-4 mr-2" /> Filter
            </Button>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center p-8">Loading...</div>
          ) : isError || ordersData.length === 0 ? (
            <EmptyState message={isError ? "Error loading orders" : "No orders found"} />
          ) : (
            <>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="px-6 py-3 font-semibold text-slate-600">Order ID</th>
                    <th className="px-6 py-3 font-semibold text-slate-600">Party</th>
                    <th className="px-6 py-3 font-semibold text-slate-600">Total Amount</th>
                    <th className="px-6 py-3 font-semibold text-slate-600">Status</th>
                    <th className="px-6 py-3 font-semibold text-slate-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ordersData.map((order: any) => (
                    <tr key={order.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => router.push(`/sales-orders/${order.id}`)}>
                      <td className="px-6 py-4 font-medium">{order.id || "-"}</td>
                      <td className="px-6 py-4">{order.party_name || "—"}</td>
                      <td className="px-6 py-4">$ {order.total_amount?.toLocaleString() || "-"}</td>
                      <td className="px-6 py-4">
                        <Badge variant={order.status === "PAID" ? "default" : "outline"}>{order.status || "Pending"}</Badge>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); }} disabled>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Pagination */}
              {(ordersData && ordersData.total > ordersData.length) && (
                <div className="flex items-center justify-between p-4 border-t">
                  <span className="text-sm text-slate-500">{ordersData.length} orders shown</span>
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" disabled={!ordersData.prev}>
                      <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                    </Button>
                    <Button variant="outline" size="sm" disabled={ordersData.next === null}>
                      Next <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Create Order Dialog */}
      <Dialog open={createOrderMutation.isPending || false} onOpenChange={(o) => { if (!o) setCreateFormValues({ party_id: "", total_amount: "", notes: "" }); }}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleCreateOrder}>
            <DialogHeader>
              <DialogTitle>Create New Sales Order</DialogTitle>
              <DialogDescription>Fill in the details to create a new order</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Party Name</label>
                <Input
                  required
                  value={createFormValues.party_id}
                  onChange={(e) => setCreateFormValues((prev) => ({ ...prev, party_id: e.target.value }))}
                  placeholder="Enter party name"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Total Amount</label>
                <Input
                  required
                  type="number"
                  value={createFormValues.total_amount}
                  onChange={(e) => setCreateFormValues((prev) => ({ ...prev, total_amount: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Notes</label>
                <Input
                  value={createFormValues.notes}
                  onChange={(e) => setCreateFormValues((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Additional notes"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createOrderMutation.isPending}>
                {createOrderMutation.isPending ? "Creating..." : "Create Order"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <div className="space-y-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100">
              <XCircle className="h-6 w-6 text-red-600" />
            </div>
            <DialogHeader>
              <DialogTitle>Delete Order</DialogTitle>
              <DialogDescription>This will permanently delete the order and its allocated stock.</DialogDescription>
            </DialogHeader>
            {itemToDelete && (
              <div className="rounded-md bg-slate-100 p-4">
                <p className="font-semibold">{itemToDelete.id}</p>
                <p className="text-sm text-slate-600">{itemToDelete.party_name || "Unknown party"}</p>
                <p className="text-sm text-slate-600">$ {(itemToDelete.total_amount as number).toLocaleString()}</p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleDeleteConfirm}>
                Delete Order
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
