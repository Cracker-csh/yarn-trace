"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Bell, Menu, Building2, ArrowRight } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { toggleMobileMenu } from "../../store/slices/uiSlice";
import { NAVIGATION_ITEMS } from "../../constants/nav";
import Breadcrumbs from "./Breadcrumbs";
import UserProfile from "./UserProfile";

export default function TopNav() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppSelector((state) => state.auth.user);

  const [quickQuery, setQuickQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const hasPermission = (requiredPermission?: string) => {
    if (!requiredPermission) return true;
    if (!user) return false;
    if (user.role?.code === "ADMIN") return true;
    return user.permissions?.includes(requiredPermission);
  };

  const trimmed = quickQuery.trim().toLowerCase();
  const matchedNav = trimmed
    ? NAVIGATION_ITEMS.filter(
        (item) =>
          hasPermission(item.requiredPermission) &&
          item.title.toLowerCase().includes(trimmed)
      ).slice(0, 6)
    : [];

  const cachedDelays = queryClient.getQueryData<{
    summary?: { lateCount?: number; atRiskCount?: number; totalActiveOrders?: number };
  }>(["plant-rollup", "delays"]);
  const alertCount =
    (cachedDelays?.summary?.lateCount ?? 0) + (cachedDelays?.summary?.atRiskCount ?? 0);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    setIsSearchOpen(false);
    if (matchedNav.length > 0 && matchedNav[0].title.toLowerCase() === q.toLowerCase()) {
      router.push(matchedNav[0].href);
    } else {
      router.push(`/traceability?lot=${encodeURIComponent(q)}`);
    }
    setQuickQuery("");
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 w-full items-center justify-between border-b border-slate-200/90 bg-white px-4 md:px-6">
      {/* Left: Mobile Toggle, Brand Mark on Mobile, Facility & Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => dispatch(toggleMobileMenu())}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden shrink-0"
          aria-label="Open sidebar menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link href="/dashboard" className="flex lg:hidden items-center gap-2 shrink-0 mr-1">
          <Image
            src="/logo-icon.png"
            alt="YarnTrace Logo"
            width={24}
            height={24}
            className="h-6 w-6 object-contain"
            priority
          />
          <span className="font-display text-sm font-semibold tracking-tight text-slate-900 hidden xs:inline">
            YarnTrace
          </span>
        </Link>

        <div className="hidden sm:flex items-center gap-2 border-r border-slate-200 pr-3 shrink-0">
          <div className="flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700">
            <Building2 className="h-3.5 w-3.5 text-slate-500" />
            <span>Mill #4 · Vallabh Textiles</span>
          </div>
        </div>

        <Breadcrumbs />
      </div>

      {/* Right: Functional Quick Search, Operational Alerts, User */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <form onSubmit={handleQuickSubmit} className="relative hidden md:block w-64 lg:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={quickQuery}
            onFocus={() => setIsSearchOpen(true)}
            onBlur={() => setTimeout(() => setIsSearchOpen(false), 150)}
            onChange={(e) => {
              setQuickQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            placeholder="Jump to module or trace lot..."
            className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 pl-8 pr-11 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/15 transition-colors"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ⌘K
          </kbd>

          {isSearchOpen && trimmed.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 rounded-md border border-slate-200 bg-white p-1 shadow-modal z-50">
              {matchedNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsSearchOpen(false);
                      setQuickQuery("");
                      router.push(item.href);
                    }}
                    className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-medium">{item.title}</span>
                    </span>
                    <span className="text-[10px] text-slate-400">{item.section}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsSearchOpen(false);
                  const q = quickQuery.trim();
                  setQuickQuery("");
                  router.push(`/traceability?lot=${encodeURIComponent(q)}`);
                }}
                className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-brand-700 hover:bg-brand-50 border-t border-slate-100 mt-1 pt-1.5"
              >
                <span className="font-medium truncate">
                  Trace lot &ldquo;{quickQuery.trim()}&rdquo;
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          )}
        </form>

        {/* Operational Alerts Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsAlertsOpen((v) => !v)}
            className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            title="Schedule & Blocker Alerts"
            aria-label="Schedule and Blocker Alerts"
          >
            <Bell className="h-4 w-4" strokeWidth={1.75} />
            {alertCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#b83232] text-[10px] font-mono font-medium text-white flex items-center justify-center tabular-nums">
                {alertCount}
              </span>
            )}
          </button>

          {isAlertsOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsAlertsOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-72 rounded-md border border-slate-200 bg-white p-3 shadow-modal z-50 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="font-semibold text-slate-900">Plant Attention</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAlertsOpen(false);
                      router.push("/dashboard?tab=delays");
                    }}
                    className="text-brand-700 hover:text-brand-800 font-medium"
                  >
                    View Delays
                  </button>
                </div>
                {cachedDelays?.summary ? (
                  <div className="mt-2.5 space-y-1.5 text-slate-600 tabular-nums">
                    <div className="flex justify-between">
                      <span>Late overdue orders</span>
                      <span className="font-mono font-medium text-red-700">
                        {cachedDelays.summary.lateCount ?? 0}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>At risk (within 5 days)</span>
                      <span className="font-mono font-medium text-amber-700">
                        {cachedDelays.summary.atRiskCount ?? 0}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Active tracked orders</span>
                      <span className="font-mono font-medium text-slate-800">
                        {cachedDelays.summary.totalActiveOrders ?? 0}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2.5 text-slate-500">
                    Open Dashboard or Management Delays to inspect active order schedules and blockers.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="h-5 w-[1px] bg-slate-200 mx-0.5" />

        <UserProfile />
      </div>
    </header>
  );
}
