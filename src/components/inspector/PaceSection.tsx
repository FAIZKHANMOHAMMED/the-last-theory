"use client";

import React from "react";
import {
  Activity,
  AudioWaveform,
  Film,
  Gauge,
  Link2,
  Link2Off,
  RotateCcw,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  computePaceSummary,
  getEffectiveAudioDelay,
  getEffectiveAudioSpeed,
  getEffectiveVideoSpeed,
  getVideoClipTrimmedDuration,
  PACE_PRESET_SPEEDS,
  PACE_RHYTHM_PRESETS,
} from "@/lib/pacing";
import { cn, formatTimecode, getSceneRanges } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import { CollapsibleCard } from "./CollapsibleCard";

interface PaceSectionProps {
  onSeek: (time: number) => void;
}

export function PaceSection({ onSeek }: PaceSectionProps) {
  const project = useStudioStore((s) => s.project);
  const selectedSceneId = useStudioStore((s) => s.selectedSceneId);
  const selectScene = useStudioStore((s) => s.selectScene);
  const setGlobalMasterSpeed = useStudioStore((s) => s.setGlobalMasterSpeed);
  const setGlobalVideoSpeed = useStudioStore((s) => s.setGlobalVideoSpeed);
  const setGlobalAudioSpeed = useStudioStore((s) => s.setGlobalAudioSpeed);
  const setLinkGlobalSpeed = useStudioStore((s) => s.setLinkGlobalSpeed);
  const setSyncCaptionsToAudioPace = useStudioStore((s) => s.setSyncCaptionsToAudioPace);
  const applyPaceRhythmPreset = useStudioStore((s) => s.applyPaceRhythmPreset);
  const fitScenesToAudioPace = useStudioStore((s) => s.fitScenesToAudioPace);
  const fitAudioPaceToScenes = useStudioStore((s) => s.fitAudioPaceToScenes);
  const fitVideoClipToScene = useStudioStore((s) => s.fitVideoClipToScene);
  const matchSceneToVideoClip = useStudioStore((s) => s.matchSceneToVideoClip);
  const resetAllPace = useStudioStore((s) => s.resetAllPace);
  const updateScene = useStudioStore((s) => s.updateScene);

  const summary = computePaceSummary(project);
  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  const hasVoiceover = summary.voiceoverSourceDuration > 0;
  const maxBar = Math.max(
    1,
    summary.scenesTimelineDuration,
    summary.voiceoverEffectiveDuration
  );
  const scenesPct = (summary.scenesTimelineDuration / maxBar) * 100;
  const audioPct = (summary.voiceoverEffectiveDuration / maxBar) * 100;

  const driftBadge =
    summary.driftStatus === "no_audio"
      ? { label: "NO AUDIO", cls: "border-white/10 bg-obsidian-800 text-slate-400" }
      : summary.driftStatus === "synced"
      ? { label: "SYNCED", cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300" }
      : summary.driftStatus === "audio_longer"
      ? {
          label: `AUDIO +${summary.driftSec.toFixed(1)}s`,
          cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
        }
      : {
          label: `VIDEO +${Math.abs(summary.driftSec).toFixed(1)}s`,
          cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
        };

  return (
    <div className="space-y-3">
      {/* A/V Sync & Drift Meter */}
      <div className="rounded-xl border border-white/10 bg-gradient-to-br from-obsidian-850 via-obsidian-900 to-obsidian-950 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            <span>A/V Pace &amp; Sync Meter</span>
          </div>
          <span
            className={cn(
              "px-2 py-0.5 rounded-full border text-[9px] font-mono font-bold tracking-wider",
              driftBadge.cls
            )}
          >
            {driftBadge.label}
          </span>
        </div>

        {/* Dual Visual Duration Comparison Bars */}
        <div className="space-y-1.5">
          <div>
            <div className="flex justify-between text-[10px] font-mono mb-0.5">
              <span className="text-amber-300 flex items-center gap-1">
                <Film className="w-2.5 h-2.5" />
                Scenes Timeline
              </span>
              <span className="text-slate-200">
                {formatTimecode(summary.scenesTimelineDuration)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-obsidian-950 border border-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-150"
                style={{ width: `${Math.min(100, scenesPct)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-mono mb-0.5">
              <span className="text-cyan-300 flex items-center gap-1">
                <AudioWaveform className="w-2.5 h-2.5" />
                Voiceover (Paced)
              </span>
              <span className="text-slate-200">
                {hasVoiceover ? (
                  <>
                    {formatTimecode(summary.voiceoverEffectiveDuration)}
                    {Math.abs(summary.voiceoverEffectiveDuration - summary.voiceoverSourceDuration) >
                      0.05 && (
                      <span className="text-slate-500 ml-1">
                        (src {formatTimecode(summary.voiceoverSourceDuration)})
                      </span>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </span>
            </div>
            <div className="h-2 rounded-full bg-obsidian-950 border border-white/10 overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-150",
                  hasVoiceover
                    ? "bg-gradient-to-r from-cyan-500 to-emerald-400"
                    : "bg-slate-700/40"
                )}
                style={{ width: hasVoiceover ? `${Math.min(100, audioPct)}%` : "0%" }}
              />
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-center">
          <div className="rounded-lg border border-white/5 bg-obsidian-950/70 py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-slate-500">Avg Video</div>
            <div className="text-[11px] font-mono font-bold text-amber-400">
              {summary.avgVideoSpeed.toFixed(2)}×
            </div>
          </div>
          <div className="rounded-lg border border-white/5 bg-obsidian-950/70 py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-slate-500">Avg Audio</div>
            <div className="text-[11px] font-mono font-bold text-cyan-400">
              {summary.avgAudioSpeed.toFixed(2)}×
            </div>
          </div>
          <div className="rounded-lg border border-white/5 bg-obsidian-950/70 py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-slate-500">Delays</div>
            <div className="text-[11px] font-mono font-bold text-slate-200">
              {summary.totalDelaySec.toFixed(2)}s
            </div>
          </div>
        </div>

        {/* One-Click Auto-Sync / Fit Actions */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={fitScenesToAudioPace}
            disabled={!hasVoiceover}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-obsidian-950 font-semibold text-[10px] transition"
            title="Scale scene durations proportionally to match paced voiceover"
          >
            <Sparkles className="w-3 h-3" />
            <span>Fit Scenes to Audio</span>
          </button>
          <button
            type="button"
            onClick={fitAudioPaceToScenes}
            disabled={!hasVoiceover}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-cyan-200 font-semibold text-[10px] transition"
            title="Adjust global audio speed so voiceover ends cleanly with last scene"
          >
            <Wand2 className="w-3 h-3" />
            <span>Auto-Pace Audio</span>
          </button>
        </div>
      </div>

      {/* Global Pace Controls */}
      <CollapsibleCard
        title="Global Audio & Video Pace"
        badge={`${summary.globalMasterSpeed.toFixed(2)}×`}
        icon={<Gauge className="w-3.5 h-3.5" />}
      >
        {/* Quick Master Preset Chips */}
        <div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
            <span>Master Reel Speed Presets</span>
            <button
              type="button"
              onClick={resetAllPace}
              className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-300 transition"
              title="Reset all global and per-scene pace settings to 1.0×"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset All</span>
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {PACE_PRESET_SPEEDS.map((spd) => {
              const active = Math.abs(summary.globalMasterSpeed - spd) < 0.01;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setGlobalMasterSpeed(spd)}
                  className={cn(
                    "py-1.5 rounded-md border text-[10px] font-mono font-semibold transition",
                    active
                      ? "border-amber-400 bg-amber-500 text-obsidian-950 shadow-glow"
                      : "border-white/10 bg-obsidian-900 hover:border-white/25 text-slate-300"
                  )}
                >
                  {spd}×
                </button>
              );
            })}
          </div>
        </div>

        {/* Master Speed Slider */}
        <div>
          <div className="flex justify-between text-[11px] mb-0.5">
            <span className="text-slate-300">Master Speed (All Tracks)</span>
            <span className="font-mono text-amber-400">
              {summary.globalMasterSpeed.toFixed(2)}×
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={summary.globalMasterSpeed}
            onChange={(e) => setGlobalMasterSpeed(parseFloat(e.target.value))}
            className="studio-slider"
          />
        </div>

        {/* Independent Video vs Audio Multipliers */}
        <div className="rounded-lg border border-white/10 bg-obsidian-950/60 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Independent Multipliers
            </span>
            <button
              type="button"
              onClick={() => setLinkGlobalSpeed(!project.linkGlobalSpeed)}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-mono transition",
                project.linkGlobalSpeed
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-white/15 bg-obsidian-900 text-slate-400 hover:text-white"
              )}
              title={
                project.linkGlobalSpeed
                  ? "Video & Audio pace are linked"
                  : "Video & Audio pace move independently"
              }
            >
              {project.linkGlobalSpeed ? (
                <>
                  <Link2 className="w-2.5 h-2.5" />
                  <span>Linked</span>
                </>
              ) : (
                <>
                  <Link2Off className="w-2.5 h-2.5" />
                  <span>Independent</span>
                </>
              )}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-amber-200 flex items-center gap-1">
                <Film className="w-3 h-3 text-amber-400" />
                Video Pace
              </span>
              <span className="font-mono text-amber-400">
                {summary.globalVideoSpeed.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={3.0}
              step={0.05}
              value={summary.globalVideoSpeed}
              onChange={(e) => setGlobalVideoSpeed(parseFloat(e.target.value))}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-cyan-200 flex items-center gap-1">
                <AudioWaveform className="w-3 h-3 text-cyan-400" />
                Audio Pace
              </span>
              <span className="font-mono text-cyan-400">
                {summary.globalAudioSpeed.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={summary.globalAudioSpeed}
              onChange={(e) => setGlobalAudioSpeed(parseFloat(e.target.value))}
              className="studio-slider"
            />
          </div>
        </div>

        <label className="flex items-center justify-between pt-0.5 cursor-pointer">
          <div className="pr-2">
            <div className="text-[11px] text-slate-200">Lock Captions to Audio Pace</div>
            <div className="text-[9px] text-slate-500">
              Automatically tracks speed &amp; delay shifts with zero drift
            </div>
          </div>
          <input
            type="checkbox"
            checked={project.syncCaptionsToAudioPace !== false}
            onChange={(e) => setSyncCaptionsToAudioPace(e.target.checked)}
            className="accent-cyan-400 w-4 h-4 shrink-0"
          />
        </label>
      </CollapsibleCard>

      {/* Rhythm & Pacing Curves */}
      <CollapsibleCard
        title="Rhythm & Pacing Presets"
        icon={<Sparkles className="w-3.5 h-3.5" />}
        defaultOpen={true}
      >
        <div className="grid grid-cols-2 gap-1.5">
          {PACE_RHYTHM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPaceRhythmPreset(preset.id)}
              className="p-2 rounded-lg border border-white/10 bg-obsidian-900 hover:border-amber-400/50 hover:bg-obsidian-800 text-left transition group"
            >
              <div className="text-[11px] font-semibold text-slate-100 group-hover:text-amber-300 transition">
                {preset.label}
              </div>
              <div className="text-[9px] text-slate-500 leading-snug mt-0.5">
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </CollapsibleCard>

      {/* Per-Scene Pace Matrix */}
      <CollapsibleCard
        title="Per-Scene Pace Matrix"
        badge={`${project.scenes.length}`}
        icon={<Film className="w-3.5 h-3.5" />}
        defaultOpen={true}
      >
        <div className="space-y-2">
          {project.scenes.map((scene, idx) => {
            const isSel = scene.id === selectedSceneId;
            const range = ranges[idx];
            const effVid = getEffectiveVideoSpeed(scene, project);
            const effAud = getEffectiveAudioSpeed(scene, project);
            const effDelay = getEffectiveAudioDelay(scene, project);
            const clipLen = getVideoClipTrimmedDuration(scene);

            return (
              <div
                key={scene.id}
                onClick={() => {
                  selectScene(scene.id);
                  if (range) onSeek(range.start + 0.01);
                }}
                className={cn(
                  "p-2.5 rounded-lg border space-y-2 transition cursor-pointer",
                  isSel
                    ? "border-amber-400/60 bg-amber-500/[0.06]"
                    : "border-white/10 bg-obsidian-950/70 hover:border-white/25"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-amber-400 shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="text-[11px] font-semibold text-white truncate">
                      {scene.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-mono text-slate-400">
                      {range ? `${range.effectiveDuration.toFixed(1)}s` : `${scene.duration.toFixed(1)}s`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateScene(scene.id, { linkAvSpeed: !scene.linkAvSpeed });
                      }}
                      title={
                        scene.linkAvSpeed
                          ? "A/V speeds linked for this scene"
                          : "Link video & audio speed for this scene"
                      }
                      className={cn(
                        "p-1 rounded border transition",
                        scene.linkAvSpeed
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-white/10 bg-obsidian-900 text-slate-500 hover:text-slate-200"
                      )}
                    >
                      {scene.linkAvSpeed ? (
                        <Link2 className="w-2.5 h-2.5" />
                      ) : (
                        <Link2Off className="w-2.5 h-2.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline Video Speed / Audio Speed / Audio Delay */}
                <div
                  className="grid grid-cols-3 gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div>
                    <div className="flex justify-between text-[9px] mb-0.5">
                      <span className="text-slate-400">Vid</span>
                      <span className="font-mono text-amber-400" title={`Effective: ${effVid.toFixed(2)}×`}>
                        {scene.videoSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={3.0}
                      step={0.05}
                      value={scene.videoSpeed}
                      onChange={(e) =>
                        updateScene(scene.id, { videoSpeed: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] mb-0.5">
                      <span className="text-slate-400">Aud</span>
                      <span className="font-mono text-cyan-400" title={`Effective: ${effAud.toFixed(2)}×`}>
                        {scene.audioSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={scene.audioSpeed}
                      onChange={(e) =>
                        updateScene(scene.id, { audioSpeed: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] mb-0.5">
                      <span className="text-slate-400">Delay</span>
                      <span className="font-mono text-slate-300" title={`Effective: ${effDelay.toFixed(2)}s`}>
                        {scene.audioDelay.toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={scene.audioDelay}
                      onChange={(e) =>
                        updateScene(scene.id, { audioDelay: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </div>

                {/* Video Clip Fit Actions when scene contains a video */}
                {clipLen !== null && (
                  <div
                    className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[9px] font-mono text-cyan-300/80">
                      Clip {clipLen.toFixed(1)}s
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => fitVideoClipToScene(scene.id)}
                        className="px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-[9px] text-amber-200 transition"
                      >
                        Fit Speed
                      </button>
                      <button
                        type="button"
                        onClick={() => matchSceneToVideoClip(scene.id)}
                        className="px-1.5 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-[9px] text-cyan-200 transition"
                      >
                        Match Dur.
                      </button>
                    </div>
                  </div>
                )}

                {/* Effective output readout line when global multipliers are non-1× */}
                {(Math.abs(summary.globalMasterSpeed - 1) > 0.01 ||
                  Math.abs(summary.globalVideoSpeed - 1) > 0.01 ||
                  Math.abs(summary.globalAudioSpeed - 1) > 0.01) && (
                  <div className="flex items-center justify-between text-[9px] font-mono text-slate-500 pt-0.5 border-t border-white/5">
                    <span>Effective output:</span>
                    <span>
                      <span className="text-amber-400/90">V {effVid.toFixed(2)}×</span>
                      {" · "}
                      <span className="text-cyan-400/90">A {effAud.toFixed(2)}×</span>
                      {effDelay > 0.01 && (
                        <>
                          {" · "}
                          <span className="text-slate-300">+{effDelay.toFixed(2)}s</span>
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CollapsibleCard>
    </div>
  );
}
