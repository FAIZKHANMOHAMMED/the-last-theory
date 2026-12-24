"use client";

import React, { useState } from "react";
import {
  Check,
  Gauge,
  Maximize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ASPECT_RATIOS } from "@/lib/constants";
import {
  getGlobalAudioMultiplier,
  getGlobalVideoMultiplier,
  PACE_PRESET_SPEEDS,
} from "@/lib/pacing";
import { cn, formatTimecode, getTotalTimelineDuration } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";

interface PreviewStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (time: number) => void;
  onToggleFullscreen: () => void;
}

export function PreviewStage({
  canvasRef,
  onTogglePlay,
  onRestart,
  onSeek,
  onToggleFullscreen,
}: PreviewStageProps) {
  const project = useStudioStore((s) => s.project);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const currentTime = useStudioStore((s) => s.currentTime);
  const tapToSyncActive = useStudioStore((s) => s.tapToSyncActive);
  const tapWords = useStudioStore((s) => s.tapWords);
  const tapIndex = useStudioStore((s) => s.tapIndex);
  const updateExportSettings = useStudioStore((s) => s.updateExportSettings);
  const setSfxVolume = useStudioStore((s) => s.setSfxVolume);
  const setGlobalMasterSpeed = useStudioStore((s) => s.setGlobalMasterSpeed);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const stampTapWord = useStudioStore((s) => s.stampTapWord);
  const stopTapToSync = useStudioStore((s) => s.stopTapToSync);
  const [paceMenuOpen, setPaceMenuOpen] = useState(false);

  const gVid = getGlobalVideoMultiplier(project);
  const gAud = getGlobalAudioMultiplier(project);
  const hasIndependentPace = Math.abs(gVid - 1) > 0.01 || Math.abs(gAud - 1) > 0.01;

  const totalDuration = getTotalTimelineDuration(
    project.scenes,
    project.globalMasterSpeed,
    project.exportSettings.finaleEnabled,
    project.exportSettings.finaleDuration
  );
  const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  // Compute CSS aspect ratio matching selected ratio
  const cssAspect =
    project.aspectRatio === "9:16"
      ? "9 / 16"
      : project.aspectRatio === "16:9"
      ? "16 / 9"
      : project.aspectRatio === "4:5"
      ? "4 / 5"
      : "1 / 1";

  const nextTapPreview = tapWords
    .slice(tapIndex, tapIndex + Math.max(1, project.captions.wordsPerChunk))
    .join(" ");

  return (
    <div className="flex-1 min-h-0 flex flex-col studio-stage-grid relative overflow-hidden">
      {/* Stage Top Utility Overlay */}
      <div className="flex items-center justify-between px-4 py-2 shrink-0">
        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
          <span className="px-2 py-0.5 rounded bg-obsidian-850/90 border border-white/10 text-amber-400">
            {ASPECT_RATIOS[project.aspectRatio].label}
          </span>
          <span className="hidden sm:inline text-slate-500">
            {ASPECT_RATIOS[project.aspectRatio].platform}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              updateExportSettings({ showSafeZone: !project.exportSettings.showSafeZone })
            }
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono transition",
              project.exportSettings.showSafeZone
                ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                : "border-white/10 bg-obsidian-850/80 text-slate-400 hover:text-white"
            )}
          >
            <Shield className="w-3 h-3" />
            <span>Safe Zone</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Fullscreen Preview"
            className="p-1.5 rounded-md border border-white/10 bg-obsidian-850/80 text-slate-400 hover:text-white transition"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tap-to-Sync Banner when active */}
      {tapToSyncActive && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-lg border border-amber-500/50 bg-amber-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
            <div className="text-xs truncate">
              <span className="text-amber-300 font-semibold mr-2">TAP-TO-SYNC LIVE</span>
              <span className="text-white font-mono">
                Next: &ldquo;{nextTapPreview || "Done"}&rdquo;
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => stampTapWord(currentTime)}
              className="px-2.5 py-1 rounded bg-amber-500 text-obsidian-950 font-semibold text-[11px]"
            >
              Stamp (Space)
            </button>
            <button
              type="button"
              onClick={() => stopTapToSync(true)}
              title="Finish & Commit"
              className="p-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => stopTapToSync(false)}
              title="Cancel"
              className="p-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Responsive Canvas Frame */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-4 pb-2 overflow-hidden">
        <div
          className="relative max-h-full max-w-full rounded-xl overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85)] border border-white/15 bg-black flex items-center justify-center"
          style={{
            aspectRatio: cssAspect,
            height: project.aspectRatio === "16:9" ? "auto" : "100%",
            width: project.aspectRatio === "16:9" ? "100%" : "auto",
            maxHeight: "100%",
            maxWidth: "100%",
          }}
        >
          <canvas
            ref={canvasRef}
            onClick={onTogglePlay}
            className="w-full h-full block cursor-pointer"
          />
          {!isPlaying && currentTime === 0 && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/10 transition group"
              aria-label="Play preview"
            >
              <div className="w-14 h-14 rounded-full bg-obsidian-950/75 border border-amber-400/60 backdrop-blur-md flex items-center justify-center shadow-glow group-hover:scale-105 transition">
                <Play className="w-6 h-6 text-amber-400 fill-amber-400 ml-0.5" />
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Transport Controls & Progress Bar */}
      <div className="shrink-0 px-4 py-2.5 border-t border-white/10 bg-obsidian-900/90 backdrop-blur-md">
        {/* Interactive thin progress scrubber */}
        <div
          className="h-1.5 w-full rounded-full bg-obsidian-700 cursor-pointer relative mb-2.5 overflow-hidden group"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(frac * totalDuration);
          }}
        >
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-cyan-400 transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-obsidian-950 flex items-center justify-center shadow-glow transition"
              title="Play / Pause (Space)"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-8 h-8 rounded-lg border border-white/10 bg-obsidian-850 hover:bg-obsidian-700 text-slate-300 flex items-center justify-center transition"
              title="Restart (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="ml-1 font-mono text-xs tabular-nums">
              <span className="text-white font-semibold">{formatTimecode(currentTime)}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-slate-400">{formatTimecode(totalDuration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={() => setPaceMenuOpen((o) => !o)}
                className={cn(
                  "flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-mono transition",
                  paceMenuOpen || hasIndependentPace || Math.abs(project.globalMasterSpeed - 1) > 0.01
                    ? "border-amber-400/50 bg-amber-500/10 text-amber-300"
                    : "border-white/10 bg-obsidian-850 text-slate-300 hover:text-white"
                )}
                title="Quick Audio & Video Pace Controls"
              >
                <Gauge className="w-3 h-3 text-amber-400" />
                <span>{project.globalMasterSpeed.toFixed(2)}×</span>
                {hasIndependentPace && (
                  <span className="hidden sm:inline text-[9px] text-cyan-300">
                    V{gVid.toFixed(1)}·A{gAud.toFixed(1)}
                  </span>
                )}
              </button>

              {paceMenuOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-56 rounded-xl border border-white/15 bg-obsidian-900/95 backdrop-blur-md shadow-2xl p-2.5 z-30 space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-white">Master Speed</span>
                    <span className="font-mono text-amber-400">
                      {project.globalMasterSpeed.toFixed(2)}×
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {PACE_PRESET_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          setGlobalMasterSpeed(spd);
                          setPaceMenuOpen(false);
                        }}
                        className={cn(
                          "py-1 rounded border text-[10px] font-mono font-semibold transition",
                          Math.abs(project.globalMasterSpeed - spd) < 0.01
                            ? "border-amber-400 bg-amber-500 text-obsidian-950"
                            : "border-white/10 bg-obsidian-850 hover:border-white/25 text-slate-200"
                        )}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorTab("pace");
                      setPaceMenuOpen(false);
                    }}
                    className="w-full py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-[10px] font-semibold text-cyan-200 transition"
                  >
                    Open Full Pace Manager →
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSfxVolume(project.sfxVolume > 0 ? 0 : 0.17)}
                className="text-slate-400 hover:text-white transition"
                title="Toggle SFX Volume"
              >
                {project.sfxVolume <= 0.001 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={0.3}
                step={0.01}
                value={project.sfxVolume}
                onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                className="studio-slider !w-20"
                title={`SFX Volume: ${Math.round(project.sfxVolume * 100)}%`}
              />
              <span className="text-[10px] font-mono text-slate-400 w-7 text-right">
                {Math.round(project.sfxVolume * 100)}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
