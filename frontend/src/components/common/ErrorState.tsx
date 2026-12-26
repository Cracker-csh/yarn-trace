import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "../ui/button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export default function ErrorState({
  title = "Failed to load data",
  message = "An error occurred while communicating with the YarnTrace backend server.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-red-200 bg-red-50/40 px-6 py-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-red-100/80 text-red-700 mb-3 border border-red-200">
        <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
      </div>
      <h4 className="font-display text-sm font-semibold text-slate-900">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-slate-600">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <Button onClick={onRetry} variant="outline" size="sm" className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Request</span>
          </Button>
        </div>
      )}
    </div>
  );
}
