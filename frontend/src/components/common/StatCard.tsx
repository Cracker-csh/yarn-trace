import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  accentColor?: "brand" | "blue" | "emerald" | "amber" | "slate";
  isEmpty?: boolean;
  emptyText?: string;
}

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  accentColor = "brand",
  isEmpty = false,
  emptyText,
}: StatCardProps) {
  const dotColors = {
    brand: "bg-brand-600",
    blue: "bg-sky-600",
    emerald: "bg-emerald-600",
    amber: "bg-amber-600",
    slate: "bg-slate-400",
  };

  return (
    <div className="flex flex-col justify-between rounded-lg border border-slate-200/90 bg-white px-4 py-3.5 shadow-card card-interactive min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotColors[accentColor])} />
          <p className="text-xs font-medium text-slate-500 truncate">
            {title}
          </p>
        </div>
        <Icon className="h-4 w-4 text-slate-400 shrink-0" strokeWidth={1.75} />
      </div>

      <div className="mt-2 flex items-baseline gap-2 min-w-0">
        <h3 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 tabular-nums break-words">
          {value}
        </h3>
      </div>

      {(subtitle || (isEmpty && emptyText) || trend) && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] pt-2 border-t border-slate-100 min-w-0">
          {subtitle && (
            <span className="text-slate-500 truncate">{subtitle}</span>
          )}
          {isEmpty && emptyText && (
            <span className="text-slate-400 shrink-0 truncate">
              {emptyText}
            </span>
          )}
          {trend && (
            <span
              className={cn(
                "font-medium shrink-0 tabular-nums",
                trend.isPositive ? "text-emerald-700" : "text-amber-700"
              )}
            >
              {trend.value}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
