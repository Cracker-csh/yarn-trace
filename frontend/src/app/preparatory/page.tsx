"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ScrollText,
  Plus,
  RotateCw,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  Search,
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
import { SalesOrderSummaryItem } from "../../types/orders";
import { usePermissions } from "../../hooks/usePermissions";

interface BeamRow {
  id: string;
  salesOrderId: string;
  soNumber: string;
  beamNumber: string;
  beamType: "PILE" | "GROUND";
  split?: string | null;
  totalEnds: number;
  tapePerPc?: number | null;
  yarnCount: string;
  yarnCountNum: number;
  lengthMade: number;
  yarnConsumedKg: number;
  piecesEquivalent: number;
  isDirectWarp: boolean;
  status: "WARPING" | "SIZING_QUEUE" | "READY" | "ALLOCATED" | "CONSUMED";
  loomNumber?: string | null;
  remainingSoYarnBalanceKg: number;
}

export default function PreparatoryPage() {
  const queryClient = useQueryClient();
  const { canManagePlant } = usePermissions();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);

  const [soNumber, setSoNumber] = useState("");
  const [beamNumber, setBeamNumber] = useState("");
  const [beamType, setBeamType] = useState<"PILE" | "GROUND">("PILE");
  const [split, setSplit] = useState("");
  const [totalEnds, setTotalEnds] = useState("4200");
  const [tapePerPc, setTapePerPc] = useState("1.6");
  const [yarnCount, setYarnCount] = useState("1/10 KW");
  const [yarnCountNum, setYarnCountNum] = useState("10");
  const [lengthMade, setLengthMade] = useState("320");
  const [isDirectWarp, setIsDirectWarp] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [allotModalBeam, setAllotModalBeam] = useState<BeamRow | null>(null);
  const [loomNoInput, setLoomNoInput] = useState("");

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: ordersRes } = useQuery<{ orders: SalesOrderSummaryItem[] }>({
    queryKey: ["orders", "dropdown"],
    queryFn: async () => ({
      orders: (await apiClient.get("/orders")).data.data,
    }),
    enabled: isLogModalOpen,
    staleTime: 180_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    beams: BeamRow[];
    summary: {
      beamsToday: number;
      totalBeams: number;
      sizingQueue: number;
      readyForLoom: number;
      totalYarnConsumedKg: number;
    };
  }>({
    queryKey: ["preparatory", search, statusFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== "ALL") params.status = statusFilter;
      return (await apiClient.get("/preparatory", { params })).data.data;
    },
    staleTime: 180_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/preparatory", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["preparatory"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      setIsLogModalOpen(false);
      showToast("success", res.data?.message || "Beam logged successfully");
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || "Failed to log beam");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiClient.patch(`/preparatory/${id}/status`, { status }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["preparatory"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      showToast("success", res.data?.message || "Beam status updated");
    },
    onError: (err: any) => {
      showToast("error", err?.response?.data?.message || "Failed to update beam");
    },
  });

  const allotMutation = useMutation({
    mutationFn: ({ id, loomNumber }: { id: string; loomNumber: string }) =>
      apiClient.post(`/preparatory/${id}/allocate-loom`, { loomNumber }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["preparatory"] });
      queryClient.invalidateQueries({ queryKey: ["loom-plan"] });
      setAllotModalBeam(null);
      setLoomNoInput("");
      showToast("success", res.data?.message || "Beam allotted to loom");
    },
    onError: (err: any) => {
      showToast("error", err?.response?.data?.message || "Cannot allot beam");
    },
  });

  const previewYarnKg =
    Number(yarnCountNum) > 0 && Number(lengthMade) > 0 && Number(totalEnds) > 0
      ? ((Number(lengthMade) * Number(totalEnds)) / (Number(yarnCountNum) * 1693)).toFixed(2)
      : "0.00";

  const previewPieces =
    Number(tapePerPc) > 0 && Number(lengthMade) > 0
      ? Math.floor(Number(lengthMade) / Number(tapePerPc))
      : 0;

  const beams = data?.beams || [];
  const summary = data?.summary || {
    beamsToday: 0,
    totalBeams: 0,
    sizingQueue: 0,
    readyForLoom: 0,
    totalYarnConsumedKg: 0,
  };
  const orders = ordersRes?.orders || [];

  return (
    <AppLayout>
      <PageHeader
        title="Preparatory — Beams"
        subtitle="Warping and sizing — turns issued yarn into beams for looms (Yarn Used = Length × Ends ÷ (Count × 1693))."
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
                  setIsLogModalOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Log Beam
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
        <StatCard title="Beams Today" value={summary.beamsToday} subtitle={`${summary.totalBeams} total logged`} icon={ScrollText} accentColor="blue" />
        <StatCard title="Sizing Queue" value={summary.sizingQueue} subtitle="Direct-warp pending sizing" icon={Clock} accentColor="slate" />
        <StatCard title="Ready → Loom" value={summary.readyForLoom} subtitle="Cleared for allocation" icon={CheckCircle2} accentColor="emerald" />
        <StatCard title="Yarn Consumed" value={`${summary.totalYarnConsumedKg} kg`} subtitle="Calculated across beams" icon={Layers} accentColor="amber" />
      </div>

      <Card className="mb-5 border-slate-200/80">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SO No, Beam No, yarn count, or loom..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="WARPING">Warping</option>
            <option value="SIZING_QUEUE">Sizing Queue</option>
            <option value="READY">Ready</option>
            <option value="ALLOCATED">Allocated</option>
            <option value="CONSUMED">Consumed</option>
          </select>
        </CardContent>
      </Card>

      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : beams.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={ScrollText}
              title="No Beams Logged Yet"
              description="Log a Pile or Ground beam against a Sales Order to compute yarn consumed and feed Loom Plan."
              actionLabel={canManagePlant ? "Log Beam" : undefined}
              onAction={canManagePlant ? () => setIsLogModalOpen(true) : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">SO No</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Beam No</th>
                  <th className="py-2.5 px-3">Count &amp; Ends</th>
                  <th className="py-2.5 px-3 text-right">Length (m)</th>
                  <th className="py-2.5 px-3 text-right">Yarn Used</th>
                  <th className="py-2.5 px-3 text-right">SO Bal (kg)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Loom</th>
                  {canManagePlant && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {beams.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-900">{b.soNumber}</td>
                    <td className="py-2.5 px-3">
                      <Badge
                        variant={b.beamType === "PILE" ? "warning" : "secondary"}
                      >
                        {b.beamType === "PILE" ? "Pile" : "Ground"}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-800">{b.beamNumber}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {b.yarnCount} · <span className="font-mono">{b.totalEnds}</span> ends
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{b.lengthMade}m</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                      {b.yarnConsumedKg.toFixed(2)} kg
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {b.remainingSoYarnBalanceKg.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        variant={
                          b.status === "READY"
                            ? "success"
                            : b.status === "ALLOCATED"
                              ? "brand"
                              : "warning"
                        }
                      >
                        {b.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {b.loomNumber || "—"}
                    </td>
                    {canManagePlant && (
                      <td className="py-2.5 px-3.5 text-right space-x-1.5">
                        {(b.status === "SIZING_QUEUE" || b.status === "WARPING") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => statusMutation.mutate({ id: b.id, status: "READY" })}
                          >
                            Mark Ready
                          </Button>
                        )}
                        {b.status === "READY" && (
                          <Button
                            size="sm"
                            variant="primary"
                            className="h-7 px-2.5 text-[11px] gap-1"
                            onClick={() => {
                              setAllotModalBeam(b);
                              setLoomNoInput("");
                            }}
                          >
                            Allot <ArrowRight className="h-3 w-3" />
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

      {/* Log Beam Modal */}
      <Dialog open={isLogModalOpen} onOpenChange={setIsLogModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Log Warping / Sizing Beam</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              createMutation.mutate({
                soNumber,
                beamNumber,
                beamType,
                split: split || undefined,
                totalEnds: Number(totalEnds),
                tapePerPc: tapePerPc ? Number(tapePerPc) : undefined,
                yarnCount,
                yarnCountNum: Number(yarnCountNum),
                lengthMade: Number(lengthMade),
                isDirectWarp,
              });
            }}
            className="space-y-4 pt-2"
          >
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Sales Order (SO) *</Label>
                <select
                  value={soNumber}
                  onChange={(e) => setSoNumber(e.target.value)}
                  required
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="">Select Order...</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.soNumber}>
                      {o.soNumber} — {o.customer.name} ({o.orderPcs} pcs)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Beam Number *</Label>
                <Input
                  value={beamNumber}
                  onChange={(e) => setBeamNumber(e.target.value)}
                  placeholder="e.g. B-14"
                  required
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Beam Type *</Label>
                <select
                  value={beamType}
                  onChange={(e) => setBeamType(e.target.value as "PILE" | "GROUND")}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="PILE">Pile</option>
                  <option value="GROUND">Ground</option>
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Yarn Count Label *</Label>
                <Input
                  value={yarnCount}
                  onChange={(e) => {
                    const nextLabel = e.target.value;
                    setYarnCount(nextLabel);
                    const plyMatch = nextLabel.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
                    if (plyMatch) {
                      const ply = Number(plyMatch[1]);
                      const single = Number(plyMatch[2]);
                      if (ply > 0 && single > 0) {
                        setYarnCountNum(String(Number((single / ply).toFixed(4))));
                      }
                    } else {
                      const singleMatch = nextLabel.match(/(\d+(?:\.\d+)?)/);
                      if (singleMatch && Number(singleMatch[1]) > 0) {
                        setYarnCountNum(singleMatch[1]);
                      }
                    }
                  }}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Count (Ne numeric) *</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={yarnCountNum}
                  onChange={(e) => setYarnCountNum(e.target.value)}
                  required
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Total Ends *</Label>
                <Input type="number" value={totalEnds} onChange={(e) => setTotalEnds(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Length Made (m) *</Label>
                <Input type="number" step="0.01" value={lengthMade} onChange={(e) => setLengthMade(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Tape / Pc (m)</Label>
                <Input type="number" step="0.01" value={tapePerPc} onChange={(e) => setTapePerPc(e.target.value)} className="h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">Split</Label>
                <Input value={split} onChange={(e) => setSplit(e.target.value)} placeholder="e.g. 1/2" className="h-9 text-xs" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isDirectWarp}
                onChange={(e) => setIsDirectWarp(e.target.checked)}
                className="rounded border-slate-300"
              />
              Direct-warp beam (send to Sizing Queue before Ready)
            </label>

            <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  Calculated Yarn Consumed:
                </span>
                <strong className="font-mono font-semibold text-brand-700 tabular-nums">{previewYarnKg} kg</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  Piece Equivalent:
                </span>
                <strong className="font-mono font-semibold text-slate-900 tabular-nums">{previewPieces} pcs</strong>
              </div>
              <div className="pt-1 border-t border-slate-200/80 text-[11px] font-mono text-slate-500">
                Formula: ({lengthMade || 0}m × {totalEnds || 0} ends) ÷ ({yarnCountNum || 0} Ne × 1693)
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsLogModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Saving..." : "Log Beam"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Allocate Loom Modal */}
      <Dialog open={!!allotModalBeam} onOpenChange={() => setAllotModalBeam(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Allot Beam {allotModalBeam?.beamNumber} to Loom</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!allotModalBeam || !loomNoInput.trim()) return;
              allotMutation.mutate({ id: allotModalBeam.id, loomNumber: loomNoInput.trim() });
            }}
            className="space-y-4 pt-2"
          >
            <div>
              <Label className="text-xs font-semibold mb-1 block">Loom Number</Label>
              <Input
                value={loomNoInput}
                onChange={(e) => setLoomNoInput(e.target.value)}
                placeholder="e.g. L-7"
                required
                className="h-9 text-xs font-mono"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAllotModalBeam(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={allotMutation.isPending}>Allot Loom</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
