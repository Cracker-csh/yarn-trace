"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  Edit2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Layers,
  GitBranch,
  History,
  Ban,
} from "lucide-react";
import AppLayout from "../../../components/layout/AppLayout";
import PageHeader from "../../../components/common/PageHeader";
import ConfirmDialog from "../../../components/common/ConfirmDialog";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { Input } from "../../../components/ui/input";
import { Skeleton } from "../../../components/ui/skeleton";
import { apiClient } from "../../../lib/axios";
import { Party } from "../../../types/inventory";
import { RoutingPreset, SalesOrderDetail } from "../../../types/orders";
import dynamic from "next/dynamic";
import { usePermissions } from "../../../hooks/usePermissions";

const CreateOrderModal = dynamic(
  () => import("../../../components/orders/CreateOrderModal"),
  { ssr: false }
);

const PURPOSES = ["PILE", "GROUND", "WEFT", "DYED", "WARPING", "WEAVING", "NPD", "GENERAL"];

export default function OrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params?.id as string;
  const queryClient = useQueryClient();
  const { canManageOrders, canCancelOrders } = usePermissions();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [newYarnCount, setNewYarnCount] = useState("");
  const [newPurpose, setNewPurpose] = useState("PILE");
  const [newRequiredKg, setNewRequiredKg] = useState("");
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
    staleTime: 60_000,
  });

  const { data: presets = [] } = useQuery<RoutingPreset[]>({
    queryKey: ["orders", "presets"],
    queryFn: async () =>
      (await apiClient.get("/orders/routing-presets")).data.data,
    staleTime: 300_000,
  });

  const { data: order, isLoading } = useQuery<SalesOrderDetail>({
    queryKey: ["orders", orderId],
    queryFn: async () => (await apiClient.get(`/orders/${orderId}`)).data.data,
    enabled: !!orderId,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: any) => apiClient.patch(`/orders/${orderId}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      setIsEditOpen(false);
      showToast("success", "Order updated successfully");
    },
  });

  const addYarnMutation = useMutation({
    mutationFn: (payload: {
      requirements: Array<{ yarnCount: string; purpose: string; requiredKg: number }>;
    }) => apiClient.post(`/orders/${orderId}/yarn-requirements`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      setNewYarnCount("");
      setNewRequiredKg("");
      showToast("success", "Yarn requirement line added to order");
    },
    onError: (err: any) => {
      showToast(
        "error",
        err?.response?.data?.message || "Failed to add yarn requirement"
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiClient.post(`/orders/${orderId}/cancel`, {
        reason: "Cancelled by user from Order Master",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["production-flow"] });
      showToast("success", "Order cancelled");
    },
  });

  if (isLoading || !order) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  const stageList = [
    order.flow.stages.yarn,
    order.flow.stages.beam,
    order.flow.stages.woven,
    order.flow.stages.greyFold,
    order.flow.stages.dyed,
    order.flow.stages.sheared,
    order.flow.stages.csp,
    order.flow.stages.dispatched,
  ];

  return (
    <AppLayout>
      <PageHeader
        title={`SO ${order.soNumber} — ${order.customer.name}`}
        subtitle={`${order.design} • Dispatch due ${new Date(order.dispatchDate).toLocaleDateString()}`}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/orders")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            {order.status !== "CANCELLED" && (
              <>
                {canManageOrders && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditOpen(true)}
                    className="gap-1.5"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit Order
                  </Button>
                )}
                {canCancelOrders && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCancelConfirmOpen(true)}
                    className="gap-1.5 text-red-700 border-red-200 hover:bg-red-50"
                  >
                    <Ban className="h-3.5 w-3.5" /> Cancel
                  </Button>
                )}
              </>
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

      {/* Routing & Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">
              Routing
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                {order.weave === "JACQUARD" ? "Jacquard" : "Dobby"}
              </Badge>
              <Badge variant="outline" className="bg-cyan-50 text-cyan-700 border-cyan-200">
                {order.dyeing === "YARN" ? "Yarn Dye" : "Fabric Dye"}
              </Badge>
              <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200">
                {order.finish === "VELOUR" ? "Velour (+Shear)" : "Non-velour"}
              </Badge>
              {order.jobWork && (
                <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                  Job Work
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">
              Order &amp; Balance
            </div>
            <div className="mt-1 text-xl font-bold font-mono text-slate-900">
              {order.orderPcs.toLocaleString()} pcs
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Balance:{" "}
              <span className="font-mono font-semibold text-slate-800">
                {(order.balancePcs ?? order.flow.balancePcs).toLocaleString()} pcs
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">
              Current Stage
            </div>
            <div className="mt-1 text-xl font-bold text-brand-700">
              {order.currentStage ?? order.flow.currentStage}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Buyer PO:{" "}
              <span className="font-mono font-medium text-slate-700">
                {order.buyerPo || "—"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">
              Status &amp; Clarity
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-lg font-bold text-slate-900">
                {order.status}
              </span>
              {order.flow.flowCheck.hasWarning ? (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {(order.blocker ?? order.flow.blocker)
                ? `Blocker: ${order.blocker ?? order.flow.blocker}`
                : "No blockers"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 8-Stage Production Spine */}
      <Card className="mb-6 border-slate-200/80">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-brand-600" />
            8-Stage Production Spine
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/production-flow")}
            className="h-7 text-xs"
          >
            View Full Spine
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {stageList.map((st, idx) => (
              <div
                key={st.key}
                className={`rounded-md border p-2.5 text-center ${
                  !st.applicable
                    ? "bg-slate-50/70 border-dashed border-slate-300 text-slate-400"
                    : st.status === "DONE"
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                      : st.status === "IN_PROGRESS"
                        ? "bg-amber-50/70 border-amber-200 text-amber-900"
                        : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500">
                  {idx + 1}. {st.label}
                </div>
                <div className="mt-1 text-sm font-semibold font-mono tabular-nums">
                  {st.applicable ? st.displayValue : "N/A"}
                </div>
                <div className="text-[10px] font-mono tabular-nums opacity-80 mt-0.5">
                  {st.applicable
                    ? `${st.completed.toLocaleString()} / ${st.target.toLocaleString()} ${st.unit}`
                    : "Not applicable"}
                </div>
              </div>
            ))}
          </div>

          {order.flow.flowCheck.hasWarning && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Flow Check Warnings
              </div>
              {order.flow.flowCheck.warnings.map((w, i) => (
                <div key={i} className="pl-5">
                  • {w}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Yarn Requirements (Module 2) */}
      <Card className="mb-6 border-slate-200/80">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Layers className="h-4 w-4 text-brand-600" />
            Yarn Requirements &amp; Inventory Issues (103% Ceiling Enforced)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Yarn Count</th>
                  <th className="py-2.5 px-3">Purpose</th>
                  <th className="py-2.5 px-3 text-right">Required (KG)</th>
                  <th className="py-2.5 px-3 text-right">103% Ceiling</th>
                  <th className="py-2.5 px-3 text-right">Issued (KG)</th>
                  <th className="py-2.5 px-3 text-right">Remaining (KG)</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.yarnRequirements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      No yarn requirement lines linked to this order yet.
                    </td>
                  </tr>
                ) : (
                  order.yarnRequirements.map((req) => (
                    <tr key={req.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {req.yarnCount}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className="text-[11px]">
                          {req.purpose}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {req.requiredKg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-amber-700">
                        {req.ceiling103Kg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {req.issuedKg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {req.remainingKg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant="outline"
                          className={
                            req.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : req.status === "PARTIAL"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-slate-50 text-slate-600 border-slate-200"
                          }
                        >
                          {req.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {canManageOrders && order.status !== "CANCELLED" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newYarnCount.trim() || Number(newRequiredKg) <= 0) return;
                addYarnMutation.mutate({
                  requirements: [
                    {
                      yarnCount: newYarnCount.trim(),
                      purpose: newPurpose,
                      requiredKg: Number(newRequiredKg),
                    },
                  ],
                });
              }}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100"
            >
              <Input
                placeholder="Yarn Count (e.g. 2/20 KW)"
                value={newYarnCount}
                onChange={(e) => setNewYarnCount(e.target.value)}
                className="h-8 w-48 text-xs"
              />
              <select
                value={newPurpose}
                onChange={(e) => setNewPurpose(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {PURPOSES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                placeholder="Required KG"
                value={newRequiredKg}
                onChange={(e) => setNewRequiredKg(e.target.value)}
                className="h-8 w-36 text-xs font-mono"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={addYarnMutation.isPending}
                className="h-8 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Add Yarn Line
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Size Lines & Activity History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-slate-200/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">Size Lines</CardTitle>
          </CardHeader>
          <CardContent>
            {order.sizeLines.length === 0 ? (
              <p className="text-xs text-slate-400">
                No size breakdown recorded for this order.
              </p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2">Size</th>
                    <th className="py-2 text-right">GSM</th>
                    <th className="py-2 text-right">Pcs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.sizeLines.map((s, idx) => (
                    <tr key={s.id || idx}>
                      <td className="py-2 font-medium text-slate-800">{s.size}</td>
                      <td className="py-2 text-right font-mono">{s.gsm ?? "—"}</td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {s.pcs.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              Order Activity History
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-64 overflow-y-auto">
            {order.activityHistory.length === 0 ? (
              <p className="text-xs text-slate-400">No audit entries yet.</p>
            ) : (
              order.activityHistory.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between text-xs border-b border-slate-100 pb-2"
                >
                  <div>
                    <div className="font-semibold text-slate-800">
                      {log.action}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {log.user
                        ? `${log.user.firstName} ${log.user.lastName}`
                        : "System"}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {new Date(log.timestamp).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <CreateOrderModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSubmit={async (payload) => {
          await updateMutation.mutateAsync(payload);
        }}
        parties={parties}
        presets={presets}
        isLoading={updateMutation.isPending}
        initialData={order}
      />

      <ConfirmDialog
        open={isCancelConfirmOpen}
        onOpenChange={setIsCancelConfirmOpen}
        title={`Cancel SO ${order.soNumber}`}
        description="This marks the Sales Order as cancelled and prevents downstream allocation or dispatch. Existing ledger history remains intact."
        confirmLabel="Cancel Order"
        variant="destructive"
        isLoading={cancelMutation.isPending}
        onConfirm={() => {
          cancelMutation.mutate(undefined, {
            onSuccess: () => setIsCancelConfirmOpen(false),
          });
        }}
      />
    </AppLayout>
  );
}
