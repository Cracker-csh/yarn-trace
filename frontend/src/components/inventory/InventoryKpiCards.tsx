import React from "react";
import { Boxes, Package, Factory, Building2 } from "lucide-react";
import { Skeleton } from "../ui/skeleton";
import { StockSummary } from "../../types/inventory";

interface InventoryKpiCardsProps {
  summary?: StockSummary;
  isLoading: boolean;
}

export default function InventoryKpiCards({ summary, isLoading }: InventoryKpiCardsProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-card">
            <Skeleton className="h-3.5 w-24 mb-2" />
            <Skeleton className="h-7 w-28" />
          </div>
        ))}
      </div>
    );
  }

  const totalKg = summary?.totalWeightKg || 0;
  const totalBags = summary?.totalBags || 0;
  const activeLots = summary?.activeLotsCount || 0;
  const totalParties = summary?.totalParties || 0;

  const items = [
    {
      label: "Total In-Stock Weight",
      value: `${totalKg.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} KG`,
      note: "Live warehouse balance",
      dot: "bg-brand-600",
      icon: Package,
    },
    {
      label: "Total Bags",
      value: totalBags.toLocaleString("en-IN"),
      note: "Available standard bags",
      dot: "bg-amber-600",
      icon: Boxes,
    },
    {
      label: "Active Lots",
      value: activeLots.toLocaleString("en-IN"),
      note: "Lots with positive balance",
      dot: "bg-sky-600",
      icon: Factory,
    },
    {
      label: "Parties & Mills",
      value: totalParties.toLocaleString("en-IN"),
      note: "Active suppliers & buyers",
      dot: "bg-slate-400",
      icon: Building2,
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="rounded-lg border border-slate-200/90 bg-white px-4 py-3.5 shadow-card min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${item.dot}`} />
                <span className="text-xs font-medium text-slate-500 truncate">
                  {item.label}
                </span>
              </div>
              <Icon className="h-4 w-4 text-slate-400 shrink-0" strokeWidth={1.75} />
            </div>
            <div className="mt-1.5 font-display text-lg sm:text-xl font-semibold text-slate-900 tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">{item.note}</div>
          </div>
        );
      })}
    </div>
  );
}
