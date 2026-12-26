"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { toggleSidebar } from "../../store/slices/uiSlice";
import { NAVIGATION_ITEMS } from "../../constants/nav";
import { cn } from "../../lib/utils";

interface SidebarProps {
  isMobile?: boolean;
  onMobileClose?: () => void;
}

export default function Sidebar({ isMobile = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const [currentTab, setCurrentTab] = useState<string | null>(null);
  const dispatch = useAppDispatch();
  const isCollapsed = useAppSelector((state) => state.ui.isSidebarCollapsed);
  const user = useAppSelector((state) => state.auth.user);

  useEffect(() => {
    const syncTab = () => {
      if (typeof window !== "undefined") {
        setCurrentTab(new URLSearchParams(window.location.search).get("tab"));
      }
    };
    syncTab();
    window.addEventListener("popstate", syncTab);
    window.addEventListener("yarntrace:dashboard-tab", syncTab);
    return () => {
      window.removeEventListener("popstate", syncTab);
      window.removeEventListener("yarntrace:dashboard-tab", syncTab);
    };
  }, [pathname]);

  const effectiveCollapsed = isMobile ? false : isCollapsed;

  const mainItems = NAVIGATION_ITEMS.filter((i) => i.section === "MAIN");
  const commercialItems = NAVIGATION_ITEMS.filter((i) => i.section === "COMMERCIAL");
  const plantItems = NAVIGATION_ITEMS.filter((i) => i.section === "PLANT");
  const reportingItems = NAVIGATION_ITEMS.filter((i) => i.section === "REPORTING");
  const adminItems = NAVIGATION_ITEMS.filter((i) => i.section === "ADMINISTRATION");

  const hasPermission = (requiredPermission?: string) => {
    if (!requiredPermission) return true;
    if (!user) return false;
    if (user.role?.code === "ADMIN") return true;
    return user.permissions?.includes(requiredPermission);
  };

  const renderNavGroup = (title: string, items: typeof NAVIGATION_ITEMS, isFirst = false) => {
    const visibleItems = items.filter((item) => hasPermission(item.requiredPermission));
    if (visibleItems.length === 0) return null;

    return (
      <div className={isFirst ? "mb-4" : "mt-5 mb-4"}>
        {!effectiveCollapsed && (
          <h4 className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
            {title}
          </h4>
        )}
        <div className="space-y-0.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const [itemPath, itemQuery] = item.href.split("?");
            const isDelayItem = itemQuery === "tab=delays";
            const isActive = isDelayItem
              ? pathname === "/dashboard" && currentTab === "delays"
              : item.href === "/dashboard"
                ? pathname === "/dashboard" && currentTab !== "delays"
                : pathname === itemPath || pathname.startsWith(`${itemPath}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => {
                  if (itemPath === "/dashboard" && typeof window !== "undefined") {
                    const nextTab = isDelayItem ? "delays" : null;
                    setCurrentTab(nextTab);
                    window.dispatchEvent(
                      new CustomEvent("yarntrace:dashboard-tab", {
                        detail: nextTab || "overview",
                      })
                    );
                  }
                  if (isMobile && onMobileClose) {
                    onMobileClose();
                  }
                }}
                className={cn(
                  "flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors group",
                  isActive
                    ? "bg-brand-50 text-brand-800 font-semibold border border-brand-200/70"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent"
                )}
                title={effectiveCollapsed ? item.title : undefined}
              >
                <Icon
                  strokeWidth={1.75}
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive ? "text-brand-700" : "text-slate-400 group-hover:text-slate-600"
                  )}
                />
                {!effectiveCollapsed && <span className="truncate">{item.title}</span>}
                {item.badge && !effectiveCollapsed && (
                  <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-600 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside
      className={cn(
        "relative flex flex-col border-r border-slate-200/90 bg-white transition-[width] duration-150 z-30 select-none h-full",
        isMobile ? "w-full" : effectiveCollapsed ? "w-[60px]" : "w-60"
      )}
    >
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200/80 px-3.5">
        <Link
          href="/dashboard"
          onClick={() => {
            if (isMobile && onMobileClose) {
              onMobileClose();
            }
          }}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white border border-slate-200">
            <Image
              src="/logo-icon.png"
              alt="YarnTrace Logo"
              width={28}
              height={28}
              className="h-6 w-6 object-contain"
              priority
            />
          </div>
          {!effectiveCollapsed && (
            <div className="flex flex-col leading-none">
              <span className="font-display text-sm font-semibold tracking-tight text-slate-900">
                YarnTrace
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">
                Vallabh Textiles ERP
              </span>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center transition-colors"
            title="Close menu"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => dispatch(toggleSidebar())}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 hidden lg:flex items-center justify-center transition-colors"
            title={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {effectiveCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {renderNavGroup("Main", mainItems, true)}
        {renderNavGroup("Commercial", commercialItems)}
        {renderNavGroup("Plant Operations", plantItems)}
        {renderNavGroup("Reporting", reportingItems)}
        {renderNavGroup("Administration", adminItems)}
      </div>

      {/* Footer Plant Indicator */}
      <div className="border-t border-slate-200/80 px-3 py-2.5 bg-slate-50/60">
        {!effectiveCollapsed ? (
          <div className="flex items-center justify-between text-[11px] text-slate-600 px-1">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span className="font-medium text-slate-700">Plant 04</span>
            </div>
            <Link
              href="/traceability"
              className="text-[11px] font-mono text-brand-700 hover:text-brand-800 transition-colors"
              title="Open Lot Traceability"
            >
              Trace Lot
            </Link>
          </div>
        ) : (
          <div className="flex justify-center" title="Plant 04 Active">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
          </div>
        )}
      </div>
    </aside>
  );
}
