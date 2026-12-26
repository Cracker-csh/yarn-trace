"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShoppingBag,
  Plus,
  RotateCw,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Search,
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
import { Party } from "../../types/inventory";
import dynamic from "next/dynamic";
import { usePermissions } from "../../hooks/usePermissions";

const CreatePOModal = dynamic(
  () => import("../../components/purchase-orders/CreatePOModal"),
  { ssr: false }
);

interface NetToProcureRow {
  yarnCount: string;
  requiredOutstandingKg: number;
  availableStockKg: number;
  netToProcureKg: number;
  surplusKg: number;
  isCovered: boolean;
  pendingLines: number;
  references: string[];
}

export default function ProcurementPage() {
  const queryClient = useQueryClient();
  const { canManagePurchaseOrders } = usePermissions();

  const [search, setSearch] = useState("");
  const [isRaiseOpen, setIsRaiseOpen] = useState(false);
  const [prefillPo, setPrefillPo] = useState<any>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: parties = [] } = useQuery<Party[]>({
    queryKey: ["parties"],
    queryFn: async () => (await apiClient.get("/parties")).data.data,
    enabled: isRaiseOpen,
    staleTime: 300_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    rows: NetToProcureRow[];
    summary: {
      shortCounts: number;
      totalToBuyKg: number;
      coveredCounts: number;
      openPendingLines: number;
    };
  }>({
    queryKey: ["procurement", "net-to-procure", search],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      return (
        await apiClient.get("/plant-rollup/net-to-procure", { params })
      ).data.data;
    },
    staleTime: 180_000,
  });

  const createPoMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post("/purchase-orders", payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      setIsRaiseOpen(false);
      setPrefillPo(null);
      showToast("success", res.data?.message || "Purchase Order created");
    },
    onError: (err: any) => {
      showToast("error", err?.response?.data?.message || "Failed to create Purchase Order");
    },
  });

  const rows = data?.rows || [];
  const summary = data?.summary || {
    shortCounts: 0,
    totalToBuyKg: 0,
    coveredCounts: 0,
    openPendingLines: 0,
  };

  const openRaisePoForShortfalls = (singleRow?: NetToProcureRow) => {
    const shortRows = singleRow
      ? [singleRow]
      : rows.filter((r) => !r.isCovered && r.netToProcureKg > 0);
    const ts = Date.now().toString().slice(-4);
    setPrefillPo({
      id: "",
      poNumber: `PO-PROC-${ts}`,
      partyId: parties.find((p) => p.type === "SUPPLIER")?.id || parties[0]?.id || "",
      orderDate: new Date().toISOString().split("T")[0],
      deliveryDue: "",
      remarks: "Generated from Net to Procure shortfall calculation",
      status: "ACTIVE",
      requirements:
        shortRows.length > 0
          ? shortRows.map((r) => ({
              yarnCount: r.yarnCount,
              purpose: "GENERAL",
              requiredKg: r.netToProcureKg,
              notes: `Net shortfall for refs: ${r.references.join(", ")}`,
            }))
          : [{ yarnCount: "", purpose: "PILE", requiredKg: 0 }],
    });
    setIsRaiseOpen(true);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Procurement — Net to Procure"
        subtitle="Count-wise comparison: Net to Procure = Outstanding Required − Available Stock (All Locations)."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
              <RotateCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManagePurchaseOrders && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => openRaisePoForShortfalls()}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Raise PO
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
        <StatCard title="Short Counts" value={summary.shortCounts} subtitle="Require procurement" icon={AlertTriangle} accentColor="brand" />
        <StatCard title="To Buy" value={`${summary.totalToBuyKg.toLocaleString()} kg`} subtitle="Net shortfall across counts" icon={ShoppingBag} accentColor="amber" />
        <StatCard title="Covered Counts" value={summary.coveredCounts} subtitle="Available >= required" icon={CheckCircle2} accentColor="emerald" />
        <StatCard title="Open Lines" value={summary.openPendingLines} subtitle="Pending SO/PO lines" icon={Layers} accentColor="blue" />
      </div>

      <Card className="mb-5 border-slate-200/80">
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search yarn count or SO/PO reference..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="No Open Yarn Requirements"
            description="Add yarn requirements on Orders or Purchase Orders to evaluate count-wise shortfalls."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Yarn Count</th>
                  <th className="py-3 px-3 text-right">Required Outstanding (KG)</th>
                  <th className="py-3 px-3 text-right">Available (All Loc. KG)</th>
                  <th className="py-3 px-3 text-right">Net to Procure</th>
                  <th className="py-3 px-3 text-right">Pending Lines</th>
                  <th className="py-3 px-3">Linked SO / POs</th>
                  {canManagePurchaseOrders && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.yarnCount} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">{r.yarnCount}</td>
                    <td className="py-3 px-3 text-right font-mono">{r.requiredOutstandingKg.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-700">{r.availableStockKg.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right">
                      {r.isCovered ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold">
                          covered
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 font-mono font-bold">
                          {r.netToProcureKg.toLocaleString()} kg
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{r.pendingLines}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                      {r.references.slice(0, 4).join(", ")}
                      {r.references.length > 4 ? ` +${r.references.length - 4}` : ""}
                    </td>
                    {canManagePurchaseOrders && (
                      <td className="py-3 px-4 text-right">
                        {!r.isCovered && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => openRaisePoForShortfalls(r)}
                          >
                            Raise PO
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

      {isRaiseOpen && (
        <CreatePOModal
          isOpen={isRaiseOpen}
          onClose={() => {
            setIsRaiseOpen(false);
            setPrefillPo(null);
          }}
          onSubmit={async (values) => {
            await createPoMutation.mutateAsync(values);
          }}
          parties={parties}
          isLoading={createPoMutation.isPending}
          initialData={prefillPo}
        />
      )}
    </AppLayout>
  );
}
