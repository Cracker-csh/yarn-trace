"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tag, Plus, RotateCw, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import AppLayout from "../../components/layout/AppLayout";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import EmptyState from "../../components/common/EmptyState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Skeleton } from "../../components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import { apiClient } from "../../lib/axios";
import { SalesOrderSummaryItem } from "../../types/orders";
import { usePermissions } from "../../hooks/usePermissions";

export default function TrimsPage() {
  const queryClient = useQueryClient();
  const { canManageDispatch } = usePermissions();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [soNumber, setSoNumber] = useState("");
  const [trimItem, setTrimItem] = useState("");
  const [status, setStatus] = useState<"PENDING" | "ORDERED" | "IN_HOUSE">("PENDING");
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: ordersRes } = useQuery<{ orders: SalesOrderSummaryItem[] }>({
    queryKey: ["orders", "dropdown"],
    queryFn: async () => ({ orders: (await apiClient.get("/orders")).data.data }),
    enabled: isAddOpen,
    staleTime: 180_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    trims: any[];
    summary: { total: number; pending: number; ordered: number; inHouse: number };
  }>({
    queryKey: ["trims"],
    queryFn: async () => (await apiClient.get("/dispatch/trims")).data.data,
    staleTime: 180_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/dispatch/trims", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["trims"] });
      queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      setIsAddOpen(false);
      setTrimItem("");
      setFormError(null);
      showToast("success", res.data?.message || "Trim added successfully");
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || "Failed to add trim item");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status: nextStatus }: { id: string; status: string }) =>
      apiClient.patch(`/dispatch/trims/${id}`, { status: nextStatus }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["trims"] });
      queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      showToast("success", res.data?.message || "Trim status updated");
    },
    onError: (err: any) => {
      showToast("error", err?.response?.data?.message || "Failed to update trim status");
    },
  });

  const trims = data?.trims || [];
  const summary = data?.summary || { total: 0, pending: 0, ordered: 0, inHouse: 0 };
  const orders = ordersRes?.orders || [];

  return (
    <AppLayout>
      <PageHeader
        title="Trims & Order Blockers"
        subtitle="Track packing labels, polybags, and accessories per Sales Order; non-in-house trims gate dispatch."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
              <RotateCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManageDispatch && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setFormError(null);
                  setIsAddOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Add Trim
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Trims" value={summary.total} subtitle="Across active orders" icon={Tag} accentColor="blue" />
        <StatCard title="Pending" value={summary.pending} subtitle="Blocking order" icon={ShieldAlert} accentColor="brand" />
        <StatCard title="Ordered" value={summary.ordered} subtitle="In transit from supplier" icon={Clock} accentColor="amber" />
        <StatCard title="In-House" value={summary.inHouse} subtitle="Cleared for dispatch" icon={CheckCircle2} accentColor="emerald" />
      </div>

      <Card className="border-slate-200/80 overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : trims.length === 0 ? (
          <EmptyState
            icon={Tag}
            title="No Trim Items Tracked"
            description="Add trims (labels, hang tags, cartons) linked to Sales Orders so dispatch readiness gates can verify them."
            actionLabel={canManageDispatch ? "Add Trim" : undefined}
            onAction={canManageDispatch ? () => { setFormError(null); setIsAddOpen(true); } : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">SO</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Trim Item</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">In-House Date</th>
                  {canManageDispatch && <th className="py-3 px-4 text-right">Update</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trims.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{t.soNumber}</td>
                    <td className="py-3 px-3 text-slate-700">{t.salesOrder?.customer?.name || "—"}</td>
                    <td className="py-3 px-3 font-medium text-slate-800">{t.trimItem}</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant="outline"
                        className={
                          t.status === "IN_HOUSE"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : t.status === "ORDERED"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-red-50 text-red-700 border-red-200"
                        }
                      >
                        {t.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-slate-600 tabular-nums">
                      {t.inHouseDate ? new Date(t.inHouseDate).toLocaleDateString() : "—"}
                    </td>
                    {canManageDispatch && (
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {t.status === "PENDING" && (
                          <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => updateMutation.mutate({ id: t.id, status: "ORDERED" })}>
                            Mark Ordered
                          </Button>
                        )}
                        {t.status !== "IN_HOUSE" && (
                          <Button size="sm" variant="primary" className="h-7 text-[11px]" onClick={() => updateMutation.mutate({ id: t.id, status: "IN_HOUSE" })}>
                            Mark In-House
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Trim Item to Order</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({ soNumber, trimItem, status });
            }}
            className="space-y-4 pt-2"
          >
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}
            <div>
              <Label className="text-xs font-semibold mb-1 block">Sales Order *</Label>
              <select value={soNumber} onChange={(e) => setSoNumber(e.target.value)} required className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs">
                <option value="">Select Order...</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.soNumber}>{o.soNumber} — {o.customer.name}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs font-semibold mb-1 block">Trim Description *</Label>
              <Input value={trimItem} onChange={(e) => setTrimItem(e.target.value)} placeholder="e.g. Wash Care & Brand Label" required className="h-9 text-xs" />
            </div>
            <div>
              <Label className="text-xs font-semibold mb-1 block">Initial Status</Label>
              <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs">
                <option value="PENDING">Pending</option>
                <option value="ORDERED">Ordered</option>
                <option value="IN_HOUSE">In-House</option>
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={createMutation.isPending}>Add Trim</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
