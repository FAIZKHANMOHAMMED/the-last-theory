"use client";

import React from "react";
import {
  AlertTriangle,
  Download,
  Film,
  FolderKanban,
  Loader2,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import { ASPECT_RATIOS, getOutputDimensions } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import type { AspectRatio } from "@/types/studio";

interface TopBarProps {
  onQuickSave: () => void;
  onImportClick: () => void;
  onExportClick: () => void;
  isExporting: boolean;
}

const RATIO_ORDER: AspectRatio[] = ["9:16", "16:9", "1:1", "4:5"];

export function TopBar({
  onQuickSave,
  onImportClick,
  onExportClick,
  isExporting,
}: TopBarProps) {
  const project = useStudioStore((s) => s.project);
  const status = useStudioStore((s) => s.status);
  const statusLabel = useStudioStore((s) => s.statusLabel);
  const exportProgress = useStudioStore((s) => s.exportProgress);
  const pastLen = useStudioStore((s) => s.past.length);
  const futureLen = useStudioStore((s) => s.future.length);
  const gemini = useStudioStore((s) => s.gemini);
  const activeDiagnostic = useStudioStore((s) => s.activeDiagnostic);

  const setAspectRatio = useStudioStore((s) => s.setAspectRatio);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setProjectsModalOpen = useStudioStore((s) => s.setProjectsModalOpen);
  const setGeminiAccountModalOpen = useStudioStore((s) => s.setGeminiAccountModalOpen);
  const setGeminiDrawerOpen = useStudioStore((s) => s.setGeminiDrawerOpen);

  const dims = getOutputDimensions(project.aspectRatio, project.exportSettings.resolution);

  const statusClasses =
    status === "ready"
      ? "border-slate-600/50 bg-slate-800/70 text-slate-300"
      : status === "audio_loaded"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
      : status === "rendering"
      ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
      : status === "downloaded"
      ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
      : "border-rose-500/50 bg-rose-500/15 text-rose-300";

  return (
    <header className="h-14 shrink-0 border-b border-white/10 bg-obsidian-900/95 backdrop-blur-md px-3 md:px-4 flex items-center justify-between gap-2 z-30">
      {/* Left: Brand & Project title */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 via-amber-500 to-rose-600 flex items-center justify-center shadow-glow">
            <Film className="w-4 h-4 text-obsidian-950 stroke-[2.5]" />
          </div>
          <div className="hidden sm:block leading-tight">
            <div className="font-display font-bold text-sm tracking-tight text-white">
              THE LAST <span className="text-amber-400">THEORY</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 truncate max-w-[140px]">
              {project.name}
            </div>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-1 bg-obsidian-850 border border-white/10 rounded-lg p-0.5">
          {RATIO_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setAspectRatio(r)}
              title={`${ASPECT_RATIOS[r].label} · ${ASPECT_RATIOS[r].platform}`}
              className={cn(
                "px-2 py-1 text-[11px] font-mono font-medium rounded-md transition",
                project.aspectRatio === r
                  ? "bg-amber-500 text-obsidian-950 font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              )}
            >
              {r}
            </button>
          ))}
        </div>

        <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border border-white/10 bg-obsidian-850 text-[10px] font-mono text-slate-400">
          {dims.width}×{dims.height} · {project.exportSettings.fps}fps
        </span>
      </div>

      {/* Center: Live Status Pill */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono",
            statusClasses
          )}
        >
          {status === "rendering" ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : status === "error" ? (
            <AlertTriangle className="w-3 h-3" />
          ) : (
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full",
                status === "audio_loaded"
                  ? "bg-emerald-400"
                  : status === "downloaded"
                  ? "bg-cyan-400"
                  : "bg-slate-400"
              )}
            />
          )}
          <span>{status === "rendering" ? `Rendering ${exportProgress}%` : statusLabel}</span>
          {status === "error" && activeDiagnostic && (
            <button
              type="button"
              onClick={() => setGeminiDrawerOpen(true)}
              className="ml-1 underline text-rose-200 hover:text-white"
            >
              Resolve
            </button>
          )}
        </div>
      </div>

      {/* Right: Undo/Redo, Gemini AI Badge, Save/Load, Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden sm:flex items-center bg-obsidian-850 border border-white/10 rounded-lg p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={pastLen === 0}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={futureLen === 0}
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Gemini AI Status Badge */}
        <button
          type="button"
          onClick={() =>
            gemini.connected ? setGeminiDrawerOpen(true) : setGeminiAccountModalOpen(true)
          }
          onContextMenu={(e) => {
            e.preventDefault();
            setGeminiAccountModalOpen(true);
          }}
          title={
            gemini.connected
              ? `Gemini Connected · ${gemini.accountEmail || gemini.model} (Click to open Troubleshooter/Copilot)`
              : "Connect Google Account / Gemini AI for Error Resolving"
          }
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition",
            gemini.connected
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              : "border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20"
          )}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="truncate max-w-[155px]">
            {gemini.connected
              ? gemini.accountEmail
                ? gemini.accountEmail.split("@")[0]
                : `Gemini · ${gemini.model.replace("gemini-", "")}`
              : "Connect Gemini"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setProjectsModalOpen(true)}
          title="Projects Dashboard"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-obsidian-850 hover:bg-obsidian-700 text-xs text-slate-200 transition"
        >
          <FolderKanban className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Projects</span>
        </button>

        <button
          type="button"
          onClick={onQuickSave}
          title="Save Project Now"
          className="p-1.5 rounded-lg border border-white/10 bg-obsidian-850 hover:bg-obsidian-700 text-slate-200 transition"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onImportClick}
          title="Import .thelasttheory.json"
          className="hidden sm:inline-flex p-1.5 rounded-lg border border-white/10 bg-obsidian-850 hover:bg-obsidian-700 text-slate-200 transition"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onExportClick}
          disabled={isExporting}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-obsidian-950 font-semibold text-xs shadow-glow disabled:opacity-60 transition"
        >
          {isExporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>{isExporting ? `${exportProgress}%` : "Export"}</span>
        </button>
      </div>
    </header>
  );
}
