"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Plus,
  Search,
  RotateCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ChevronRight,
} from "lucide-react";
import AppLayout from "../../components/layout/AppLayout";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import EmptyState from "../../components/common/EmptyState";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Skeleton } from "../../components/ui/skeleton";
import { apiClient } from "../../lib/axios";
import { useDebounce } from "../../hooks/useDebounce";
import { Party } from "../../types/inventory";
import {
  OrdersListSummary,
  PlantOrderStatus,
  RoutingPreset,
  SalesOrderSummaryItem,
} from "../../types/orders";
import dynamic from "next/dynamic";
import { usePermissions } from "../../hooks/usePermissions";

const CreateOrderModal = dynamic(
  () => import("../../components/orders/CreateOrderModal"),
  { ssr: false }
);

const STATUS_BADGE: Record<
  PlantOrderStatus,
  { label: string; className: string }
> = {
  LIVE: { label: "Live", className: "bg-sky-50 text-sky-700 border-sky-200" },
  RUNNING: {
    label: "Running",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  READY: {
    label: "Ready",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  BLOCKED: {
    label: "Blocked",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  DISPATCHED: {
    label: "Dispatched",
    className: "bg-teal-50 text-teal-700 border-teal-200",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-slate-100 text-slate-500 border-slate-200",
  },
};

export default function OrdersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { canManageOrders } = usePermissions();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [weaveFilter, setWeaveFilter] = useState("ALL");
  const [dyeFilter, setDyeFilter] = useState("ALL");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: parties = [] } = useQuery<Party[]>({
    queryKey: ["parties"],
    queryFn: async () => (await apiClient.get("/parties")).data.data,
    enabled: isCreateOpen,
    staleTime: 300_000,
  });

  const { data: presets = [] } = useQuery<RoutingPreset[]>({
    queryKey: ["orders", "presets"],
    queryFn: async () =>
      (await apiClient.get("/orders/routing-presets")).data.data,
    enabled: isCreateOpen,
    staleTime: 600_000,
  });

  const {
    data: ordersRes,
    isLoading,
    isFetching,
    refetch,
  } = useQuery<{ orders: SalesOrderSummaryItem[]; summary: OrdersListSummary }>({
    queryKey: ["orders", debouncedSearch, statusFilter, weaveFilter, dyeFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (statusFilter !== "ALL") params.status = statusFilter;
      if (weaveFilter !== "ALL") params.weave = weaveFilter;
      if (dyeFilter !== "ALL") params.dyeing = dyeFilter;
      const res = await apiClient.get("/orders", { params });
      return { orders: res.data.data, summary: res.data.summary };
    },
    staleTime: 180_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/orders", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      setIsCreateOpen(false);
      showToast(
        "success",
        res.data?.message || "Sales Order created successfully"
      );
    },
  });

  const orders = ordersRes?.orders || [];
  const summary = ordersRes?.summary || {
    live: 0,
    running: 0,
    ready: 0,
    blocked: 0,
    dispatched: 0,
  };

  return (
    <AppLayout>
      <PageHeader
        title="Order Master"
        subtitle="The order book and routing brain — enter once, tracked across all 8 plant stages."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-1.5"
            >
              <RotateCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            {canManageOrders && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreateOpen(true)}
                className="gap-1.5 shadow-sm"
              >
                <Plus className="h-4 w-4" />
                New Order
              </Button>
            )}
          </div>
        }
      />

      {toast && (
        <div
          className={`mb-4 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* 4 KPI Cards matching Slide 5 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Live Orders"
          value={summary.live}
          subtitle="Active order book"
          icon={ClipboardList}
          accentColor="blue"
        />
        <StatCard
          title="Running"
          value={summary.running}
          subtitle="In production"
          icon={Clock}
          accentColor="amber"
        />
        <StatCard
          title="Ready"
          value={summary.ready}
          subtitle="Dispatch eligible"
          icon={CheckCircle2}
          accentColor="emerald"
        />
        <StatCard
          title="Blocked"
          value={summary.blocked}
          subtitle="Trims / buyer clarity"
          icon={ShieldAlert}
          accentColor="brand"
        />
      </div>

      {/* Filters */}
      <Card className="mb-4 border-slate-200/90">
        <CardContent className="p-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SO No, Buyer PO, customer, or design..."
              className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600"
            />
          </div>

          <select
            value={weaveFilter}
            onChange={(e) => setWeaveFilter(e.target.value)}
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Weaves</option>
            <option value="DOBBY">Dobby</option>
            <option value="JACQUARD">Jacquard</option>
          </select>

          <select
            value={dyeFilter}
            onChange={(e) => setDyeFilter(e.target.value)}
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Dyeing</option>
            <option value="FABRIC">Fabric</option>
            <option value="YARN">Yarn</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="LIVE">Live</option>
            <option value="RUNNING">Running</option>
            <option value="READY">Ready</option>
            <option value="BLOCKED">Blocked</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </CardContent>
      </Card>

      {/* Order Table */}
      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={ClipboardList}
              title="No Sales Orders Found"
              description="Create your first Order Master record to begin tracking yarn requirements and the 8-stage plant flow."
              actionLabel={canManageOrders ? "New Order" : undefined}
              onAction={canManageOrders ? () => setIsCreateOpen(true) : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">SO No</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Design &amp; Buyer PO</th>
                  <th className="py-2.5 px-3">Weave</th>
                  <th className="py-2.5 px-3">Dye</th>
                  <th className="py-2.5 px-3">Finish</th>
                  <th className="py-2.5 px-3 text-right">Order Pcs</th>
                  <th className="py-2.5 px-3">Dispatch Date</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orders.map((order) => {
                  const statusCfg =
                    STATUS_BADGE[order.status] || STATUS_BADGE.LIVE;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => router.push(`/orders/${order.id}`)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-900">
                        {order.soNumber}
                        {order.flowCheck.hasWarning && (
                          <AlertTriangle
                            className="inline ml-1.5 h-3.5 w-3.5 text-amber-600"
                            aria-label="Flow warning"
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {order.customer.name}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800 truncate max-w-[200px]">
                          {order.design}
                        </div>
                        {order.buyerPo && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {order.buyerPo}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={order.weave === "JACQUARD" ? "default" : "secondary"}
                        >
                          {order.weave === "JACQUARD" ? "Jacquard" : "Dobby"}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={order.dyeing === "YARN" ? "warning" : "brand"}
                        >
                          {order.dyeing === "YARN" ? "Yarn" : "Fabric"}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {order.finish === "VELOUR" ? "Velour (+Shear)" : "Non-velour"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {order.orderPcs.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                        {new Date(order.dispatchDate).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">
                        {order.currentStage}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant="outline"
                          className={`${statusCfg.className} font-medium`}
                        >
                          {statusCfg.label}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        <ChevronRight className="h-4 w-4 inline" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CreateOrderModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={async (payload) => {
          await createMutation.mutateAsync(payload);
        }}
        parties={parties}
        presets={presets}
        isLoading={createMutation.isPending}
      />
    </AppLayout>
  );
}
