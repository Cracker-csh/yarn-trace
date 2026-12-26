"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Download,
  RotateCw,
  Search,
  ClipboardList,
  Activity,
  Truck,
  Layers,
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
import { useDebounce } from "../../hooks/useDebounce";

export default function DprReportPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [date, setDate] = useState("");
  const [customerId, setCustomerId] = useState("ALL");
  const [toast, setToast] = useState<{ type: "error"; message: string } | null>(null);

  const { data: parties = [] } = useQuery<Party[]>({
    queryKey: ["parties"],
    queryFn: async () => (await apiClient.get("/parties")).data.data,
    staleTime: 300_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    rows: any[];
    summary: {
      ordersCount: number;
      totalOrderPcs: number;
      totalWovenPcs: number;
      totalDispatchedPcs: number;
      totalBalancePcs: number;
    };
  }>({
    queryKey: ["dpr", debouncedSearch, date, customerId],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (date) params.date = date;
      if (customerId !== "ALL") params.customerId = customerId;
      return (await apiClient.get("/plant-rollup/dpr", { params })).data.data;
    },
    staleTime: 180_000,
  });

  const handleExportExcel = async () => {
    try {
      const params: Record<string, string> = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (date) params.date = date;
      if (customerId !== "ALL") params.customerId = customerId;

      const res = await apiClient.get("/plant-rollup/dpr/export", {
        params,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `YarnTrace_Buyer_PO_DPR_${date || new Date().toISOString().split("T")[0]}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setToast({ type: "error", message: "Failed to export DPR Excel workbook." });
      setTimeout(() => setToast(null), 4000);
    }
  };

  const rows = data?.rows || [];
  const summary = data?.summary || {
    ordersCount: 0,
    totalOrderPcs: 0,
    totalWovenPcs: 0,
    totalDispatchedPcs: 0,
    totalBalancePcs: 0,
  };

  return (
    <AppLayout>
      <PageHeader
        title="DPR — Buyer-PO-Wise Daily Production Report"
        subtitle="Consolidated plant production report computed strictly from actual order, beam, weaving, stage WIP, and dispatch records."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
              <RotateCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={handleExportExcel} className="gap-1.5">
              <Download className="h-4 w-4" /> Export Excel
            </Button>
          </div>
        }
      />

      {toast && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {toast.message}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Active Buyer POs" value={summary.ordersCount} subtitle="Orders in DPR" icon={ClipboardList} accentColor="blue" />
        <StatCard title="Total Woven" value={summary.totalWovenPcs.toLocaleString()} subtitle={`of ${summary.totalOrderPcs.toLocaleString()} ordered`} icon={Activity} accentColor="amber" />
        <StatCard title="Dispatched" value={summary.totalDispatchedPcs.toLocaleString()} subtitle="Delivered pieces" icon={Truck} accentColor="emerald" />
        <StatCard title="Open Balance" value={summary.totalBalancePcs.toLocaleString()} subtitle="Remaining pieces" icon={Layers} accentColor="slate" />
      </div>

      <Card className="mb-4 border-slate-200/90">
        <CardContent className="p-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Buyer PO, SO No, Customer, or Design..."
              className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600"
            />
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700"
            title="Optional stage snapshot date"
          />
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Customers</option>
            {parties
              .filter((p) => !p.type || p.type === "CUSTOMER")
              .map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
          </select>
        </CardContent>
      </Card>

      <Card className="border-slate-200/90 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={FileSpreadsheet} title="No Orders for DPR" description="Create orders in Commercial → Orders to view the buyer-PO-wise DPR." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Buyer PO / SO</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3 text-right">Order Pcs</th>
                  <th className="py-2.5 px-3 text-right">Yarn Iss (kg)</th>
                  <th className="py-2.5 px-3 text-right">Beamed</th>
                  <th className="py-2.5 px-3 text-right">Woven (Eff)</th>
                  <th className="py-2.5 px-3 text-right">Fold</th>
                  <th className="py-2.5 px-3 text-right">Dyed</th>
                  <th className="py-2.5 px-3 text-right">Shear</th>
                  <th className="py-2.5 px-3 text-right">CSP</th>
                  <th className="py-2.5 px-3 text-right">Dispatched</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {rows.map((r) => (
                  <tr
                    key={r.salesOrderId}
                    onClick={() => router.push(`/orders/${r.salesOrderId}`)}
                    className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-semibold text-slate-900">{r.buyerPo}</div>
                      <div className="text-[11px] font-mono text-slate-500">SO {r.soNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-medium">{r.customerName}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.orderPcs.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.yarnIssuedKg.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.beamedPcs.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {r.wovenPcs.toLocaleString()}{" "}
                      <span className="text-[10px] text-slate-400">({r.loomEfficiencyPct}%)</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.greyFoldOutPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.dyedOutPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {r.shearedOutPcs === null ? (
                        <span className="text-slate-400">N/A</span>
                      ) : (
                        r.shearedOutPcs
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.cspPackedPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">{r.dispatchedPcs}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">{r.balancePcs}</td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline">{r.currentStage}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppLayout>
  );
}
