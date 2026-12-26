"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Layers,
  Plus,
  RotateCw,
  Search,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Tag,
} from "lucide-react";
import AppLayout from "../layout/AppLayout";
import PageHeader from "../common/PageHeader";
import StatCard from "../common/StatCard";
import EmptyState from "../common/EmptyState";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Skeleton } from "../ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../ui/dialog";
import { apiClient } from "../../lib/axios";
import { SalesOrderSummaryItem } from "../../types/orders";
import { usePermissions } from "../../hooks/usePermissions";

export type StageType = "GREY_FOLDING" | "DYEING" | "SHEARING" | "CSP";

interface StageRowItem {
  id: string;
  soNumber: string;
  stage: StageType;
  date: string;
  route?: "FABRIC" | "YARN" | null;
  subStep?: "CUT" | "STITCH" | "PACK" | null;
  lotShade?: string | null;
  openingPcs: number;
  inPcs: number;
  outPcs: number;
  rejectsPcs: number;
  wipPcs: number;
  remarks?: string | null;
  salesOrder?: {
    design: string;
    customer?: { name: string };
  };
}

interface StageWipLedgerProps {
  stage: StageType;
  title: string;
  subtitle: string;
  hasDyeingRoute?: boolean;
  hasSubSteps?: boolean;
}

