"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Grid, Plus, RotateCw, CheckCircle2, AlertTriangle, Activity } from "lucide-react";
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
import { SalesOrderSummaryItem } from "../../types/orders";
import { usePermissions } from "../../hooks/usePermissions";

export interface LoomAllocationRow {
  id: string;
  loomNumber: string;
  weekStart: string;
  soNumber: string;
  designGsm?: string | null;
  monPlanPcs: number;
  tuePlanPcs: number;
  wedPlanPcs: number;
  thuPlanPcs: number;
  friPlanPcs: number;
  satPlanPcs: number;
  sunPlanPcs: number;
  monActualPcs: number;
  tueActualPcs: number;
  wedActualPcs: number;
  thuActualPcs: number;
  friActualPcs: number;
  satActualPcs: number;
  sunActualPcs: number;
  totalPlanned: number;
  totalActual: number;
  planAt60Pct: number;
  beamReady: boolean;
  yarnStatus: string;
  efficiencyPct: number;
}

export default function LoomPlanPage() {
  const queryClient = useQueryClient();
  const { canManagePlant } = usePermissions();

  const [isAllocOpen, setIsAllocOpen] = useState(false);
  const [loomNumber, setLoomNumber] = useState("");
  const [weekStart, setWeekStart] = useState(() => new Date().toISOString().split("T")[0]);
  const [soNumber, setSoNumber] = useState("");
  const [monPlan, setMonPlan] = useState("130");
  const [tuePlan, setTuePlan] = useState("130");
  const [wedPlan, setWedPlan] = useState("130");
  const [thuPlan, setThuPlan] = useState("130");
  const [friPlan, setFriPlan] = useState("130");
  const [satPlan, setSatPlan] = useState("130");
  const [formError, setFormError] = useState<string | null>(null);

  const [editingActuals, setEditingActuals] = useState<LoomAllocationRow | null>(null);
  const [actualValues, setActualValues] = useState({
    monActualPcs: 0,
    tueActualPcs: 0,
    wedActualPcs: 0,
    thuActualPcs: 0,
    friActualPcs: 0,
    satActualPcs: 0,
    sunActualPcs: 0,
  });

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: ordersRes } = useQuery<{ orders: SalesOrderSummaryItem[] }>({
    queryKey: ["orders", "dropdown"],
    queryFn: async () => ({ orders: (await apiClient.get("/orders")).data.data }),
    enabled: isAllocOpen,
    staleTime: 180_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    allocations: LoomAllocationRow[];
    summary: {
      activeLooms: number;
      beamWaitCount: number;
      yarnShortCount: number;
      totalActualPcs: number;
      avgEfficiencyPct: number;
    };
  }>({
    queryKey: ["loom-plan"],
    queryFn: async () => (await apiClient.get("/loom-plan")).data.data,
    staleTime: 180_000,
  });

  const allocMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/loom-plan", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["loom-plan"] });
      queryClient.invalidateQueries({ queryKey: ["preparatory"] });
      setIsAllocOpen(false);
      showToast("success", res.data?.message || "Loom allocated successfully");
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || "Allocation rejected");
    },
  });

  const actualsMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      apiClient.patch(`/loom-plan/${id}/actuals`, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["loom-plan"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      setEditingActuals(null);
      showToast("success", res.data?.message || "Weaving output recorded");
    },
  });

  const allocations = data?.allocations || [];
  const summary = data?.summary || {
    activeLooms: 0,
    beamWaitCount: 0,
    yarnShortCount: 0,
    totalActualPcs: 0,
    avgEfficiencyPct: 0,
  };
  const orders = ordersRes?.orders || [];

  return (
    <AppLayout>
      <PageHeader
        title="Loom Plan — Weekly Schedule & Weaving"
        subtitle="Weekly loom × day allocation grid, gated by Beam-Ready & Yarn status; Efficiency % = Actual ÷ Plan@60% × 100."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
              <RotateCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManagePlant && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setFormError(null);
                  setIsAllocOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Allocate Loom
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
        <StatCard title="Active Loom Plans" value={summary.activeLooms} subtitle="Weekly loom rows" icon={Grid} accentColor="blue" />
        <StatCard title="Avg Efficiency" value={`${summary.avgEfficiencyPct}%`} subtitle="vs Plan @ 60%" icon={Activity} accentColor="emerald" />
        <StatCard title="Beam Wait" value={summary.beamWaitCount} subtitle="Not ready for weave" icon={AlertTriangle} accentColor="amber" />
        <StatCard title="Yarn Shortages" value={summary.yarnShortCount} subtitle="Orders short yarn" icon={AlertTriangle} accentColor="brand" />
      </div>

      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : allocations.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Grid}
              title="No Weekly Loom Allocations"
              description="Ensure a beam is marked READY in Preparatory, then allocate a loom to schedule weekly pieces."
              actionLabel={canManagePlant ? "Allocate Loom" : undefined}
              onAction={canManagePlant ? () => setIsAllocOpen(true) : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Loom</th>
                  <th className="py-2.5 px-3">SO &amp; Design</th>
                  <th className="py-2.5 px-3">Beam</th>
                  <th className="py-2.5 px-3">Yarn</th>
                  <th className="py-2.5 px-2 text-right">Mon</th>
                  <th className="py-2.5 px-2 text-right">Tue</th>
                  <th className="py-2.5 px-2 text-right">Wed</th>
                  <th className="py-2.5 px-2 text-right">Thu</th>
                  <th className="py-2.5 px-2 text-right">Fri</th>
                  <th className="py-2.5 px-2 text-right">Sat</th>
                  <th className="py-2.5 px-3 text-right">Actual / 60% Plan</th>
                  <th className="py-2.5 px-3 text-right">Eff %</th>
                  {canManagePlant && <th className="py-2.5 px-3 text-right">Weaving</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {allocations.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-900">{row.loomNumber}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-semibold text-slate-800">{row.soNumber}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[140px]">{row.designGsm || "—"}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant={row.beamReady ? "success" : "destructive"}>
                        {row.beamReady ? "Ready" : "Wait"}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant={row.yarnStatus === "OK" ? "secondary" : "warning"}>
                        {row.yarnStatus}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.monActualPcs || row.monPlanPcs}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.tueActualPcs || row.tuePlanPcs}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.wedActualPcs || row.wedPlanPcs}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.thuActualPcs || row.thuPlanPcs}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.friActualPcs || row.friPlanPcs}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{row.satActualPcs || row.satPlanPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <span className="font-semibold text-slate-900">{row.totalActual}</span>
                      <span className="text-slate-400"> / {row.planAt60Pct}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">
                      <span
                        className={
                          row.efficiencyPct >= 100
                            ? "text-emerald-700"
                            : row.efficiencyPct >= 85
                              ? "text-brand-700"
                              : "text-amber-700"
                        }
                      >
                        {row.efficiencyPct}%
                      </span>
                    </td>
                    {canManagePlant && (
                      <td className="py-2.5 px-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            setEditingActuals(row);
                            setActualValues({
                              monActualPcs: row.monActualPcs,
                              tueActualPcs: row.tueActualPcs,
                              wedActualPcs: row.wedActualPcs,
                              thuActualPcs: row.thuActualPcs,
                              friActualPcs: row.friActualPcs,
                              satActualPcs: row.satActualPcs,
                              sunActualPcs: row.sunActualPcs,
                            });
                          }}
                        >
                          Log Output
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Allocate Loom Modal */}
      <Dialog open={isAllocOpen} onOpenChange={setIsAllocOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Allocate Sales Order to Weekly Loom</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              allocMutation.mutate({
                loomNumber,
                weekStart,
                soNumber,
                monPlanPcs: Number(monPlan),
                tuePlanPcs: Number(tuePlan),
                wedPlanPcs: Number(wedPlan),
                thuPlanPcs: Number(thuPlan),
                friPlanPcs: Number(friPlan),
                satPlanPcs: Number(satPlan),
              });
            }}
            className="space-y-4 pt-2"
          >
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Loom No *</Label>
                <Input value={loomNumber} onChange={(e) => setLoomNumber(e.target.value)} placeholder="L-7" required className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Week Start *</Label>
                <Input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Sales Order *</Label>
                <select value={soNumber} onChange={(e) => setSoNumber(e.target.value)} required className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs">
                  <option value="">Select SO...</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.soNumber}>{o.soNumber} — {o.customer.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                ["Mon", monPlan, setMonPlan],
                ["Tue", tuePlan, setTuePlan],
                ["Wed", wedPlan, setWedPlan],
                ["Thu", thuPlan, setThuPlan],
                ["Fri", friPlan, setFriPlan],
                ["Sat", satPlan, setSatPlan],
              ].map(([lbl, val, setter]: any) => (
                <div key={lbl}>
                  <Label className="text-[11px] font-medium mb-1 block">{lbl}</Label>
                  <Input type="number" min={0} value={val} onChange={(e) => setter(e.target.value)} className="h-8 text-xs font-mono" />
                </div>
              ))}
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600">
                Weekly Total: <strong className="font-mono text-slate-900">{(Number(monPlan || 0) + Number(tuePlan || 0) + Number(wedPlan || 0) + Number(thuPlan || 0) + Number(friPlan || 0) + Number(satPlan || 0)).toLocaleString()} pcs</strong>
              </span>
              <span className="text-slate-600">
                Plan @ 60%: <strong className="font-mono text-brand-700">{Math.round((Number(monPlan || 0) + Number(tuePlan || 0) + Number(wedPlan || 0) + Number(thuPlan || 0) + Number(friPlan || 0) + Number(satPlan || 0)) * 0.6).toLocaleString()} pcs</strong>
              </span>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAllocOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={allocMutation.isPending}>
                {allocMutation.isPending ? "Checking..." : "Allocate Loom"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Weaving Output Modal */}
      <Dialog open={!!editingActuals} onOpenChange={() => setEditingActuals(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Daily Weaving Output — {editingActuals?.loomNumber} (SO {editingActuals?.soNumber})</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingActuals) return;
              actualsMutation.mutate({ id: editingActuals.id, payload: actualValues });
            }}
            className="space-y-4 pt-2"
          >
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {(
                [
                  ["Mon", "monActualPcs"],
                  ["Tue", "tueActualPcs"],
                  ["Wed", "wedActualPcs"],
                  ["Thu", "thuActualPcs"],
                  ["Fri", "friActualPcs"],
                  ["Sat", "satActualPcs"],
                  ["Sun", "sunActualPcs"],
                ] as const
              ).map(([lbl, key]) => (
                <div key={key}>
                  <Label className="text-[11px] font-medium mb-1 block">{lbl}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={actualValues[key]}
                    onChange={(e) =>
                      setActualValues((prev) => ({
                        ...prev,
                        [key]: Number(e.target.value || 0),
                      }))
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
            {editingActuals && (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-600">
                  Total Actual:{" "}
                  <strong className="font-mono text-slate-900">
                    {(
                      actualValues.monActualPcs +
                      actualValues.tueActualPcs +
                      actualValues.wedActualPcs +
                      actualValues.thuActualPcs +
                      actualValues.friActualPcs +
                      actualValues.satActualPcs +
                      actualValues.sunActualPcs
                    ).toLocaleString()}{" "}
                    pcs
                  </strong>
                </span>
                <span className="text-slate-600">
                  Live Eff % (vs {editingActuals.planAt60Pct} @ 60%):{" "}
                  <strong className="font-mono text-brand-700">
                    {editingActuals.planAt60Pct > 0
                      ? Math.round(
                          ((actualValues.monActualPcs +
                            actualValues.tueActualPcs +
                            actualValues.wedActualPcs +
                            actualValues.thuActualPcs +
                            actualValues.friActualPcs +
                            actualValues.satActualPcs +
                            actualValues.sunActualPcs) /
                            editingActuals.planAt60Pct) *
                            100
                        )
                      : 0}
                    %
                  </strong>
                </span>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingActuals(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={actualsMutation.isPending}>Save Weaving Output</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
