"use client";

import React from "react";
import { Download, Loader2, Monitor, Sparkles, Square } from "lucide-react";
import { ASPECT_RATIOS, getOutputDimensions } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import type { AspectRatio } from "@/types/studio";
import { CollapsibleCard } from "./CollapsibleCard";

interface ExportSectionProps {
  onExportClick: () => void;
  onCancelExport: () => void;
  isExporting: boolean;
}

const RATIOS: AspectRatio[] = ["9:16", "16:9", "1:1", "4:5"];

export function ExportSection({
  onExportClick,
  onCancelExport,
  isExporting,
}: ExportSectionProps) {
  const project = useStudioStore((s) => s.project);
  const exportProgress = useStudioStore((s) => s.exportProgress);
  const setAspectRatio = useStudioStore((s) => s.setAspectRatio);
  const updateExportSettings = useStudioStore((s) => s.updateExportSettings);

  const es = project.exportSettings;
  const dims = getOutputDimensions(project.aspectRatio, es.resolution);

  return (
    <div className="space-y-3">
      <CollapsibleCard
        title="Aspect Ratio & Canvas"
        badge={`${dims.width}×${dims.height}`}
        icon={<Monitor className="w-3.5 h-3.5" />}
      >
        <div className="grid grid-cols-2 gap-1.5">
          {RATIOS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setAspectRatio(r)}
              className={cn(
                "px-2.5 py-2 rounded-lg border text-left transition",
                project.aspectRatio === r
                  ? "border-amber-400 bg-amber-500/15 text-amber-100"
                  : "border-white/10 bg-obsidian-900 hover:border-white/25 text-slate-300"
              )}
            >
              <div className="text-xs font-mono font-bold">{ASPECT_RATIOS[r].label}</div>
              <div className="text-[10px] text-slate-400 truncate">{ASPECT_RATIOS[r].platform}</div>
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-[11px] text-slate-300">Show Platform Safe-Zone Overlay</span>
          <input
            type="checkbox"
            checked={es.showSafeZone}
            onChange={(e) => updateExportSettings({ showSafeZone: e.target.checked })}
            className="accent-cyan-400 w-4 h-4"
          />
        </label>
      </CollapsibleCard>

      <CollapsibleCard
        title="VFX, Crop & Finale Polish"
        icon={<Sparkles className="w-3.5 h-3.5" />}
      >
        <div className="space-y-2.5">
          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Corner Watermark Crop</span>
              <span className="font-mono text-amber-400">{es.cornerWatermarkCrop}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={15}
              step={1}
              value={es.cornerWatermarkCrop}
              onChange={(e) =>
                updateExportSettings({ cornerWatermarkCrop: parseInt(e.target.value, 10) })
              }
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">35mm Film Grain Overlay</span>
              <span className="font-mono text-amber-400">
                {Math.round(es.globalFilmGrain * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.02}
              value={es.globalFilmGrain}
              onChange={(e) =>
                updateExportSettings({ globalFilmGrain: parseFloat(e.target.value) })
              }
              className="studio-slider"
            />
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-[11px] text-slate-300">Parallax Dust Particles</span>
            <input
              type="checkbox"
              checked={es.parallaxDust}
              onChange={(e) => updateExportSettings({ parallaxDust: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
          </label>

          <div className="pt-2 border-t border-white/5 space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[11px] text-slate-200 font-medium">
                Finale Title Overlay + Fade to Black
              </span>
              <input
                type="checkbox"
                checked={es.finaleEnabled}
                onChange={(e) => updateExportSettings({ finaleEnabled: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
            </label>

            {es.finaleEnabled && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={es.finaleTitle}
                  onChange={(e) => updateExportSettings({ finaleTitle: e.target.value })}
                  placeholder="Finale Title"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  value={es.finaleSubtitle}
                  onChange={(e) => updateExportSettings({ finaleSubtitle: e.target.value })}
                  placeholder="Subtitle"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-slate-300"
                />
                <div>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span className="text-slate-400">Finale Duration</span>
                    <span className="font-mono text-amber-400">{es.finaleDuration.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={0.2}
                    value={es.finaleDuration}
                    onChange={(e) =>
                      updateExportSettings({ finaleDuration: parseFloat(e.target.value) })
                    }
                    className="studio-slider"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="Encoder & Render Settings" icon={<Download className="w-3.5 h-3.5" />}>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Resolution</label>
            <select
              value={es.resolution}
              onChange={(e) =>
                updateExportSettings({ resolution: e.target.value as "1080p" | "4k" })
              }
              className="w-full px-2 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white"
            >
              <option value="1080p">1080p HD</option>
              <option value="4k">4K UHD</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Frame Rate</label>
            <select
              value={es.fps}
              onChange={(e) =>
                updateExportSettings({ fps: parseInt(e.target.value, 10) as 24 | 30 | 60 })
              }
              className="w-full px-2 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white"
            >
              <option value={24}>24 fps (Cinema)</option>
              <option value={30}>30 fps (Standard)</option>
              <option value={60}>60 fps (Smooth)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Container Preference</label>
            <select
              value={es.preferFormat}
              onChange={(e) =>
                updateExportSettings({ preferFormat: e.target.value as "mp4" | "webm" })
              }
              className="w-full px-2 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white"
            >
              <option value="mp4">MP4 H.264 (Auto fallback)</option>
              <option value="webm">WebM VP9 / Opus</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">
              Bitrate ({es.bitrateMbps} Mbps)
            </label>
            <input
              type="range"
              min={4}
              max={40}
              step={2}
              value={es.bitrateMbps}
              onChange={(e) =>
                updateExportSettings({ bitrateMbps: parseInt(e.target.value, 10) })
              }
              className="studio-slider mt-2"
            />
          </div>
        </div>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-[11px] text-slate-300">Mute Speakers During Export</span>
          <input
            type="checkbox"
            checked={es.muteDuringExport}
            onChange={(e) => updateExportSettings({ muteDuringExport: e.target.checked })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>

        {isExporting ? (
          <div className="space-y-2 pt-2">
            <div className="h-2 rounded-full bg-obsidian-950 overflow-hidden border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-cyan-400 transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelExport}
              className="w-full py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-semibold text-xs flex items-center justify-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Cancel Export ({exportProgress}%)</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onExportClick}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:brightness-110 text-obsidian-950 font-bold text-xs flex items-center justify-center gap-2 shadow-glow transition"
          >
            <Download className="w-4 h-4" />
            <span>
              Render & Export {dims.width}×{dims.height}
            </span>
          </button>
        )}
      </CollapsibleCard>
    </div>
  );
}
