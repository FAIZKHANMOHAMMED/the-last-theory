"use client";

import React from "react";
import {
  Captions,
  Download,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Type,
  Wand2,
} from "lucide-react";
import { CAPTION_STYLES } from "@/lib/constants";
import { exportChunksToSrt, exportChunksToVtt } from "@/lib/captionEngine";
import { getTimelineAtVoiceoverOffset } from "@/lib/pacing";
import { cn, downloadBlob, formatTimecode } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import { CollapsibleCard } from "./CollapsibleCard";

interface CaptionsSectionProps {
  onSeek: (time: number) => void;
  onRunPauseSync: (snapScenes: boolean) => void;
  onRunAsrAlign: () => void;
}

export function CaptionsSection({
  onSeek,
  onRunPauseSync,
  onRunAsrAlign,
}: CaptionsSectionProps) {
  const project = useStudioStore((s) => s.project);
  const activeChunkId = useStudioStore((s) => s.activeChunkId);
  const currentTime = useStudioStore((s) => s.currentTime);
  const tapToSyncActive = useStudioStore((s) => s.tapToSyncActive);

  const updateCaptionSettings = useStudioStore((s) => s.updateCaptionSettings);
  const regenerateCaptions = useStudioStore((s) => s.regenerateCaptions);
  const updateChunk = useStudioStore((s) => s.updateChunk);
  const nudgeChunk = useStudioStore((s) => s.nudgeChunk);
  const deleteChunk = useStudioStore((s) => s.deleteChunk);
  const addChunkAfter = useStudioStore((s) => s.addChunkAfter);
  const startTapToSync = useStudioStore((s) => s.startTapToSync);
  const stopTapToSync = useStudioStore((s) => s.stopTapToSync);

  const { captions } = project;

  const handleExportSrt = () => {
    const content = exportChunksToSrt(captions.chunks, captions.uppercase);
    downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), "reelforge-captions.srt");
  };

  const handleExportVtt = () => {
    const content = exportChunksToVtt(captions.chunks, captions.uppercase);
    downloadBlob(new Blob([content], { type: "text/vtt;charset=utf-8" }), "reelforge-captions.vtt");
  };

  return (
    <div className="space-y-3">
      {/* Script & Audio-to-Caption Mapping */}
      <CollapsibleCard
        title="Script & Audio-First Sync"
        icon={<Wand2 className="w-3.5 h-3.5" />}
      >
        <div className="flex items-center justify-between">
          <label className="text-[11px] text-slate-300 font-medium">Narration Script</label>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={captions.enabled}
              onChange={(e) => updateCaptionSettings({ enabled: e.target.checked })}
              className="accent-amber-500"
            />
            Show Captions
          </label>
        </div>

        <textarea
          rows={4}
          value={captions.script}
          onChange={(e) => updateCaptionSettings({ script: e.target.value })}
          placeholder="Paste your narration script here..."
          className="w-full p-2.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-400/60 resize-y"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onRunPauseSync(false)}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-obsidian-950 font-semibold text-[11px] transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Auto-Sync Pauses</span>
          </button>

          <button
            type="button"
            onClick={() => (tapToSyncActive ? stopTapToSync(true) : startTapToSync(currentTime))}
            className={cn(
              "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-semibold transition",
              tapToSyncActive
                ? "border-rose-400 bg-rose-500/20 text-rose-200"
                : "border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200"
            )}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{tapToSyncActive ? "Finish Tap Sync" : "Tap-to-Sync"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => regenerateCaptions()}
            className="px-2 py-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-800 text-[10px] text-slate-300"
          >
            Re-map Script Words
          </button>
          <button
            type="button"
            onClick={onRunAsrAlign}
            className="px-2 py-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20 text-[10px] text-violet-200"
          >
            ASR Forced-Align Hook
          </button>
        </div>
      </CollapsibleCard>

      {/* 4 Caption Styles & Typography */}
      <CollapsibleCard title="Style & Typography" icon={<Type className="w-3.5 h-3.5" />}>
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => updateCaptionSettings({ style: style.id }, true)}
              className={cn(
                "p-2 rounded-lg border text-left transition",
                captions.style === style.id
                  ? "border-amber-400 bg-amber-500/10"
                  : "border-white/10 bg-obsidian-900 hover:border-white/25"
              )}
            >
              <div
                className="h-7 rounded mb-1.5 flex items-center justify-center text-[10px] font-bold tracking-wide"
                style={{ backgroundColor: style.previewBg, color: style.previewAccent }}
              >
                LIVE WORD
              </div>
              <div className="text-[11px] font-semibold text-white truncate">{style.label}</div>
            </button>
          ))}
        </div>

        <div className="space-y-2 pt-1">
          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Words per Chunk</span>
              <span className="font-mono text-amber-400">{captions.wordsPerChunk}</span>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              step={1}
              value={captions.wordsPerChunk}
              onChange={(e) =>
                updateCaptionSettings({ wordsPerChunk: parseInt(e.target.value, 10) })
              }
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Font Size</span>
              <span className="font-mono text-amber-400">{captions.fontSize}px</span>
            </div>
            <input
              type="range"
              min={28}
              max={104}
              step={2}
              value={captions.fontSize}
              onChange={(e) => updateCaptionSettings({ fontSize: parseInt(e.target.value, 10) })}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Y Position</span>
              <span className="font-mono text-amber-400">{captions.yPosition}%</span>
            </div>
            <input
              type="range"
              min={12}
              max={90}
              step={1}
              value={captions.yPosition}
              onChange={(e) => updateCaptionSettings({ yPosition: parseInt(e.target.value, 10) })}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Global Caption Pace</span>
              <span className="font-mono text-cyan-400">{captions.globalPace.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={captions.globalPace}
              onChange={(e) => updateCaptionSettings({ globalPace: parseFloat(e.target.value) })}
              className="studio-slider"
            />
          </div>

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-[11px] text-slate-300">Force Uppercase</span>
            <input
              type="checkbox"
              checked={captions.uppercase}
              onChange={(e) => updateCaptionSettings({ uppercase: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
          </label>

          {project.voiceover.duration > 0 && project.syncCaptionsToAudioPace !== false && (
            <div className="text-[10px] font-mono text-emerald-300/90 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5">
              Captions locked to paced voiceover timing (auto-tracks speed &amp; delay changes).
            </div>
          )}
        </div>
      </CollapsibleCard>

      {/* Inline Chunk Editor & Subtitle Export */}
      <CollapsibleCard
        title="Inline Chunk Editor"
        badge={`${captions.chunks.length}`}
        icon={<Captions className="w-3.5 h-3.5" />}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportSrt}
            disabled={captions.chunks.length === 0}
            className="flex-1 py-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-800 text-[11px] text-slate-200 flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Download className="w-3 h-3 text-amber-400" />
            <span>.SRT</span>
          </button>
          <button
            type="button"
            onClick={handleExportVtt}
            disabled={captions.chunks.length === 0}
            className="flex-1 py-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-800 text-[11px] text-slate-200 flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Download className="w-3 h-3 text-cyan-400" />
            <span>.VTT</span>
          </button>
          <button
            type="button"
            onClick={() => addChunkAfter()}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
          {captions.chunks.map((chunk) => {
            const isActive = chunk.id === activeChunkId;
            return (
              <div
                key={chunk.id}
                className={cn(
                  "p-2 rounded-lg border space-y-1.5 transition",
                  isActive
                    ? "border-amber-400/70 bg-amber-500/10"
                    : "border-white/10 bg-obsidian-950/70"
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const target =
                        project.voiceover.duration > 0 && project.syncCaptionsToAudioPace !== false
                          ? getTimelineAtVoiceoverOffset(project, chunk.start)
                          : chunk.start;
                      onSeek(target + 0.02);
                    }}
                    className="text-[10px] font-mono text-amber-400 hover:underline"
                    title="Jump to chunk"
                  >
                    {formatTimecode(chunk.start)} → {formatTimecode(chunk.end)}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteChunk(chunk.id)}
                    className="text-slate-500 hover:text-rose-400 p-0.5"
                    title="Delete chunk"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <input
                  type="text"
                  value={chunk.text}
                  onChange={(e) => updateChunk(chunk.id, { text: e.target.value })}
                  className="w-full px-2 py-1 rounded bg-obsidian-900 border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400/50"
                />

                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => nudgeChunk(chunk.id, "start", -0.1)}
                      className="px-1 py-0.5 rounded bg-obsidian-800 hover:bg-obsidian-700 text-slate-300"
                    >
                      -0.1
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      value={chunk.start}
                      onChange={(e) =>
                        updateChunk(chunk.id, { start: Math.max(0, parseFloat(e.target.value) || 0) })
                      }
                      className="w-full min-w-0 px-1 py-0.5 rounded bg-obsidian-900 border border-white/10 text-center text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => nudgeChunk(chunk.id, "start", 0.1)}
                      className="px-1 py-0.5 rounded bg-obsidian-800 hover:bg-obsidian-700 text-slate-300"
                    >
                      +0.1
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => nudgeChunk(chunk.id, "end", -0.1)}
                      className="px-1 py-0.5 rounded bg-obsidian-800 hover:bg-obsidian-700 text-slate-300"
                    >
                      -0.1
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      value={chunk.end}
                      onChange={(e) =>
                        updateChunk(chunk.id, {
                          end: Math.max(chunk.start + 0.1, parseFloat(e.target.value) || 0.2),
                        })
                      }
                      className="w-full min-w-0 px-1 py-0.5 rounded bg-obsidian-900 border border-white/10 text-center text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => nudgeChunk(chunk.id, "end", 0.1)}
                      className="px-1 py-0.5 rounded bg-obsidian-800 hover:bg-obsidian-700 text-slate-300"
                    >
                      +0.1
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CollapsibleCard>
    </div>
  );
}
