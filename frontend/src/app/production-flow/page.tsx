"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  GitBranch,
  Search,
  AlertTriangle,
  RotateCw,
  CheckCircle2,
  ClipboardList,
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
import { ComputedOrderFlow, SpineStageMetric } from "../../types/orders";

export default function ProductionFlowPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [customerId, setCustomerId] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [warningsOnly, setWarningsOnly] = useState(false);

  const { data: parties = [] } = useQuery<Party[]>({
    queryKey: ["parties"],
    queryFn: async () => (await apiClient.get("/parties")).data.data,
    staleTime: 300_000,
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    rows: ComputedOrderFlow[];
    summary: {
      totalOrders: number;
      flowWarningsCount: number;
      runningCount: number;
      readyCount: number;
      blockedCount: number;
      dispatchedCount: number;
    };
  }>({
    queryKey: [
      "production-flow",
      debouncedSearch,
      customerId,
      stageFilter,
      warningsOnly,
    ],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (customerId !== "ALL") params.customerId = customerId;
      if (stageFilter !== "ALL") params.stage = stageFilter;
      if (warningsOnly) params.warningsOnly = "true";
      const res = await apiClient.get("/production-flow", { params });
      return res.data.data;
    },
    staleTime: 180_000,
  });

  const rows = data?.rows || [];
  const summary = data?.summary || {
    totalOrders: 0,
    flowWarningsCount: 0,
    runningCount: 0,
    readyCount: 0,
    blockedCount: 0,
    dispatchedCount: 0,
  };

  const renderStageCell = (metric: SpineStageMetric) => {
    if (!metric.applicable) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-400">
          N/A
        </span>
      );
    }
    if (metric.status === "DONE") {
      return (
        <span
          title={`${metric.completed.toLocaleString()} / ${metric.target.toLocaleString()} ${metric.unit}`}
          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
        >
          ✓
        </span>
      );
    }
    if (metric.status === "IN_PROGRESS") {
      return (
        <span
          title={`${metric.completed.toLocaleString()} / ${metric.target.toLocaleString()} ${metric.unit}`}
          className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold font-mono bg-amber-50 text-amber-700 border border-amber-200"
        >
          {metric.displayValue}
        </span>
      );
    }
    return <span className="text-slate-300 font-mono">—</span>;
  };

  return (
    <AppLayout>
      <PageHeader
        title="Production Flow"
        subtitle="Central 8-stage pieces spine — one row per Sales Order, automatically reading live stage modules."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant={warningsOnly ? "primary" : "outline"}
              size="sm"
              onClick={() => setWarningsOnly((v) => !v)}
              className={`gap-1.5 font-semibold ${
                summary.flowWarningsCount > 0 && !warningsOnly
                  ? "bg-brand-600 text-white hover:bg-brand-700 border-brand-600"
                  : ""
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              flow {summary.flowWarningsCount}
            </Button>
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
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Tracked Orders"
          value={summary.totalOrders}
          subtitle="Active spine rows"
          icon={ClipboardList}
          accentColor="blue"
        />
        <StatCard
          title="In Production"
          value={summary.runningCount}
          subtitle="Across stages"
          icon={GitBranch}
          accentColor="amber"
        />
        <StatCard
          title="Ready / Dispatched"
          value={summary.readyCount + summary.dispatchedCount}
          subtitle="CSP complete or shipped"
          icon={CheckCircle2}
          accentColor="emerald"
        />
        <StatCard
          title="Flow Warnings"
          value={summary.flowWarningsCount}
          subtitle="Stage > feeding stage"
          icon={AlertTriangle}
          accentColor="brand"
        />
      </div>

      <Card className="mb-5 border-slate-200/80">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by SO, Buyer PO, customer, or design..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Customers</option>
            {parties
              .filter((p) => !p.type || p.type === "CUSTOMER")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Current Stages</option>
            <option value="Order Live">Order Live</option>
            <option value="Yarn">Yarn</option>
            <option value="Beaming">Beaming</option>
            <option value="Weaving">Weaving</option>
            <option value="Grey Folding">Grey Folding</option>
            <option value="Dyeing">Dyeing</option>
            <option value="Shearing">Shearing</option>
            <option value="CSP">CSP</option>
            <option value="Dispatch">Dispatch (Partial)</option>
            <option value="Dispatched">Dispatched</option>
          </select>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No Orders in Production Flow"
            description="Create a Sales Order in Commercial → Orders to track it across all 8 stages."
            actionLabel="Go to Orders"
            onAction={() => router.push("/orders")}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">SO</th>
                  <th className="py-3 px-3 text-center">1. Yarn</th>
                  <th className="py-3 px-3 text-center">2. Beam</th>
                  <th className="py-3 px-3 text-center">3. Woven</th>
                  <th className="py-3 px-3 text-center">4. Grey Fold</th>
                  <th className="py-3 px-3 text-center">5. Dyed</th>
                  <th className="py-3 px-3 text-center">6. Sheared</th>
                  <th className="py-3 px-3 text-center">7. CSP</th>
                  <th className="py-3 px-3 text-center">8. Dispatched</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-3">Current Stage</th>
                  <th className="py-3 px-3">Flow Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => router.push(`/orders/${row.id}`)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-slate-900">
                        {row.soNumber}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                        {row.customerName}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.yarn)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.beam)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.woven)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.greyFold)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.dyed)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.sheared)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.csp)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {renderStageCell(row.stages.dispatched)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-800">
                      {row.balancePcs.toLocaleString()}
                    </td>
                    <td className="py-3 px-3">
                      <Badge
                        variant="outline"
                        className="bg-brand-50 text-brand-700 border-brand-200 text-[11px] font-semibold"
                      >
                        {row.currentStage}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      {row.flowCheck.hasWarning ? (
                        <div
                          title={row.flowCheck.warnings.join("\n")}
                          className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-700"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>{row.flowCheck.warnings.length} Alert</span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> OK
                        </span>
                      )}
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
