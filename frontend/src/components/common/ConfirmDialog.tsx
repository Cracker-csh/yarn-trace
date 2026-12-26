import React from "react";
import { AlertTriangle, AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "destructive";
  isLoading?: boolean;
  onConfirm: () => void;
}

export default function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  isLoading = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px] p-4 sm:p-5 w-full">
        <DialogHeader className="mb-0 pr-0">
          <div className="flex flex-col sm:flex-row items-start gap-3">
            <div className="shrink-0">
              {variant === "destructive" ? (
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-red-50 border border-red-200">
                  <AlertTriangle className="h-4.5 w-4.5 text-red-700" strokeWidth={2} />
                </div>
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-50 border border-brand-200">
                  <AlertCircle className="h-4.5 w-4.5 text-brand-700" strokeWidth={2} />
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1 pt-0.5 min-w-0">
              <DialogTitle className="text-sm sm:text-base font-semibold text-slate-900 break-words">{title}</DialogTitle>
              <DialogDescription className="text-xs text-slate-600 leading-relaxed break-words">
                {description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogFooter className="mt-5 pt-3 border-t border-slate-100 sm:space-x-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
            size="sm"
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={onConfirm}
            isLoading={isLoading}
            size="sm"
            className="w-full sm:w-auto"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
