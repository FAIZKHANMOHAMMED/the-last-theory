"use client";

import React from "react";
import { Captions, Gauge, Layers, Sliders, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import { ScenesSection } from "./inspector/ScenesSection";
import { PaceSection } from "./inspector/PaceSection";
import { AudioSection } from "./inspector/AudioSection";
import { CaptionsSection } from "./inspector/CaptionsSection";
import { ExportSection } from "./inspector/ExportSection";

interface InspectorPanelProps {
  onSeek: (time: number) => void;
  onExportClick: () => void;
  onCancelExport: () => void;
  isExporting: boolean;
  onUploadVoiceover: (file: File) => void;
  onRunPauseSync: (snapScenes: boolean) => void;
  onRunAsrAlign: () => void;
  onUploadSceneMedia: (sceneId: string, file: File) => void;
  onBulkUploadScenes: (files: FileList) => void;
}

const TABS = [
  { id: "scenes", label: "Scenes", icon: Layers },
  { id: "pace", label: "Pace", icon: Gauge },
  { id: "audio", label: "Audio", icon: Volume2 },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "export", label: "Export", icon: Sliders },
] as const;

export function InspectorPanel({
  onSeek,
  onExportClick,
  onCancelExport,
  isExporting,
  onUploadVoiceover,
  onRunPauseSync,
  onRunAsrAlign,
  onUploadSceneMedia,
  onBulkUploadScenes,
}: InspectorPanelProps) {
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);

  return (
    <aside className="w-full lg:w-[435px] xl:w-[475px] shrink-0 border-l border-white/10 bg-obsidian-900 flex flex-col min-h-0">
      {/* Tab Switcher */}
      <div className="grid grid-cols-5 border-b border-white/10 bg-obsidian-950/60 shrink-0">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = inspectorTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setInspectorTab(id)}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium border-b-2 transition",
                active
                  ? "border-amber-400 text-amber-300 bg-obsidian-900"
                  : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {inspectorTab === "scenes" && (
          <ScenesSection
            onUploadSceneMedia={onUploadSceneMedia}
            onBulkUploadScenes={onBulkUploadScenes}
            onSeek={onSeek}
          />
        )}
        {inspectorTab === "pace" && <PaceSection onSeek={onSeek} />}
        {inspectorTab === "audio" && (
          <AudioSection
            onUploadVoiceover={onUploadVoiceover}
            onRunPauseSync={onRunPauseSync}
            onSeek={onSeek}
          />
        )}
        {inspectorTab === "captions" && (
          <CaptionsSection
            onSeek={onSeek}
            onRunPauseSync={onRunPauseSync}
            onRunAsrAlign={onRunAsrAlign}
          />
        )}
        {inspectorTab === "export" && (
          <ExportSection
            onExportClick={onExportClick}
            onCancelExport={onCancelExport}
            isExporting={isExporting}
          />
        )}
      </div>
    </aside>
  );
}
