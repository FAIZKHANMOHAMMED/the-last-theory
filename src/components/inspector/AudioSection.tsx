"use client";

import React, { useEffect, useRef } from "react";
import { AudioWaveform, Gauge, Play, Sparkles, Trash2, Upload, Volume2 } from "lucide-react";
import { audioEngine } from "@/engine/audioEngine";
import {
  buildOffscreenWaveformCanvas,
  drawWaveformOverlay,
} from "@/engine/waveformRenderer";
import { SFX_OPTIONS } from "@/lib/constants";
import {
  getGlobalAudioMultiplier,
  getTimelineAtVoiceoverOffset,
  getVoiceoverTimelineEnd,
} from "@/lib/pacing";
import { formatTimecode, getSceneRanges, getTotalTimelineDuration } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import { CollapsibleCard } from "./CollapsibleCard";

interface AudioSectionProps {
  onUploadVoiceover: (file: File) => void;
  onRunPauseSync: (snapScenes: boolean) => void;
  onSeek: (time: number) => void;
}

export function AudioSection({
  onUploadVoiceover,
  onRunPauseSync,
  onSeek,
}: AudioSectionProps) {
  const project = useStudioStore((s) => s.project);
  const currentTime = useStudioStore((s) => s.currentTime);
  const activeChunkId = useStudioStore((s) => s.activeChunkId);
  const audioVersion = useStudioStore((s) => s.audioVersion);
  const detectedPauseCount = useStudioStore((s) => s.detectedPauseCount);
  const setSfxVolume = useStudioStore((s) => s.setSfxVolume);
  const setGlobalMasterSpeed = useStudioStore((s) => s.setGlobalMasterSpeed);
  const setGlobalAudioSpeed = useStudioStore((s) => s.setGlobalAudioSpeed);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const clearVoiceoverMeta = useStudioStore((s) => s.clearVoiceoverMeta);
  const globalAudioSpeed = getGlobalAudioMultiplier(project);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cachedWaveRef = useRef<HTMLCanvasElement | null>(null);

  const totalDuration = getTotalTimelineDuration(
    project.scenes,
    project.globalMasterSpeed,
    project.exportSettings.finaleEnabled,
    project.exportSettings.finaleDuration
  );

  useEffect(() => {
    const wave = audioEngine.waveform;
    if (!wave) {
      cachedWaveRef.current = null;
      return;
    }
    cachedWaveRef.current = buildOffscreenWaveformCanvas(
      wave.peaks,
      800,
      64,
      audioEngine.rmsEnvelope?.pauses,
      wave.duration
    );
  }, [audioVersion, project.voiceover.duration]);

  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const cuts = getSceneRanges(project.scenes, project.globalMasterSpeed)
      .slice(1)
      .map((r) => r.start);
    const hasVo = project.voiceover.duration > 0;
    const effectiveVoDuration = hasVo ? getVoiceoverTimelineEnd(project) : 0;
    const chunkTimelineRanges =
      hasVo && project.syncCaptionsToAudioPace !== false
        ? project.captions.chunks.map((c) => ({
            id: c.id,
            start: getTimelineAtVoiceoverOffset(project, c.start),
            end: getTimelineAtVoiceoverOffset(project, c.end),
          }))
        : undefined;

    drawWaveformOverlay(canvas, cachedWaveRef.current, {
      totalDuration,
      currentTime,
      sceneCuts: cuts,
      chunks: project.captions.chunks,
      chunkTimelineRanges,
      activeChunkId,
      voiceoverDuration: effectiveVoDuration,
    });
  }, [
    currentTime,
    totalDuration,
    activeChunkId,
    project,
    audioVersion,
  ]);

  return (
    <div className="space-y-3">
      <CollapsibleCard
        title="Voiceover Track (Web Audio)"
        badge={project.voiceover.duration > 0 ? "LOCKED" : "EMPTY"}
        icon={<AudioWaveform className="w-3.5 h-3.5" />}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".mp3,.wav,.ogg,.m4a,audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadVoiceover(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full py-3 px-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10 flex flex-col items-center gap-1 transition"
        >
          <Upload className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-medium text-amber-100">
            {project.voiceover.fileName ? "Replace Voiceover" : "Upload Voiceover"}
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            .mp3 · .wav · .ogg · .m4a (Decoded to AudioBuffer)
          </span>
        </button>

        {/* Cached PCM Waveform Preview (click to jump) */}
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(frac * totalDuration);
          }}
          className="relative h-16 w-full rounded-lg border border-white/10 bg-obsidian-950 cursor-pointer overflow-hidden"
          title="Click waveform to jump playhead"
        >
          <canvas ref={waveformCanvasRef} className="w-full h-full block" />
          <div className="absolute left-2 top-1 text-[9px] font-mono uppercase tracking-wider text-slate-500 pointer-events-none">
            {project.voiceover.duration > 0 ? "PCM Waveform · RMS Pauses" : "No Audio Loaded"}
          </div>
        </div>

        {project.voiceover.duration > 0 && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-200 truncate">
                  {project.voiceover.fileName || "Loaded Voiceover"}
                </div>
                <div className="text-[10px] font-mono text-emerald-300/80">
                  {formatTimecode(project.voiceover.duration)} ·{" "}
                  {project.voiceover.sampleRate ?? 48000} Hz · {detectedPauseCount} pauses found
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.clearVoiceover();
                  clearVoiceoverMeta();
                }}
                className="p-1 rounded hover:bg-rose-500/20 text-emerald-200 hover:text-rose-300"
                title="Remove voiceover"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onRunPauseSync(true)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-obsidian-950 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Sync Scenes &amp; Captions to Pauses</span>
            </button>
          </div>
        )}

        <div className="pt-1 space-y-2">
          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Global Audio Pace</span>
              <span className="font-mono text-cyan-400">{globalAudioSpeed.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={globalAudioSpeed}
              onChange={(e) => setGlobalAudioSpeed(parseFloat(e.target.value))}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-300">Global Master Speed</span>
              <span className="font-mono text-amber-400">{project.globalMasterSpeed.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={project.globalMasterSpeed}
              onChange={(e) => setGlobalMasterSpeed(parseFloat(e.target.value))}
              className="studio-slider"
            />
          </div>

          <button
            type="button"
            onClick={() => setInspectorTab("pace")}
            className="w-full py-1.5 px-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-[10px] font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Gauge className="w-3 h-3" />
            <span>Open Full Audio &amp; Video Pace Manager</span>
          </button>

          <p className="text-[10px] text-slate-500 leading-relaxed">
            Hardware-locked directly to `audioCtx.currentTime` — zero HTML5 `&lt;audio&gt;` drift.
          </p>
        </div>
      </CollapsibleCard>

      <CollapsibleCard
        title="Procedural Web Audio SFX"
        badge={`${Math.round(project.sfxVolume * 100)}%`}
        icon={<Volume2 className="w-3.5 h-3.5" />}
      >
        <div>
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-slate-300">Master SFX Volume (0–30%)</span>
            <span className="font-mono text-amber-400">
              {Math.round(project.sfxVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.3}
            step={0.01}
            value={project.sfxVolume}
            onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
            className="studio-slider"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          {SFX_OPTIONS.filter((o) => o.id !== "none").map((sfx) => (
            <button
              key={sfx.id}
              type="button"
              onClick={() => audioEngine.auditionSfx(sfx.id, Math.max(0.08, project.sfxVolume))}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-white/10 bg-obsidian-900 hover:border-amber-400/50 hover:bg-obsidian-800 text-left transition group"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-100 truncate">{sfx.label}</div>
                <div className="text-[9px] text-slate-500 truncate">{sfx.hint}</div>
              </div>
              <Play className="w-3 h-3 text-amber-400 shrink-0 opacity-70 group-hover:opacity-100" />
            </button>
          ))}
        </div>
      </CollapsibleCard>
    </div>
  );
}
