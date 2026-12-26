"use client";

import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Boxes,
  ArrowDownLeft,
  ArrowUpRight,
  Factory,
  Flame,
  ShoppingCart,
  Layers,
  Plus,
  ArrowRightLeft,
  FileSpreadsheet,
  QrCode,
  Clock,
  ShieldCheck,
  RotateCw,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CalendarClock,
  TrendingDown,
} from "lucide-react";
import AppLayout from "../../components/layout/AppLayout";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import EmptyState from "../../components/common/EmptyState";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { useAppSelector } from "../../store/hooks";
import { Skeleton } from "../../components/ui/skeleton";
import { apiClient } from "../../lib/axios";
import { DashboardOverview } from "../../types/dashboard";
import { Party, LotRecord, PORequirementOption } from "../../types/inventory";

import dynamic from "next/dynamic";
import { usePermissions } from "../../hooks/usePermissions";
const OpeningStockModal = dynamic(() => import("../../components/inventory/OpeningStockModal"), { ssr: false });
const ReceiveStockModal = dynamic(() => import("../../components/inventory/ReceiveStockModal"), { ssr: false });
const IssueStockModal = dynamic(() => import("../../components/inventory/IssueStockModal"), { ssr: false });

export default function DashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppSelector((state) => state.auth.user);
  const {
    canReceiveStock,
    canAddOpeningStock,
    canAllocateToFloor,
    isReadOnly,
  } = usePermissions();

  const canViewInventory =
    user?.role?.code === "ADMIN" ||
    user?.permissions?.includes("view_inventory") ||
    user?.permissions?.includes("inventory.view");

  // Dashboard View Switcher ("overview" | "delays") synced with ?tab=delays
  const [activeTab, setActiveTab] = useState<"overview" | "delays">("overview");
  const [delayFilter, setDelayFilter] = useState<"ALL" | "LATE" | "AT_RISK" | "ON_TIME">("ALL");

  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window !== "undefined") {
        const param = new URLSearchParams(window.location.search).get("tab");
        setActiveTab(param === "delays" ? "delays" : "overview");
      }
    };
    const onTabEvent = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === "delays" || detail === "overview") {
        setActiveTab(detail);
      } else {
        syncFromUrl();
      }
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    window.addEventListener("yarntrace:dashboard-tab", onTabEvent);
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      window.removeEventListener("yarntrace:dashboard-tab", onTabEvent);
    };
  }, []);

  // Toast notification state
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Modals state
  const [isOpeningModalOpen, setIsOpeningModalOpen] = useState(false);
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);

  // ---------------------------------------------------------------------------
  // 1. FETCH DASHBOARD OVERVIEW (REAL BACKEND DATA)
  // ---------------------------------------------------------------------------
  const {
    data: overviewData,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<DashboardOverview>({
    queryKey: ["dashboard", "overview"],
    queryFn: async () => {
      const res = await apiClient.get("/dashboard/overview");
      return res.data.data;
    },
    staleTime: 180_000,
    refetchOnWindowFocus: false,
  });

  // Fetch Management Delay Dashboard data (Module 8)
  interface ManagementDelaysResponse {
    summary: {
      totalActiveOrders: number;
      onTimeCount: number;
      atRiskCount: number;
      lateCount: number;
      avgDelayDays: number;
      totalValueAtRisk: number | null;
    };
    byStage: Array<{ stage: string; count: number }>;
    byCause: Array<{ cause: string; count: number }>;
    orders: Array<{
      salesOrderId: string;
      soNumber: string;
      buyerPo: string | null;
      customerName: string;
      dispatchDate: string;
      orderPcs: number;
      balancePcs: number;
      stuckAtStage: string;
      daysLate: number;
      delayLabel: string;
      delayStatus: "LATE" | "AT_RISK" | "ON_TIME";
      cause: string;
      orderValue: number | null;
    }>;
  }

  const {
    data: delaysData,
    isLoading: isDelaysLoading,
    refetch: refetchDelays,
  } = useQuery<ManagementDelaysResponse>({
    queryKey: ["plant-rollup", "delays"],
    queryFn: async () => {
      const res = await apiClient.get("/plant-rollup/delays");
      return res.data.data;
    },
    staleTime: 180_000,
    refetchOnWindowFocus: false,
  });

  // Fetch Parties for Modals (Only on-demand when any modal is opened)
  const { data: parties = [] } = useQuery<Party[]>({
    queryKey: ["parties"],
    queryFn: async () => {
      const res = await apiClient.get("/parties");
      return res.data.data;
    },
    enabled: isOpeningModalOpen || isReceiveModalOpen || isIssueModalOpen,
    staleTime: 60_000,
  });

  // Fetch Lots for Issue Modal (only when issue modal is open and user is authorized)
  const { data: lots = [] } = useQuery<LotRecord[]>({
    queryKey: ["inventory", "lots"],
    queryFn: async () => {
      const res = await apiClient.get("/inventory/lots");
      return res.data.data;
    },
    enabled: Boolean(isIssueModalOpen && canViewInventory),
    staleTime: 30_000,
  });

  // Fetch PO Requirements for Issue Modal (only when issue modal is open and user is authorized)
  const { data: poRequirements = [] } = useQuery<PORequirementOption[]>({
    queryKey: ["inventory", "po-requirements"],
    queryFn: async () => {
      const res = await apiClient.get("/inventory/po-requirements");
      return res.data.data;
    },
    enabled: Boolean(isIssueModalOpen && canViewInventory),
    staleTime: 30_000,
  });

  // ---------------------------------------------------------------------------
  // 2. MUTATIONS & CACHE INVALIDATION
  // ---------------------------------------------------------------------------
  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["inventory"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["production-flow"] });
    queryClient.invalidateQueries({ queryKey: ["plant-rollup"] });
    queryClient.invalidateQueries({ queryKey: ["procurement"] });
  };

  const addOpeningMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      apiClient.post("/inventory/opening", values),
    onSuccess: () => {
      invalidateAll();
      showToast("success", "Opening stock recorded successfully!");
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      showToast(
        "error",
        err.response?.data?.message || "Failed to add opening stock"
      );
    },
  });

  const receiveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      apiClient.post("/inventory/received", values),
    onSuccess: () => {
      invalidateAll();
      showToast(
        "success",
        "Inward yarn shipment received into Main Stock!"
      );
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      showToast(
        "error",
        err.response?.data?.message || "Failed to receive inward stock"
      );
    },
  });

  const issueMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      apiClient.post("/inventory/issued", values),
    onSuccess: () => {
      invalidateAll();
      showToast(
        "success",
        "Yarn issued to production floor successfully!"
      );
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      showToast(
        "error",
        err.response?.data?.message || "Failed to issue yarn"
      );
    },
  });

  // ---------------------------------------------------------------------------
  // 3. EXPORT INVENTORY MANIFEST
  // ---------------------------------------------------------------------------
  const handleExportManifest = async () => {
    try {
      showToast("success", "Generating manifest download...");
      const response = await apiClient.get("/inventory/export", {
        params: { format: "xlsx" },
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `YarnTrace_Manifest_${new Date().toISOString().split("T")[0]}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      showToast("error", "Failed to export inventory manifest");
    }
  };

  // ---------------------------------------------------------------------------
  // 4. MAP 7 REAL KPI DIMENSIONS
  // ---------------------------------------------------------------------------
  const totalStockKg = overviewData?.totalStockKg ?? 0;
  const totalStockBags = overviewData?.totalStockBags ?? 0;
  const receivedKg = overviewData?.receivedKg ?? 0;
  const receivedBags = overviewData?.receivedBags ?? 0;
  const receivedLotsCount = overviewData?.receivedLotsCount ?? 0;
  const issuedKg = overviewData?.issuedKg ?? 0;
  const issuedBags = overviewData?.issuedBags ?? 0;
  const productionTeamKg = overviewData?.productionTeamKg ?? 0;
  const consumedKg = overviewData?.consumedKg ?? 0;
  const pendingPOs = overviewData?.pendingPurchaseOrders ?? 0;
  const pendingRequirements = overviewData?.pendingRequirementsCount ?? 0;
  const finalOutputKg = overviewData?.finalOutputKg ?? 0;

  const kpiData = [
    {
      title: "Total Yarn Stock",
      value: `${totalStockKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: `${totalStockBags.toLocaleString()} bags · ${overviewData?.activeLotsCount ?? 0} active lots`,
      icon: Boxes,
      accentColor: "brand" as const,
      isEmpty: totalStockKg <= 0,
    },
    {
      title: "Received (Inward)",
      value: `${receivedKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: `${receivedBags.toLocaleString()} bags · ${receivedLotsCount} ${
        receivedLotsCount === 1 ? "receipt" : "receipts"
      }`,
      icon: ArrowDownLeft,
      accentColor: "emerald" as const,
      isEmpty: receivedKg <= 0,
    },
    {
      title: "Issued to Floor",
      value: `${issuedKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: `${issuedBags.toLocaleString()} bags issued to production`,
      icon: ArrowUpRight,
      accentColor: "blue" as const,
      isEmpty: issuedKg <= 0,
    },
    {
      title: "With Production Teams",
      value: `${productionTeamKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: "Allocated balance on floor",
      icon: Factory,
      accentColor: "amber" as const,
      isEmpty: productionTeamKg <= 0,
    },
    {
      title: "Consumed in Production",
      value: `${consumedKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: "Net production consumption",
      icon: Flame,
      accentColor: "slate" as const,
      isEmpty: consumedKg <= 0,
    },
    {
      title: "Pending Purchase Orders",
      value: `${pendingPOs} PO${pendingPOs === 1 ? "" : "s"}`,
      subtitle: `${pendingRequirements} pending requirement ${
        pendingRequirements === 1 ? "line" : "lines"
      }`,
      icon: ShoppingCart,
      accentColor: "amber" as const,
      isEmpty: pendingPOs <= 0,
    },
    {
      title: "Final Output Products",
      value: `${finalOutputKg.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} KG`,
      subtitle: "Recorded finished output",
      icon: Layers,
      accentColor: "brand" as const,
      isEmpty: finalOutputKg <= 0,
    },
  ];

  return (
    <AppLayout>
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 toast-enter">
          <div
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-md shadow-modal border text-xs font-medium ${
              toast.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-red-50 border-red-200 text-red-900"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            ) : (
              <XCircle className="h-4 w-4 text-red-700" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title={activeTab === "delays" ? "Management Delay Monitor" : "Plant & Inventory Overview"}
        subtitle={
          activeTab === "delays"
            ? "Schedule health, stuck stages, delay causes, and order value at risk across active Sales Orders."
            : "Real-time yarn stock ledger, plant schedule status, and recent lot movements."
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100/80 p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  activeTab === "overview"
                    ? "bg-white text-slate-900 shadow-card"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("delays")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  activeTab === "delays"
                    ? "bg-white text-slate-900 shadow-card"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Delays</span>
                {delaysData && (delaysData.summary.lateCount > 0 || delaysData.summary.atRiskCount > 0) && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-mono font-semibold tabular-nums">
                    {delaysData.summary.lateCount + delaysData.summary.atRiskCount}
                  </span>
                )}
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetch();
                refetchDelays();
              }}
              disabled={isFetching}
              className="gap-1.5"
              title="Refresh Dashboard Data"
            >
              <RotateCw
                className={`h-3.5 w-3.5 text-slate-500 ${
                  isFetching ? "animate-spin" : ""
                }`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportManifest}
              className="gap-1.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
              <span>Export</span>
            </Button>
            {isReadOnly && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
                <span>Read-Only</span>
              </div>
            )}
            {canReceiveStock && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReceiveModalOpen(true)}
                className="gap-1.5"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-brand-700" />
                <span>Receive Inward</span>
              </Button>
            )}
            {canAddOpeningStock && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsOpeningModalOpen(true)}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Yarn Lot</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Error Alert */}
      {isError && (
        <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700 shrink-0" />
            <span>
              Failed to load real-time dashboard data:{" "}
              {error instanceof Error ? error.message : "Unknown error"}
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            className="h-7 text-xs bg-white text-red-700 hover:bg-red-50 border-red-300 self-start sm:self-auto"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Management Delay Alert Strip on Overview */}
      {activeTab === "overview" && delaysData && delaysData.summary.totalActiveOrders > 0 && (
        <div className="mb-5 rounded-lg border border-slate-200/90 bg-white px-4 py-3 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-4 w-4 text-slate-500 shrink-0" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
              <span className="font-medium text-slate-700">
                Active Schedule ({delaysData.summary.totalActiveOrders} Orders)
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {delaysData.summary.onTimeCount} On Time
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                {delaysData.summary.atRiskCount} At Risk (&le;5d)
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                {delaysData.summary.lateCount} Late (Avg {delaysData.summary.avgDelayDays}d)
              </span>
              {delaysData.summary.totalValueAtRisk !== null && (
                <span className="text-slate-600">
                  Value at Risk:{" "}
                  <span className="font-mono font-semibold text-slate-900">
                    {delaysData.summary.totalValueAtRisk.toLocaleString("en-IN", {
                      maximumFractionDigits: 0,
                    })}
                  </span>
                </span>
              )}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveTab("delays")}
            className="gap-1.5 self-start lg:self-auto"
          >
            <span>Inspect Delays</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {activeTab === "delays" ? (
        <div className="space-y-6">
          {/* Management Delay KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard
              title="On Time Orders"
              value={isDelaysLoading ? "..." : String(delaysData?.summary.onTimeCount ?? 0)}
              subtitle="More than 5 days before dispatch"
              icon={CheckCircle2}
              accentColor="emerald"
            />
            <StatCard
              title="At Risk Orders"
              value={isDelaysLoading ? "..." : String(delaysData?.summary.atRiskCount ?? 0)}
              subtitle="Dispatch due within 5 days"
              icon={AlertTriangle}
              accentColor="amber"
            />
            <StatCard
              title="Late Overdue"
              value={isDelaysLoading ? "..." : String(delaysData?.summary.lateCount ?? 0)}
              subtitle="Past scheduled dispatch date"
              icon={XCircle}
              accentColor="brand"
            />
            <StatCard
              title="Average Delay"
              value={isDelaysLoading ? "..." : `${delaysData?.summary.avgDelayDays ?? 0} days`}
              subtitle="Mean Days Late across overdue SOs"
              icon={Clock}
              accentColor="slate"
            />
            <StatCard
              title="Value at Risk"
              value={
                isDelaysLoading
                  ? "..."
                  : delaysData?.summary.totalValueAtRisk !== null &&
                      delaysData?.summary.totalValueAtRisk !== undefined
                    ? delaysData.summary.totalValueAtRisk.toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })
                    : "N/A"
              }
              subtitle="Open late + at-risk order value"
              icon={TrendingDown}
              accentColor="blue"
              isEmpty={delaysData?.summary.totalValueAtRisk === null}
              emptyText="No valued orders at risk"
            />
          </div>

          {/* Bottleneck Breakdown: By Stuck Stage & By Cause */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">Bottleneck by Current Stuck Stage</CardTitle>
                <CardDescription>
                  Open late and at-risk orders grouped by last active stage
                </CardDescription>
              </CardHeader>
              <CardContent>
                {delaysData?.byStage && delaysData.byStage.length > 0 ? (
                  <div className="space-y-2.5">
                    {delaysData.byStage.map((item) => (
                      <div
                        key={item.stage}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-slate-800">{item.stage}</span>
                        <Badge variant="warning" className="tabular-nums">
                          {item.count} order{item.count === 1 ? "" : "s"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No late or at-risk bottlenecks detected.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">Delay & Blocker Causes</CardTitle>
                <CardDescription>
                  Grouped by trim blockers, buyer clarity, or stage delay reasons
                </CardDescription>
              </CardHeader>
              <CardContent>
                {delaysData?.byCause && delaysData.byCause.length > 0 ? (
                  <div className="space-y-2.5">
                    {delaysData.byCause.map((item) => (
                      <div
                        key={item.cause}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-800">{item.cause}</span>
                        <Badge variant="secondary" className="tabular-nums">
                          {item.count} order{item.count === 1 ? "" : "s"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No delay causes reported for open orders.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Drill-Down Orders Table */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
              <div>
                <CardTitle>Order Schedule & Delay Monitor</CardTitle>
                <CardDescription>
                  Days Late = Today - Dispatch Date (calculated across unfinished Sales Orders)
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "LATE", "AT_RISK", "ON_TIME"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setDelayFilter(status)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                      delayFilter === status
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {status === "ALL"
                      ? "All Open"
                      : status === "LATE"
                        ? "Late"
                        : status === "AT_RISK"
                          ? "At Risk"
                          : "On Time"}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">SO No</th>
                      <th className="py-2.5 px-4">Customer / Buyer PO</th>
                      <th className="py-2.5 px-4">Dispatch Date</th>
                      <th className="py-2.5 px-4">Stuck Stage</th>
                      <th className="py-2.5 px-4 text-right">Balance (PCS)</th>
                      <th className="py-2.5 px-4 text-right">Days Late</th>
                      <th className="py-2.5 px-4">Cause / Blocker</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {(delaysData?.orders || [])
                      .filter((row) => delayFilter === "ALL" || row.delayStatus === delayFilter)
                      .map((row) => (
                        <tr
                          key={row.salesOrderId}
                          className="hover:bg-slate-50/90 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                            {row.soNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-800">{row.customerName}</div>
                            {row.buyerPo && (
                              <div className="text-[11px] text-slate-500 font-mono">
                                PO: {row.buyerPo}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                            {new Date(row.dispatchDate).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant="secondary">{row.stuckAtStage}</Badge>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                            {row.balancePcs.toLocaleString()} / {row.orderPcs.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            <Badge
                              variant={
                                row.delayStatus === "LATE"
                                  ? "destructive"
                                  : row.delayStatus === "AT_RISK"
                                    ? "warning"
                                    : "success"
                              }
                            >
                              {row.delayStatus === "LATE"
                                ? `${row.delayLabel}d Late`
                                : row.delayStatus === "AT_RISK"
                                  ? `${Math.abs(row.daysLate)}d left`
                                  : "OK"}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{row.cause}</td>
                          <td className="py-2.5 px-4 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => router.push(`/orders/${row.salesOrderId}`)}
                              className="h-7 px-2 text-xs text-brand-700 hover:text-brand-800"
                            >
                              <span>Inspect</span>
                              <ExternalLink className="h-3 w-3 ml-1" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    {(!delaysData?.orders ||
                      delaysData.orders.filter(
                        (row) => delayFilter === "ALL" || row.delayStatus === delayFilter
                      ).length === 0) && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                          No orders match the selected delay filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
      <>
      {/* 7 Core KPI Dimension Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {isLoading ? (
          Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-white p-4 shadow-card space-y-2.5"
            >
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-3 w-40" />
            </div>
          ))
        ) : (
          kpiData.map((kpi, idx) => (
            <StatCard
              key={idx}
              title={kpi.title}
              value={kpi.value}
              subtitle={kpi.subtitle}
              icon={kpi.icon}
              accentColor={kpi.accentColor}
              isEmpty={kpi.isEmpty}
            />
          ))
        )}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Live Lot Traceability & Production Batches Table */}
        <div className="lg:col-span-8 space-y-5">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle>Active Yarn Lots</CardTitle>
                <CardDescription>
                  Warehouse balances, supplier lots, and latest movements
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push("/traceability")}
                  className="text-xs text-brand-700 hover:text-brand-800 gap-1 h-7 px-2"
                >
                  <span>Trace All</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-4 space-y-2.5">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ) : overviewData?.liveLots && overviewData.liveLots.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-xs text-left border-collapse">
                    <thead className="bg-slate-50/90 text-slate-600 font-semibold border-b border-slate-200 text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3.5">Lot Number</th>
                        <th className="py-2.5 px-3">Yarn Count</th>
                        <th className="py-2.5 px-3">Party / Mill</th>
                        <th className="py-2.5 px-3 text-right">Available Balance</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-right">Last Movement</th>
                        <th className="py-2.5 px-3 text-center">Trace</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                      {overviewData.liveLots.map((lot) => {
                        const isZero = lot.currentWeightKg <= 0.0001;
                        return (
                          <tr
                            key={lot.id}
                            className={`hover:bg-slate-50/90 transition-colors ${
                              isZero ? "opacity-60 bg-slate-50/40" : ""
                            }`}
                          >
                            <td className="py-2.5 px-3.5 font-mono font-medium text-slate-900">
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/traceability?lot=${encodeURIComponent(
                                      lot.lotNumber
                                    )}`
                                  )
                                }
                                className="hover:text-brand-700 underline decoration-slate-300 hover:decoration-brand-600 underline-offset-2 text-left"
                                title="Trace Lot Genealogy"
                              >
                                {lot.lotNumber}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-800">
                              {lot.count}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 truncate max-w-[150px]">
                              {lot.party ? (
                                <span>
                                  {lot.party.name}{" "}
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    ({lot.party.code})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              <span
                                className={`font-mono font-semibold ${
                                  isZero
                                    ? "text-slate-400"
                                    : "text-slate-900"
                                }`}
                              >
                                {lot.currentWeightKg.toFixed(2)} KG
                              </span>
                              <span className="text-[11px] text-slate-400 ml-1">
                                ({lot.currentBags} bags)
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <Badge
                                variant={
                                  lot.status === "APPROVED"
                                    ? "brand"
                                    : lot.status === "IN_PRODUCTION"
                                    ? "secondary"
                                    : "outline"
                                }
                              >
                                {lot.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-right text-[11px] text-slate-500 tabular-nums">
                              <span className="font-medium text-slate-700">
                                {lot.lastMovementType}
                              </span>
                              <div className="text-[10px] text-slate-400">
                                {new Date(
                                  lot.lastMovementDate
                                ).toLocaleDateString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/traceability?lot=${encodeURIComponent(
                                      lot.lotNumber
                                    )}`
                                  )
                                }
                                className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-brand-700 transition-colors"
                                title="Open Traceability Engine"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4">
                  <EmptyState
                    title="No active yarn lots in warehouse yet"
                    description="Once inward yarn lots are registered and received, real-time balances and movement tracking will appear here."
                    icon={Boxes}
                    actionLabel={canReceiveStock ? "Register Inward Lot" : undefined}
                    onAction={canReceiveStock ? () => setIsReceiveModalOpen(true) : undefined}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Quick Floor Actions & Audit Stream */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Production Actions */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Floor Shortcuts</CardTitle>
              <CardDescription>
                Common warehouse &amp; plant actions
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {isReadOnly ? (
                <div className="p-4 text-center">
                  <ShieldCheck className="h-5 w-5 text-amber-600 mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-slate-800">Read-Only Oversight</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Stock reception, baseline additions, and floor allocations are restricted for viewer accounts.
                  </p>
                </div>
              ) : (
                <>
                  {canReceiveStock && (
                    <button
                      type="button"
                      onClick={() => setIsReceiveModalOpen(true)}
                      className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <ArrowDownLeft className="h-4 w-4 text-emerald-700 shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            Inward Lot Reception
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Record gate inward challan
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 group-hover:text-slate-900">Receive</span>
                    </button>
                  )}

                  {canAllocateToFloor && (
                    <button
                      type="button"
                      onClick={() => setIsIssueModalOpen(true)}
                      className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <ArrowUpRight className="h-4 w-4 text-amber-700 shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            Issue to Production
                          </p>
                          <p className="text-[11px] text-slate-500">
                            SO-linked handoff with 103% rule
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 group-hover:text-slate-900">Issue</span>
                    </button>
                  )}

                  {canAddOpeningStock && (
                    <button
                      type="button"
                      onClick={() => setIsOpeningModalOpen(true)}
                      className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <Plus className="h-4 w-4 text-brand-700 shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            Add Opening Stock
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Record baseline warehouse stock
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 group-hover:text-slate-900">Opening</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => router.push("/inventory")}
                className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <QrCode className="h-4 w-4 text-slate-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-slate-900">
                      Inventory Ledger
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Lot-wise &amp; count-wise balances
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-500 group-hover:text-slate-900">Open</span>
              </button>
            </CardContent>
          </Card>

          {/* Recent Traceability Activity & Audit Stream */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle>Recent Movements</CardTitle>
                <Clock className="h-4 w-4 text-slate-400" />
              </div>
              <CardDescription>
                Latest immutable ledger entries
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-4 space-y-2.5">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : overviewData?.recentMovements &&
                overviewData.recentMovements.length > 0 ? (
                <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                  {overviewData.recentMovements.map((tx) => {
                    const badgeStyles: Record<string, string> = {
                      OPENING: "bg-slate-100 text-slate-700 border-slate-200",
                      RECEIVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
                      ISSUED: "bg-amber-50 text-amber-800 border-amber-200",
                      RETURN: "bg-sky-50 text-sky-800 border-sky-200",
                      RETURNED: "bg-sky-50 text-sky-800 border-sky-200",
                      RETIRED: "bg-red-50 text-red-800 border-red-200",
                      SOLD: "bg-brand-50 text-brand-800 border-brand-200",
                      CORRECTION: "bg-slate-100 text-slate-700 border-slate-200",
                    };

                    return (
                      <div
                        key={tx.id}
                        className="px-4 py-2.5 hover:bg-slate-50/70 transition-colors text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium text-[10px] border ${
                              badgeStyles[tx.type] || "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {tx.type}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                            {new Date(tx.transactionDate).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                              }
                            )}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between tabular-nums">
                          <span className="font-mono font-medium text-slate-900">
                            {tx.lotNumber}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {tx.kilos.toFixed(2)} KG
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="truncate max-w-[150px]">
                            {tx.yarnCount} {tx.partyName ? `· ${tx.partyName}` : ""}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {tx.createdByName}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 text-center">
                  <ShieldCheck className="h-7 w-7 mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-700">
                    Audit Ledger Active
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Inventory mutations, receipts, and issuances will appear here.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      </>
      )}

      {/* Action Modals */}
      <OpeningStockModal
        isOpen={isOpeningModalOpen}
        onClose={() => setIsOpeningModalOpen(false)}
        onSubmit={async (values) => {
          await addOpeningMutation.mutateAsync(values);
        }}
        parties={parties}
        isLoading={addOpeningMutation.isPending}
      />

      <ReceiveStockModal
        isOpen={isReceiveModalOpen}
        onClose={() => setIsReceiveModalOpen(false)}
        onSubmit={async (values) => {
          await receiveMutation.mutateAsync(values);
        }}
        parties={parties}
        isLoading={receiveMutation.isPending}
      />

      <IssueStockModal
        isOpen={isIssueModalOpen}
        onClose={() => setIsIssueModalOpen(false)}
        onSubmit={async (values) => {
          await issueMutation.mutateAsync(values);
        }}
        lots={lots}
        parties={parties}
        poRequirements={poRequirements}
        isLoading={issueMutation.isPending}
      />
    </AppLayout>
  );
}
