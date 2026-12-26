"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft, LayoutDashboard, Lock } from "lucide-react";
import { Button } from "../ui/button";
import { usePermissions } from "../../hooks/usePermissions";

interface AccessDeniedProps {
  moduleName?: string;
  requiredPermission?: string;
  description?: string;
}

export default function AccessDenied({
  moduleName = "Restricted Module",
  requiredPermission = "manage_parties",
  description = "Your current role does not have authorization to view or access this section.",
}: AccessDeniedProps) {
  const { user, roleCode } = usePermissions();

  const roleName = user?.role?.name || roleCode || (user ? "Viewer" : "Guest / Not Signed In");
  const userEmail = user?.email || "Not Signed In";

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg border border-slate-200 shadow-card p-6 text-center space-y-4">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-md bg-red-50 text-red-700 border border-red-200">
          <ShieldAlert className="h-5 w-5" />
        </div>

        <div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200 mb-1.5">
            <Lock className="h-3 w-3" />
            403 Restricted
          </span>
          <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
            Access Restricted
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {description}
          </p>
        </div>

        <div className="bg-slate-50 rounded-md p-3 border border-slate-200 text-left space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-slate-500">Requested Area</span>
            <span className="font-medium text-slate-800">{moduleName}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-slate-500">Signed-in User</span>
            <span className="font-mono text-slate-700 truncate max-w-[180px]">{userEmail}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-slate-500">Assigned Role</span>
            <span className="font-medium text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
              {roleName}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-slate-500">Required Scope</span>
            <span className="font-mono text-[11px] text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
              {requiredPermission}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-1">
          <Link href="/dashboard" className="w-full">
            <Button variant="primary" size="sm" className="w-full gap-1.5">
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Go to Dashboard</span>
            </Button>
          </Link>
          <Link href="/workflow" className="w-full">
            <Button variant="outline" size="sm" className="w-full gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Stock Workflow</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
