"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Plus, Trash2, AlertCircle, ClipboardList } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Party } from "../../types/inventory";
import {
  OrderDyeingType,
  OrderFinishType,
  OrderSizeLine,
  OrderWeaveType,
  RoutingPreset,
  SalesOrderDetail,
} from "../../types/orders";

const PURPOSES = ["PILE", "GROUND", "WEFT", "DYED", "WARPING", "WEAVING", "NPD", "GENERAL"];

interface YarnReqDraft {
  yarnCount: string;
  purpose: string;
  requiredKg: number | string;
  poNumber?: string;
}

interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: any) => Promise<void>;
  parties: Party[];
  presets: RoutingPreset[];
  isLoading: boolean;
  initialData?: SalesOrderDetail | null;
}

export default function CreateOrderModal({
  isOpen,
  onClose,
  onSubmit,
  parties,
  presets,
  isLoading,
  initialData,
}: CreateOrderModalProps) {
  const isEditing = !!initialData;
  const [mounted, setMounted] = useState(false);

  const [soNumber, setSoNumber] = useState("");
  const [buyerPo, setBuyerPo] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [design, setDesign] = useState("");
  const [orderType, setOrderType] = useState("DOBBY_FABRIC_PLAIN");
  const [weave, setWeave] = useState<OrderWeaveType>("DOBBY");
  const [dyeing, setDyeing] = useState<OrderDyeingType>("FABRIC");
  const [finish, setFinish] = useState<OrderFinishType>("NON_VELOUR");
  const [jobWork, setJobWork] = useState(false);
  const [jobWorkNotes, setJobWorkNotes] = useState("");
  const [orderPcs, setOrderPcs] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [orderValue, setOrderValue] = useState("");
  const [buyerClarityOk, setBuyerClarityOk] = useState(true);
  const [clarityNotes, setClarityNotes] = useState("");
  const [remarks, setRemarks] = useState("");
  const [sizeLines, setSizeLines] = useState<OrderSizeLine[]>([]);
  const [yarnRequirements, setYarnRequirements] = useState<YarnReqDraft[]>([
    { yarnCount: "1/10 KW", purpose: "PILE", requiredKg: "" },
  ]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialData) {
      setSoNumber(initialData.soNumber);
      setBuyerPo(initialData.buyerPo || "");
      setCustomerId(initialData.customerId);
      setDesign(initialData.design);
      setOrderType(initialData.orderType || "STANDARD");
      setWeave(initialData.weave);
      setDyeing(initialData.dyeing);
      setFinish(initialData.finish);
      setJobWork(initialData.jobWork);
      setJobWorkNotes(initialData.jobWorkNotes || "");
      setOrderPcs(String(initialData.orderPcs));
      setDispatchDate(
        initialData.dispatchDate
          ? new Date(initialData.dispatchDate).toISOString().split("T")[0]
          : ""
      );
      setOrderValue(
        initialData.orderValue !== null && initialData.orderValue !== undefined
          ? String(initialData.orderValue)
          : ""
      );
      setBuyerClarityOk(initialData.buyerClarityOk);
      setClarityNotes(initialData.clarityNotes || "");
      setRemarks(initialData.remarks || "");
      setSizeLines(initialData.sizeLines || []);
      setYarnRequirements([]);
    } else {
      setSoNumber("");
      setBuyerPo("");
      setCustomerId("");
      setDesign("");
      setOrderType("DOBBY_FABRIC_PLAIN");
      setWeave("DOBBY");
      setDyeing("FABRIC");
      setFinish("NON_VELOUR");
      setJobWork(false);
      setJobWorkNotes("");
      setOrderPcs("");
      const defaultDate = new Date();
      defaultDate.setDate(defaultDate.getDate() + 30);
      setDispatchDate(defaultDate.toISOString().split("T")[0]);
      setOrderValue("");
      setBuyerClarityOk(true);
      setClarityNotes("");
      setRemarks("");
      setSizeLines([]);
      setYarnRequirements([
        { yarnCount: "1/10 KW", purpose: "PILE", requiredKg: "" },
      ]);
    }
  }, [isOpen, initialData]);

  const handleOrderTypeChange = (code: string) => {
    setOrderType(code);
    const preset = presets.find((p) => p.code === code);
    if (preset) {
      setWeave(preset.weave);
      setDyeing(preset.dyeing);
      setFinish(preset.finish);
      setJobWork(preset.jobWork);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isEditing && !soNumber.trim()) {
      setError("SO Number is required");
      return;
    }
    if (!customerId) {
      setError("Customer is required");
      return;
    }
    if (!design.trim()) {
      setError("Design specification is required");
      return;
    }
    const pcsNum = Number(orderPcs);
    if (!pcsNum || pcsNum < 1) {
      setError("Order Pcs must be at least 1");
      return;
    }
    if (!dispatchDate) {
      setError("Dispatch date is required");
      return;
    }

    const cleanedReqs = yarnRequirements
      .filter((r) => r.yarnCount.trim() && Number(r.requiredKg) > 0)
      .map((r) => ({
        yarnCount: r.yarnCount.trim(),
        purpose: r.purpose,
        requiredKg: Number(r.requiredKg),
        poNumber: r.poNumber?.trim() || undefined,
      }));

    const cleanedSizes = sizeLines
      .filter((s) => s.size.trim() && Number(s.pcs) > 0)
      .map((s) => ({
        size: s.size.trim(),
        gsm: s.gsm ? Number(s.gsm) : undefined,
        weightPerPcG: s.weightPerPcG ? Number(s.weightPerPcG) : undefined,
        pcs: Number(s.pcs),
      }));

    const payload: any = {
      buyerPo: buyerPo.trim() || undefined,
      customerId,
      design: design.trim(),
      orderType,
      weave,
      dyeing,
      finish,
      jobWork,
      jobWorkNotes: jobWorkNotes.trim() || undefined,
      orderPcs: pcsNum,
      dispatchDate,
      orderValue: orderValue ? Number(orderValue) : undefined,
      buyerClarityOk,
      clarityNotes: clarityNotes.trim() || undefined,
      remarks: remarks.trim() || undefined,
      sizeLines: cleanedSizes.length > 0 ? cleanedSizes : undefined,
    };

    if (!isEditing) {
      payload.soNumber = soNumber.trim();
      if (cleanedReqs.length > 0) {
        payload.yarnRequirements = cleanedReqs;
      }
    }

    try {
      await onSubmit(payload);
    } catch (err: any) {
      const apiMessage = err?.response?.data?.message;
      const apiErrors = Array.isArray(err?.response?.data?.errors)
        ? err.response.data.errors.join(", ")
        : null;
      const msg =
        (apiMessage && apiMessage !== "Validation failed" ? apiMessage : null) ||
        apiErrors ||
        apiMessage ||
        err?.message ||
        "Failed to save Sales Order";
      setError(msg);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl my-8 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 border border-brand-200">
              <ClipboardList className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isEditing ? `Edit Order SO ${initialData?.soNumber}` : "New Sales Order (Order Master)"}
              </h2>
              <p className="text-xs text-slate-500">
                Enter once — routing attributes automatically configure all 8 plant stages.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Core Order Header */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                SO No <span className="text-red-500">*</span>
              </Label>
              <Input
                value={soNumber}
                onChange={(e) => setSoNumber(e.target.value)}
                disabled={isEditing}
                placeholder="e.g. 5992"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Buyer PO
              </Label>
              <Input
                value={buyerPo}
                onChange={(e) => setBuyerPo(e.target.value)}
                placeholder="e.g. PO-MAF-5992"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Customer <span className="text-red-500">*</span>
              </Label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                <option value="">Select customer...</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Design / Quality <span className="text-red-500">*</span>
              </Label>
              <Input
                value={design}
                onChange={(e) => setDesign(e.target.value)}
                placeholder="e.g. Royal Terry Bath Towel 550 GSM"
                className="h-9 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Order Pcs <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                min={1}
                value={orderPcs}
                onChange={(e) => setOrderPcs(e.target.value)}
                placeholder="e.g. 5000"
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>

          {/* Routing Configuration */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Production Routing Configuration
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {finish === "NON_VELOUR"
                  ? "Shearing stage will display N/A"
                  : "Velour (+Shear) enabled"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Order Type Preset
                </Label>
                <select
                  value={orderType}
                  onChange={(e) => handleOrderTypeChange(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                >
                  {presets.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.label}
                    </option>
                  ))}
                  <option value="CUSTOM">Custom Routing</option>
                </select>
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Weave
                </Label>
                <select
                  value={weave}
                  onChange={(e) => setWeave(e.target.value as OrderWeaveType)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                >
                  <option value="DOBBY">Dobby</option>
                  <option value="JACQUARD">Jacquard</option>
                </select>
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Dyeing Route
                </Label>
                <select
                  value={dyeing}
                  onChange={(e) => setDyeing(e.target.value as OrderDyeingType)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                >
                  <option value="FABRIC">Fabric Dyeing</option>
                  <option value="YARN">Yarn Dyeing</option>
                </select>
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Finish
                </Label>
                <select
                  value={finish}
                  onChange={(e) => setFinish(e.target.value as OrderFinishType)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                >
                  <option value="NON_VELOUR">Non-velour</option>
                  <option value="VELOUR">Velour (+Shear)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Dispatch Date <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="date"
                  value={dispatchDate}
                  onChange={(e) => setDispatchDate(e.target.value)}
                  className="h-9 text-xs bg-white"
                />
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Order Value (Optional)
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={orderValue}
                  onChange={(e) => setOrderValue(e.target.value)}
                  placeholder="e.g. 500000"
                  className="h-9 text-xs font-mono bg-white"
                />
              </div>

              <div className="flex items-end gap-4 pb-1.5">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jobWork}
                    onChange={(e) => setJobWork(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Job Work
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={buyerClarityOk}
                    onChange={(e) => setBuyerClarityOk(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Buyer Clarity OK
                </label>
              </div>
            </div>
          </div>

          {/* Size Lines */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-700">
                Size Lines (Optional Breakdown)
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-[11px] gap-1"
                onClick={() =>
                  setSizeLines((prev) => [...prev, { size: "", pcs: 0 }])
                }
              >
                <Plus className="h-3 w-3" /> Add Size Line
              </Button>
            </div>
            {sizeLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <Input
                  placeholder="Size (e.g. 30x60)"
                  value={line.size}
                  onChange={(e) => {
                    const copy = [...sizeLines];
                    copy[idx] = { ...copy[idx], size: e.target.value };
                    setSizeLines(copy);
                  }}
                  className="col-span-4 h-8 text-xs"
                />
                <Input
                  type="number"
                  placeholder="GSM"
                  value={line.gsm || ""}
                  onChange={(e) => {
                    const copy = [...sizeLines];
                    copy[idx] = {
                      ...copy[idx],
                      gsm: e.target.value ? Number(e.target.value) : undefined,
                    };
                    setSizeLines(copy);
                  }}
                  className="col-span-3 h-8 text-xs font-mono"
                />
                <Input
                  type="number"
                  placeholder="Pcs"
                  value={line.pcs || ""}
                  onChange={(e) => {
                    const copy = [...sizeLines];
                    copy[idx] = { ...copy[idx], pcs: Number(e.target.value) };
                    setSizeLines(copy);
                  }}
                  className="col-span-4 h-8 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSizeLines((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Initial Yarn Requirements (on Create) */}
          {!isEditing && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-700">
                  Yarn Requirements (Linked to Inventory 103% Rule)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-[11px] gap-1"
                  onClick={() =>
                    setYarnRequirements((prev) => [
                      ...prev,
                      { yarnCount: "", purpose: "GROUND", requiredKg: "" },
                    ])
                  }
                >
                  <Plus className="h-3 w-3" /> Add Yarn Line
                </Button>
              </div>
              {yarnRequirements.map((req, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    placeholder="Count (e.g. 1/10 KW)"
                    value={req.yarnCount}
                    onChange={(e) => {
                      const copy = [...yarnRequirements];
                      copy[idx] = { ...copy[idx], yarnCount: e.target.value };
                      setYarnRequirements(copy);
                    }}
                    className="col-span-4 h-8 text-xs"
                  />
                  <select
                    value={req.purpose}
                    onChange={(e) => {
                      const copy = [...yarnRequirements];
                      copy[idx] = { ...copy[idx], purpose: e.target.value };
                      setYarnRequirements(copy);
                    }}
                    className="col-span-3 h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Required KG"
                    value={req.requiredKg}
                    onChange={(e) => {
                      const copy = [...yarnRequirements];
                      copy[idx] = { ...copy[idx], requiredKg: e.target.value };
                      setYarnRequirements(copy);
                    }}
                    className="col-span-4 h-8 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setYarnRequirements((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Clarity / Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {!buyerClarityOk && (
              <div>
                <Label className="text-xs font-semibold text-red-700 mb-1.5 block">
                  Clarification Pending Notes
                </Label>
                <Input
                  value={clarityNotes}
                  onChange={(e) => setClarityNotes(e.target.value)}
                  placeholder="Describe pending buyer approval..."
                  className="h-9 text-xs"
                />
              </div>
            )}
            <div className={buyerClarityOk ? "sm:col-span-2" : ""}>
              <Label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Remarks
              </Label>
              <Input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional order notes..."
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="h-9 px-4 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isLoading}
              className="h-9 px-5 text-xs font-semibold"
            >
              {isLoading
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Order"}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
