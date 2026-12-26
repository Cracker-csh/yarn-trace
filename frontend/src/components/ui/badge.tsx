import * as React from "react";
import { cn } from "../../lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "default"
    | "secondary"
    | "success"
    | "warning"
    | "destructive"
    | "outline"
    | "brand";
}

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  const variants = {
    default: "bg-slate-900 text-white",
    secondary: "bg-slate-100 text-slate-700 border border-slate-200/80",
    brand: "bg-brand-50 text-brand-700 border border-brand-200",
    success: "bg-emerald-50/90 text-emerald-800 border border-emerald-200/80",
    warning: "bg-amber-50/90 text-amber-800 border border-amber-200/80",
    destructive: "bg-red-50/90 text-red-800 border border-red-200/80",
    outline: "text-slate-700 border border-slate-200 bg-white",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-1",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
