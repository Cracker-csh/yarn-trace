"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import TopNav from "./TopNav";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { setMobileMenuOpen } from "../../store/slices/uiSlice";
import { usePermissions } from "../../hooks/usePermissions";
import AccessDenied from "../common/AccessDenied";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [hasMounted, setHasMounted] = useState(false);
  const isMobileMenuOpen = useAppSelector((state) => state.ui.isMobileMenuOpen);
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isInitialized } = useAppSelector((state) => state.auth);
  const { isAdmin, hasPermission } = usePermissions();

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Strict Mode: Redirect immediately if unauthenticated
  useEffect(() => {
    if (hasMounted && isInitialized && (!isAuthenticated || !user)) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [hasMounted, isInitialized, isAuthenticated, user, router, pathname]);

  // Close mobile drawer on route change
  useEffect(() => {
    dispatch(setMobileMenuOpen(false));
  }, [pathname, dispatch]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  // Strict Mode: Ensure SSR and initial client hydration produce identical DOM
  if (!hasMounted || !isInitialized || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f5f6f8]">
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-700">Verifying security session...</p>
        </div>
      </div>
    );
  }

  // Strict Route Permission Evaluation
  const getRouteRestriction = (path: string) => {
    if (isAdmin) return null; // Admin has unrestricted system-wide access

    if (path.startsWith("/parties")) {
      if (!hasPermission("manage_parties") && !hasPermission("manage_suppliers")) {
        return {
          moduleName: "Commercial Partners & Suppliers",
          requiredPermission: "manage_parties",
          description: "Access to Commercial Suppliers and Master Directory is restricted to authorized Stock and Purchasing Heads.",
        };
      }
    }

    if (path.startsWith("/users")) {
      if (!hasPermission("manage_users")) {
        return {
          moduleName: "User Management & Directory",
          requiredPermission: "manage_users",
          description: "Access to User Accounts and Security settings is restricted to System Administrators.",
        };
      }
    }

    if (path.startsWith("/roles-permissions")) {
      if (!hasPermission("manage_roles")) {
        return {
          moduleName: "Role & Permission Governance",
          requiredPermission: "manage_roles",
          description: "Access to RBAC Matrices and Permission Policies is restricted to System Administrators.",
        };
      }
    }

    if (path.startsWith("/purchase-orders")) {
      if (!hasPermission("manage_purchase_orders")) {
        return {
          moduleName: "Purchase Orders & Procurement",
          requiredPermission: "manage_purchase_orders",
          description: "Access to Purchase Orders and Vendor Contracts is restricted to Purchasing Managers.",
        };
      }
    }

    if (path.startsWith("/production")) {
      if (!hasPermission("manage_production") && !hasPermission("production.view")) {
        return {
          moduleName: "Production Floor & Work Orders",
          requiredPermission: "manage_production",
          description: "Access to Production Work Orders, Floor Tracking, and Output recording is restricted to Production Teams.",
        };
      }
    }

    return null;
  };

  const restriction = getRouteRestriction(pathname);

  return (
    <div className="flex h-screen w-full min-w-0 overflow-hidden bg-[#f5f6f8]">
      {/* Desktop & Collapsible Sidebar */}
      <div className="hidden lg:flex shrink-0">
        <Sidebar />
      </div>

      {/* Mobile Drawer Sidebar */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 transition-opacity backdrop-enter"
            onClick={() => dispatch(setMobileMenuOpen(false))}
            aria-label="Close navigation overlay"
          />
          <div className="relative flex w-64 max-w-[85vw] flex-1 flex-col bg-white shadow-modal">
            <Sidebar isMobile onMobileClose={() => dispatch(setMobileMenuOpen(false))} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        <TopNav />
        <main className="flex-1 min-w-0 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 lg:px-7 lg:py-6">
          <div className="mx-auto max-w-[1440px] page-enter min-w-0">
            {restriction ? (
              <AccessDenied
                moduleName={restriction.moduleName}
                requiredPermission={restriction.requiredPermission}
                description={restriction.description}
              />
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
