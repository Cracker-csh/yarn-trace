"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Truck,
  Plus,
  RotateCw,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Search,
  AlertCircle,
} from "lucide-react";
import AppLayout from "../../components/layout/AppLayout";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import EmptyState from "../../components/common/EmptyState";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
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
import { usePermissions } from "../../hooks/usePermissions";

interface DispatchPlanRow {
  salesOrderId: string;
  soNumber: string;
  buyerPo?: string | null;
  customerName: string;
  dispatchDate: string;
  orderPcs: number;
  packedPcs: number;
  dispatchedPcs: number;
  eligibleToDispatchPcs: number;
  trimsDisplay: string;
  buyerClarityOk: boolean;
  isReadyToDispatch: boolean;
  statusLabel: "Dispatched" | "Ready" | "Progress" | "Blocked";
  blocker: string | null;
}

export default function DispatchPage() {
  const queryClient = useQueryClient();
  const { canManageDispatch } = usePermissions();

  const [search, setSearch] = useState("");
  const [isDispatchOpen, setIsDispatchOpen] = useState(false);
  const [soNumber, setSoNumber] = useState("");
  const [dispatchedPcs, setDispatchedPcs] = useState("");
  const [manifestNumber, setManifestNumber] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data, isLoading, isFetching, refetch } = useQuery<{
    plan: DispatchPlanRow[];
    summary: {
      readyCount: number;
      progressCount: number;
      blockedCount: number;
      dispatchedCount: number;
    };
  }>({
    queryKey: ["dispatch", search],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      return (await apiClient.get("/dispatch", { params })).data.data;
    },
    staleTime: 180_000,
  });

  const dispatchMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/dispatch", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      setIsDispatchOpen(false);
      showToast("success", res.data?.message || "Dispatch recorded");
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || "Dispatch blocked");
    },
  });

  const plan = data?.plan || [];
  const summary = data?.summary || {
    readyCount: 0,
    progressCount: 0,
    blockedCount: 0,
    dispatchedCount: 0,
  };

  return (
    <AppLayout>
      <PageHeader
        title="Dispatch Plan"
        subtitle="Orders become Ready only when CSP Pack >= target, Trims are In-house, and Buyer Clarity is OK."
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
                  setIsDispatchOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Manifest / Dispatch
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
        <StatCard title="Ready" value={summary.readyCount} subtitle="Cleared for shipping" icon={CheckCircle2} accentColor="emerald" />
        <StatCard title="In Progress" value={summary.progressCount} subtitle="Awaiting pack/ordered trims" icon={Clock} accentColor="amber" />
        <StatCard title="Blocked" value={summary.blockedCount} subtitle="Trims / clarity hold" icon={ShieldAlert} accentColor="brand" />
        <StatCard title="Dispatched" value={summary.dispatchedCount} subtitle="Fully shipped" icon={Truck} accentColor="blue" />
      </div>

      <Card className="mb-4 border-slate-200/90">
        <CardContent className="p-3">
          <div className="relative max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SO No, Buyer PO, or customer..."
              className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : plan.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={Truck} title="No Orders in Dispatch Queue" description="Create Sales Orders and record CSP packing to schedule dispatches." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">SO No</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Due Date</th>
                  <th className="py-2.5 px-3 text-right">Packed / Order</th>
                  <th className="py-2.5 px-3 text-right">Remaining</th>
                  <th className="py-2.5 px-3 text-right">Dispatched</th>
                  <th className="py-2.5 px-3">Trims</th>
                  <th className="py-2.5 px-3">Buyer Clarity</th>
                  <th className="py-2.5 px-3">Exact Blocker</th>
                  <th className="py-2.5 px-3.5">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {plan.map((p) => {
                  const remainingPcs = Math.max(0, p.orderPcs - p.dispatchedPcs);
                  return (
                    <tr key={p.salesOrderId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-900">{p.soNumber}</td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">{p.customerName}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {new Date(p.dispatchDate).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {p.packedPcs.toLocaleString()} / {p.orderPcs.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                        {remainingPcs.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {p.dispatchedPcs.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={
                            p.trimsDisplay === "In-house"
                              ? "success"
                              : p.trimsDisplay === "Ordered"
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {p.trimsDisplay}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={p.buyerClarityOk ? "success" : "destructive"}>
                          {p.buyerClarityOk ? "OK" : "Pending"}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{p.blocker || "None"}</td>
                      <td className="py-2.5 px-3.5">
                        <Badge
                          variant={
                            p.statusLabel === "Ready" || p.statusLabel === "Dispatched"
                              ? "success"
                              : p.statusLabel === "Blocked"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {p.statusLabel}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={isDispatchOpen} onOpenChange={setIsDispatchOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Dispatch Shipment</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              dispatchMutation.mutate({
                soNumber,
                dispatchedPcs: Number(dispatchedPcs),
                manifestNumber: manifestNumber.trim() || undefined,
                vehicleNumber: vehicleNumber.trim() || undefined,
              });
            }}
            className="space-y-4 pt-2"
          >
            {formError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
            <div>
              <Label className="text-xs font-semibold mb-1 block">Sales Order (SO) *</Label>
              <select
                value={soNumber}
                onChange={(e) => {
                  const val = e.target.value;
                  setSoNumber(val);
                  const row = plan.find((r) => r.soNumber === val);
                  if (row) setDispatchedPcs(String(row.eligibleToDispatchPcs));
                }}
                required
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="">Select Order...</option>
                {plan.map((p) => (
                  <option key={p.salesOrderId} value={p.soNumber}>
                    {p.soNumber} — {p.customerName} (Eligible: {p.eligibleToDispatchPcs} pcs)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs font-semibold mb-1 block">Pieces to Dispatch *</Label>
              <Input type="number" min={1} value={dispatchedPcs} onChange={(e) => setDispatchedPcs(e.target.value)} required className="h-9 text-xs font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Manifest No</Label>
                <Input value={manifestNumber} onChange={(e) => setManifestNumber(e.target.value)} placeholder="MAN-01" className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Vehicle No</Label>
                <Input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="GJ-05-..." className="h-9 text-xs font-mono" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDispatchOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={dispatchMutation.isPending}>
                Confirm Dispatch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
