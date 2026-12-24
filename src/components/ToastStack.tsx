"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";

export function ToastStack() {
  const toasts = useStudioStore((s) => s.toasts);
  const dismissToast = useStudioStore((s) => s.dismissToast);
  const openTroubleshooterFor = useStudioStore((s) => s.openTroubleshooterFor);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const Icon =
          toast.kind === "success"
            ? CheckCircle2
            : toast.kind === "error"
            ? AlertCircle
            : toast.kind === "warning"
            ? AlertCircle
            : Info;

        return (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto rounded-xl border p-3 shadow-2xl backdrop-blur-md flex items-start gap-2.5",
              toast.kind === "error"
                ? "border-rose-500/50 bg-obsidian-900/95 text-rose-100"
                : toast.kind === "warning"
                ? "border-amber-500/50 bg-obsidian-900/95 text-amber-100"
                : toast.kind === "success"
                ? "border-emerald-500/40 bg-obsidian-900/95 text-emerald-100"
                : "border-white/15 bg-obsidian-900/95 text-slate-100"
            )}
          >
            <Icon
              className={cn(
                "w-4 h-4 shrink-0 mt-0.5",
                toast.kind === "error"
                  ? "text-rose-400"
                  : toast.kind === "warning"
                  ? "text-amber-400"
                  : toast.kind === "success"
                  ? "text-emerald-400"
                  : "text-cyan-400"
              )}
            />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold leading-snug">{toast.title}</div>
              {toast.message && (
                <div className="text-[11px] text-slate-300/90 mt-0.5 break-words">
                  {toast.message}
                </div>
              )}
              {toast.diagnostic && (
                <button
                  type="button"
                  onClick={() => {
                    openTroubleshooterFor(toast.diagnostic!);
                    dismissToast(toast.id);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/20 border border-violet-400/40 hover:bg-violet-500/30 text-violet-200 text-[11px] font-medium transition"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Resolve with Gemini</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