export default function StageWipLedger({
  stage,
  title,
  subtitle,
  hasDyeingRoute = false,
  hasSubSteps = false,
}: StageWipLedgerProps) {
  const queryClient = useQueryClient();
  const { canManagePlant } = usePermissions();

  const [search, setSearch] = useState("");
  const [routeFilter, setRouteFilter] = useState<"ALL" | "FABRIC" | "YARN">("ALL");
  const [subStepFilter, setSubStepFilter] = useState<"ALL" | "CUT" | "STITCH" | "PACK">("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [soNumber, setSoNumber] = useState("");
  const [route, setRoute] = useState<"FABRIC" | "YARN">("FABRIC");
  const [subStep, setSubStep] = useState<"CUT" | "STITCH" | "PACK">("PACK");
  const [lotShade, setLotShade] = useState("");
  const [inPcs, setInPcs] = useState("");
  const [outPcs, setOutPcs] = useState("");
  const [rejectsPcs, setRejectsPcs] = useState("0");
  const [remarks, setRemarks] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: ordersRes } = useQuery<{ orders: SalesOrderSummaryItem[] }>({
    queryKey: ["orders", "dropdown"],
    queryFn: async () => ({ orders: (await apiClient.get("/orders")).data.data }),
    enabled: isModalOpen,
    staleTime: 180_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    rows: StageRowItem[];
    summary: {
      inWip: number;
      outToday: number;
      totalOut: number;
      totalRejects: number;
      rejectRatePct: number;
      lotsCount: number;
    };
  }>({
    queryKey: ["stages", stage, routeFilter, subStepFilter, search],
    queryFn: async () => {
      const params: Record<string, string> = { stage };
      if (hasDyeingRoute && routeFilter !== "ALL") params.route = routeFilter;
      if (hasSubSteps && subStepFilter !== "ALL") params.subStep = subStepFilter;
      if (search.trim()) params.search = search.trim();
      return (await apiClient.get("/stages", { params })).data.data;
    },
    staleTime: 180_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/stages", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["stages"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dispatch"] });
      setIsModalOpen(false);
      showToast("success", res.data?.message || "Stage entry recorded");
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || "Failed to log stage movement");
    },
  });

  const rows = data?.rows || [];
  const summary = data?.summary || {
    inWip: 0,
    outToday: 0,
    totalOut: 0,
    totalRejects: 0,
    rejectRatePct: 0,
    lotsCount: 0,
  };
  const orders = (ordersRes?.orders || []).filter(
    (o) => stage !== "SHEARING" || o.finish === "VELOUR"
  );

  return (
    <AppLayout>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-2">
            {hasDyeingRoute && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                {(["ALL", "FABRIC", "YARN"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRouteFilter(r)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      routeFilter === r
                        ? "bg-brand-600 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {r === "ALL" ? "Fab ▸ Yarn" : r === "FABRIC" ? "Fabric" : "Yarn"}
                  </button>
                ))}
              </div>
            )}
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
                  setIsModalOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Log Movement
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

      {/* 4 KPI cards matching Slide 9 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="In WIP" value={summary.inWip.toLocaleString()} subtitle="pcs currently in stage" icon={Layers} accentColor="blue" />
        <StatCard title="Out Today" value={summary.outToday.toLocaleString()} subtitle={`${summary.totalOut.toLocaleString()} total out`} icon={CheckCircle2} accentColor="emerald" />
        <StatCard title="Rejects" value={summary.totalRejects.toLocaleString()} subtitle={`${summary.rejectRatePct}% reject rate`} icon={XCircle} accentColor="amber" />
        <StatCard title="Lots / Shades" value={summary.lotsCount} subtitle="distinct lots tracked" icon={Tag} accentColor="slate" />
      </div>

      <Card className="mb-4 border-slate-200/90">
        <CardContent className="p-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SO No or Lot / Shade..."
              className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600"
            />
          </div>
          {hasSubSteps && (
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
              {(["ALL", "CUT", "STITCH", "PACK"] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setSubStepFilter(step)}
                  className={`px-2.5 py-1 rounded font-medium transition-colors ${
                    subStepFilter === step
                      ? "bg-white text-slate-900 shadow-card"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {step === "ALL" ? "All Steps" : step === "CUT" ? "Cut" : step === "STITCH" ? "Stitch" : "Pack"}
                </button>
              ))}
            </div>
          )}
          <div className="ml-auto text-[11px] font-mono text-slate-500">
            WIP = Opening + In − Out − Rejects
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Layers}
              title={`No ${title} Movements Yet`}
              description="Log pieces moving In, Out, and Rejects for an active Sales Order. Input cannot exceed the prior stage's output."
              actionLabel={canManagePlant ? "Log Movement" : undefined}
              onAction={canManagePlant ? () => setIsModalOpen(true) : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">SO No</th>
                  <th className="py-2.5 px-3">Date</th>
                  {hasDyeingRoute && <th className="py-2.5 px-3">Route</th>}
                  {hasSubSteps && <th className="py-2.5 px-3">Sub-Step</th>}
                  <th className="py-2.5 px-3">Lot / Shade</th>
                  <th className="py-2.5 px-3 text-right">Opening</th>
                  <th className="py-2.5 px-3 text-right">In (pcs)</th>
                  <th className="py-2.5 px-3 text-right">Out (pcs)</th>
                  <th className="py-2.5 px-3 text-right">Rejects</th>
                  <th className="py-2.5 px-3.5 text-right">WIP Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3.5">
                      <div className="font-mono font-semibold text-slate-900">{r.soNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.salesOrder?.customer?.name || ""}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {new Date(r.date).toLocaleDateString()}
                    </td>
                    {hasDyeingRoute && (
                      <td className="py-2.5 px-3">
                        <Badge variant={r.route === "YARN" ? "warning" : "brand"}>
                          {r.route === "YARN" ? "Yarn Dye" : "Fabric Dye"}
                        </Badge>
                      </td>
                    )}
                    {hasSubSteps && (
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={
                            r.subStep === "PACK"
                              ? "success"
                              : r.subStep === "STITCH"
                                ? "brand"
                                : "secondary"
                          }
                        >
                          {r.subStep || "PACK"}
                        </Badge>
                      </td>
                    )}
                    <td className="py-2.5 px-3 font-mono text-slate-700">{r.lotShade || "—"}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">{r.openingPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900">{r.inPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">{r.outPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-red-700">{r.rejectsPcs}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-900">{r.wipPcs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Log Movement Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Log {title} Movement</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              createMutation.mutate({
                soNumber,
                stage,
                route: hasDyeingRoute ? route : undefined,
                subStep: hasSubSteps ? subStep : undefined,
                lotShade: lotShade.trim() || undefined,
                inPcs: Number(inPcs || 0),
                outPcs: Number(outPcs || 0),
                rejectsPcs: Number(rejectsPcs || 0),
                remarks: remarks.trim() || undefined,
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Sales Order (SO) *</Label>
                <select
                  value={soNumber}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSoNumber(val);
                    const found = orders.find((o) => o.soNumber === val);
                    if (found && hasDyeingRoute) {
                      setRoute(found.dyeing);
                    }
                  }}
                  required
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="">Select Order...</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.soNumber}>
                      {o.soNumber} — {o.customer.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1 block">Lot / Shade</Label>
                <Input
                  value={lotShade}
                  onChange={(e) => setLotShade(e.target.value)}
                  placeholder="e.g. D-221"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            {hasDyeingRoute && (
              <div>
                <Label className="text-xs font-semibold mb-1 block">Dyeing Route *</Label>
                <select
                  value={route}
                  onChange={(e) => setRoute(e.target.value as "FABRIC" | "YARN")}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="FABRIC">Fabric Dyeing</option>
                  <option value="YARN">Yarn Dyeing</option>
                </select>
              </div>
            )}

            {hasSubSteps && (
              <div>
                <Label className="text-xs font-semibold mb-1 block">CSP Sub-step *</Label>
                <select
                  value={subStep}
                  onChange={(e) => setSubStep(e.target.value as any)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="CUT">Cut</option>
                  <option value="STITCH">Stitch</option>
                  <option value="PACK">Pack (Ready for Dispatch)</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-medium mb-1 block">In (pcs) *</Label>
                <Input type="number" min={0} value={inPcs} onChange={(e) => setInPcs(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-medium mb-1 block">Out (pcs) *</Label>
                <Input type="number" min={0} value={outPcs} onChange={(e) => setOutPcs(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-medium mb-1 block">Rejects</Label>
                <Input type="number" min={0} value={rejectsPcs} onChange={(e) => setRejectsPcs(e.target.value)} className="h-9 text-xs font-mono" />
              </div>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600">Net Entry WIP Change (In − Out − Rejects)</span>
              <strong className="font-mono font-semibold text-slate-900">
                {(Number(inPcs || 0) - Number(outPcs || 0) - Number(rejectsPcs || 0)).toLocaleString()} pcs
              </strong>
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">Remarks</Label>
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional shift / operator note" className="h-9 text-xs" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Saving..." : "Save Entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
