"use client";

import React, { useRef, useState } from "react";
import {
  ChevronDown,
  Copy,
  Film,
  FolderPlus,
  GripVertical,
  ImageIcon,
  Link2,
  Link2Off,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import {
  CAMERA_MOTION_OPTIONS,
  LUT_PRESETS,
  PROCEDURAL_PRESETS,
  SFX_OPTIONS,
  TRANSITION_OPTIONS,
} from "@/lib/constants";
import { cn, getSceneRanges } from "@/lib/utils";
import { audioEngine } from "@/engine/audioEngine";
import { useStudioStore } from "@/store/useStudioStore";
import type { LutPreset, ProceduralArtPreset, Scene, SfxCueType } from "@/types/studio";
import { CollapsibleCard } from "./CollapsibleCard";

interface ScenesSectionProps {
  onUploadSceneMedia: (sceneId: string, file: File) => void;
  onBulkUploadScenes?: (files: FileList) => void;
  onSeek: (time: number) => void;
}

function getPresetGradient(presetId: ProceduralArtPreset): string {
  const found = PROCEDURAL_PRESETS.find((p) => p.id === presetId);
  if (!found) return "linear-gradient(135deg, #090a18, #3b1d6a, #f59e0b)";
  return `linear-gradient(135deg, ${found.palette[0]}, ${found.palette[1]}, ${found.palette[2]})`;
}

export function ScenesSection({
  onUploadSceneMedia,
  onBulkUploadScenes,
  onSeek,
}: ScenesSectionProps) {
  const project = useStudioStore((s) => s.project);
  const selectedSceneId = useStudioStore((s) => s.selectedSceneId);
  const selectScene = useStudioStore((s) => s.selectScene);
  const addScene = useStudioStore((s) => s.addScene);
  const duplicateScene = useStudioStore((s) => s.duplicateScene);
  const deleteScene = useStudioStore((s) => s.deleteScene);
  const reorderScenes = useStudioStore((s) => s.reorderScenes);
  const updateScene = useStudioStore((s) => s.updateScene);
  const updateSceneGrade = useStudioStore((s) => s.updateSceneGrade);
  const applyLutToScene = useStudioStore((s) => s.applyLutToScene);
  const applyGradeToAllScenes = useStudioStore((s) => s.applyGradeToAllScenes);
  const updateSceneMedia = useStudioStore((s) => s.updateSceneMedia);
  const updateSceneVideo = useStudioStore((s) => s.updateSceneVideo);
  const setGlobalMasterSpeed = useStudioStore((s) => s.setGlobalMasterSpeed);
  const fitVideoClipToScene = useStudioStore((s) => s.fitVideoClipToScene);
  const matchSceneToVideoClip = useStudioStore((s) => s.matchSceneToVideoClip);

  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const perSceneInputRef = useRef<Record<string, HTMLInputElement | null>>({});
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropSceneId, setDropSceneId] = useState<string | null>(null);
  const [expandedSettingsId, setExpandedSettingsId] = useState<string | null>(null);

  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  const selectedScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null;

  const handleFileDrop = (scene: Scene, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropSceneId(null);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith("image/") || file.type.startsWith("video/") || /\.(png|jpe?g|webp|mp4|webm|mov)$/i.test(file.name))) {
      onUploadSceneMedia(scene.id, file);
      return;
    }
    if (dragIdx !== null) {
      const targetIdx = project.scenes.findIndex((s) => s.id === scene.id);
      if (targetIdx >= 0 && dragIdx !== targetIdx) {
        reorderScenes(dragIdx, targetIdx);
      }
      setDragIdx(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Action Bar: Add Scene + Bulk Upload */}
      <div className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-obsidian-850 to-obsidian-850 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-amber-400" />
              <span>Scenes ({project.scenes.length})</span>
            </div>
            <div className="text-[10px] text-slate-400">
              Upload or drag-and-drop images &amp; videos directly onto any scene card
            </div>
          </div>
        </div>

        <input
          ref={bulkInputRef}
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,image/*,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onBulkUploadScenes?.(e.target.files);
            }
            e.target.value = "";
          }}
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => bulkInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-obsidian-950 font-semibold text-[11px] shadow-glow transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Bulk Upload</span>
          </button>
          <button
            type="button"
            onClick={() => addScene(selectedScene?.id)}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/15 bg-obsidian-800 hover:bg-obsidian-700 text-slate-100 font-semibold text-[11px] transition"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Add Scene</span>
          </button>
        </div>
      </div>

      {/* Per-Scene Upload Cards (Replaces horizontal timeline) */}
      <div className="space-y-2.5">
        {project.scenes.map((scene, idx) => {
          const isSel = scene.id === selectedScene?.id;
          const isExpanded = expandedSettingsId === scene.id || isSel;
          const range = ranges[idx];
          const mediaUrl = scene.media.objectUrl || scene.media.embeddedDataUrl;
          const isDropping = dropSceneId === scene.id;

          return (
            <div
              key={scene.id}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                if (e.dataTransfer.types.includes("Files")) {
                  setDropSceneId(scene.id);
                }
              }}
              onDragLeave={() => setDropSceneId((cur) => (cur === scene.id ? null : cur))}
              onDrop={(e) => handleFileDrop(scene, e)}
              onDragEnd={() => {
                setDragIdx(null);
                setDropSceneId(null);
              }}
              onClick={() => {
                selectScene(scene.id);
                if (range) onSeek(range.start + 0.01);
              }}
              className={cn(
                "rounded-xl border transition overflow-hidden",
                isDropping
                  ? "border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/50"
                  : isSel
                  ? "border-amber-400/70 bg-obsidian-850 ring-1 ring-amber-400/20"
                  : "border-white/10 bg-obsidian-850/80 hover:border-white/25"
              )}
            >
              {/* Hidden per-scene file input */}
              <input
                ref={(el) => {
                  perSceneInputRef.current[scene.id] = el;
                }}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadSceneMedia(scene.id, file);
                  e.target.value = "";
                }}
              />

              {/* Card Header + Live Thumbnail + Direct Upload Controls */}
              <div className="p-2.5 flex gap-2.5">
                {/* Thumbnail / Drop Target */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectScene(scene.id);
                    perSceneInputRef.current[scene.id]?.click();
                  }}
                  title="Click to upload image or video"
                  className="relative w-20 h-24 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-black group cursor-pointer"
                >
                  {scene.media.type === "image" && mediaUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mediaUrl}
                      alt={scene.label}
                      className="w-full h-full object-cover"
                    />
                  ) : scene.media.type === "video" && mediaUrl ? (
                    <video
                      src={mediaUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{ background: getPresetGradient(scene.media.proceduralPreset) }}
                    />
                  )}

                  {/* Always-visible compact upload badge on hover/empty */}
                  <div
                    className={cn(
                      "absolute inset-0 flex flex-col items-center justify-center gap-1 transition",
                      scene.media.type === "procedural"
                        ? "bg-black/45 group-hover:bg-black/60"
                        : "bg-black/0 group-hover:bg-black/55 opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span className="text-[9px] font-mono text-white font-semibold uppercase">
                      {scene.media.type === "procedural" ? "Upload" : "Replace"}
                    </span>
                  </div>

                  {/* Type badge */}
                  <span
                    className={cn(
                      "absolute top-1 left-1 px-1 py-0.5 rounded text-[8px] font-mono font-bold uppercase",
                      scene.media.type === "video"
                        ? "bg-cyan-500 text-obsidian-950"
                        : scene.media.type === "image"
                        ? "bg-emerald-500 text-obsidian-950"
                        : "bg-obsidian-950/80 text-violet-300 border border-white/15"
                    )}
                  >
                    {scene.media.type === "procedural" ? "ART" : scene.media.type}
                  </span>
                </button>

                {/* Right side of Scene Card: Title, Direct Upload Button, Actions */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                  <div className="flex items-start justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0 cursor-grab" />
                      <span className="text-[11px] font-mono text-amber-400 shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={scene.label}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateScene(scene.id, { label: e.target.value })}
                        className="w-full min-w-0 bg-transparent text-xs font-semibold text-white focus:bg-obsidian-950 focus:px-1.5 rounded border border-transparent focus:border-amber-400/50 focus:outline-none truncate"
                      />
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateScene(scene.id);
                        }}
                        title="Duplicate Scene"
                        className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteScene(scene.id);
                        }}
                        title="Delete Scene"
                        className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Direct File Name / Info */}
                  <div className="text-[10px] font-mono text-slate-400 truncate flex items-center gap-1.5">
                    {scene.media.missingOnImport ? (
                      <span className="text-rose-400 font-semibold">MISSING MEDIA — Relink</span>
                    ) : scene.media.fileName && scene.media.type !== "procedural" ? (
                      <span className="text-emerald-300 truncate">{scene.media.fileName}</span>
                    ) : (
                      <span className="truncate">Procedural · {scene.duration.toFixed(1)}s · {scene.transitionOut.replace(/_/g, " ")}</span>
                    )}
                    {(Math.abs(scene.videoSpeed - 1) > 0.01 ||
                      Math.abs(scene.audioSpeed - 1) > 0.01 ||
                      scene.audioDelay > 0.01) && (
                      <span className="shrink-0 px-1 rounded bg-amber-500/15 border border-amber-500/30 text-[8px] text-amber-300">
                        V{scene.videoSpeed.toFixed(1)}·A{scene.audioSpeed.toFixed(1)}
                      </span>
                    )}
                  </div>

                  {/* Direct Upload Image/Video Buttons ALWAYS VISIBLE on every scene card */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectScene(scene.id);
                        perSceneInputRef.current[scene.id]?.click();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-200 font-semibold text-[10px] transition"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{scene.media.type === "procedural" ? "Upload Image / Video" : "Replace Media"}</span>
                    </button>

                    {scene.media.type !== "procedural" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSceneMedia(scene.id, {
                            type: "procedural",
                            objectUrl: undefined,
                            embeddedDataUrl: undefined,
                            fileName: undefined,
                            missingOnImport: false,
                          });
                        }}
                        title="Reset to Procedural Art"
                        className="p-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-700 text-slate-300"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectScene(scene.id);
                        setExpandedSettingsId((cur) => (cur === scene.id ? null : scene.id));
                      }}
                      title="Scene Settings"
                      className="p-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-700 text-slate-300"
                    >
                      <ChevronDown
                        className={cn(
                          "w-3 h-3 transition-transform",
                          isExpanded && "rotate-180 text-amber-400"
                        )}
                      />
                    </button>
                  </div>

                  {/* Quick duration slider right on card */}
                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[9px] font-mono text-slate-500 w-7">
                      {scene.duration.toFixed(1)}s
                    </span>
                    <input
                      type="range"
                      min={0.8}
                      max={18}
                      step={0.1}
                      value={scene.duration}
                      onChange={(e) =>
                        updateScene(scene.id, { duration: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </div>
              </div>

              {/* Inline Video Clip Trim & Audio Controls when video uploaded */}
              {isSel && scene.media.type === "video" && (
                <div
                  className="mx-2.5 mb-2.5 p-2.5 rounded-lg border border-cyan-500/25 bg-cyan-500/5 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-cyan-300">
                    <span>Video Clip Trim &amp; Audio</span>
                    <span className="font-mono text-slate-400">
                      {scene.media.video.sourceDuration
                        ? `${scene.media.video.sourceDuration.toFixed(1)}s source`
                        : "Clip loaded"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-slate-400 block mb-0.5">Trim Start (s)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={scene.media.video.trimStart}
                        onChange={(e) =>
                          updateSceneVideo(scene.id, {
                            trimStart: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2 py-1 rounded bg-obsidian-950 border border-white/10 text-[11px] font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-slate-400 block mb-0.5">Trim End (0=full)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={scene.media.video.trimEnd}
                        onChange={(e) =>
                          updateSceneVideo(scene.id, {
                            trimEnd: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2 py-1 rounded bg-obsidian-950 border border-white/10 text-[11px] font-mono text-white"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSceneVideo(scene.id, { muted: !scene.media.video.muted })
                      }
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition",
                        scene.media.video.muted
                          ? "border-white/10 bg-obsidian-900 text-slate-400"
                          : "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                      )}
                    >
                      {scene.media.video.muted ? (
                        <VolumeX className="w-3 h-3" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>{scene.media.video.muted ? "Muted" : "Unmuted"}</span>
                    </button>
                    <select
                      value={scene.media.video.loopOrFreeze}
                      onChange={(e) =>
                        updateSceneVideo(scene.id, {
                          loopOrFreeze: e.target.value as "loop" | "freeze",
                        })
                      }
                      className="flex-1 px-2 py-1 rounded bg-obsidian-950 border border-white/10 text-[10px] text-slate-200"
                    >
                      <option value="loop">Loop Short Clip</option>
                      <option value="freeze">Freeze Last Frame</option>
                    </select>
                  </div>
                  {!scene.media.video.muted && (
                    <div>
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-slate-400">Clip Volume</span>
                        <span className="font-mono text-cyan-300">
                          {Math.round(scene.media.video.volume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={scene.media.video.volume}
                        onChange={(e) =>
                          updateSceneVideo(scene.id, { volume: parseFloat(e.target.value) })
                        }
                        className="studio-slider"
                      />
                    </div>
                  )}
                  {scene.media.video.sourceDuration && scene.media.video.sourceDuration > 0 && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-cyan-500/15">
                      <button
                        type="button"
                        onClick={() => fitVideoClipToScene(scene.id)}
                        className="py-1 px-2 rounded border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-[10px] font-medium text-amber-200 transition"
                      >
                        Fit Speed to Scene
                      </button>
                      <button
                        type="button"
                        onClick={() => matchSceneToVideoClip(scene.id)}
                        className="py-1 px-2 rounded border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-[10px] font-medium text-cyan-200 transition"
                      >
                        Match Scene Dur.
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Scene Detailed Controls */}
      {selectedScene && (
        <>
          {selectedScene.media.type === "procedural" && (
            <CollapsibleCard
              title={`Fallback Art · ${selectedScene.label}`}
              icon={<Sparkles className="w-3.5 h-3.5" />}
              defaultOpen={false}
            >
              <div className="grid grid-cols-2 gap-1.5">
                {PROCEDURAL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      updateSceneMedia(selectedScene.id, {
                        proceduralPreset: preset.id as ProceduralArtPreset,
                      })
                    }
                    className={cn(
                      "px-2 py-1.5 rounded-lg border text-left transition flex items-center gap-2",
                      selectedScene.media.proceduralPreset === preset.id
                        ? "border-amber-400 bg-amber-500/10 text-white"
                        : "border-white/5 bg-obsidian-900 hover:border-white/20 text-slate-400"
                    )}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                      style={{
                        background: `linear-gradient(135deg, ${preset.palette[0]}, ${preset.palette[1]}, ${preset.palette[2]})`,
                      }}
                    />
                    <span className="text-[10px] font-medium truncate">{preset.label}</span>
                  </button>
                ))}
              </div>
            </CollapsibleCard>
          )}

          <CollapsibleCard
            title={`Pacing, Transition & SFX · ${selectedScene.label}`}
            icon={<Wand2 className="w-3.5 h-3.5" />}
            defaultOpen={true}
          >
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Global Master Speed</span>
                  <span className="font-mono text-amber-400">
                    {project.globalMasterSpeed.toFixed(2)}×
                  </span>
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

              <div className="pt-1 border-t border-white/5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                    Scene A/V Speed
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateScene(selectedScene.id, { linkAvSpeed: !selectedScene.linkAvSpeed })
                    }
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono transition",
                      selectedScene.linkAvSpeed
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-white/10 bg-obsidian-900 text-slate-400 hover:text-white"
                    )}
                  >
                    {selectedScene.linkAvSpeed ? (
                      <>
                        <Link2 className="w-2.5 h-2.5" />
                        <span>Linked</span>
                      </>
                    ) : (
                      <>
                        <Link2Off className="w-2.5 h-2.5" />
                        <span>Split</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-slate-300">Video Speed</span>
                      <span className="font-mono text-amber-400">
                        {selectedScene.videoSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={3.0}
                      step={0.05}
                      value={selectedScene.videoSpeed}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { videoSpeed: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-slate-300">Audio Speed</span>
                      <span className="font-mono text-cyan-400">
                        {selectedScene.audioSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={selectedScene.audioSpeed}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { audioSpeed: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-slate-300">Audio Delay</span>
                  <span className="font-mono text-cyan-400">
                    {selectedScene.audioDelay.toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={selectedScene.audioDelay}
                  onChange={(e) =>
                    updateScene(selectedScene.id, { audioDelay: parseFloat(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                    Camera Move
                  </label>
                  <select
                    value={selectedScene.cameraMotion}
                    onChange={(e) =>
                      updateScene(
                        selectedScene.id,
                        { cameraMotion: e.target.value as typeof selectedScene.cameraMotion },
                        true
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-slate-100"
                  >
                    {CAMERA_MOTION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                      Transition Out
                    </label>
                    <select
                      value={selectedScene.transitionOut}
                      onChange={(e) =>
                        updateScene(
                          selectedScene.id,
                          { transitionOut: e.target.value as typeof selectedScene.transitionOut },
                          true
                        )
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-[11px] text-slate-100"
                    >
                      {TRANSITION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 uppercase mb-1">
                      <span>Trans. Time</span>
                      <span className="font-mono text-amber-400">
                        {selectedScene.transitionDuration.toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1.2}
                      step={0.05}
                      value={selectedScene.transitionDuration}
                      onChange={(e) =>
                        updateScene(selectedScene.id, {
                          transitionDuration: parseFloat(e.target.value),
                        })
                      }
                      className="studio-slider mt-2"
                    />
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                      SFX Cue Anchor
                    </label>
                    <select
                      value={selectedScene.sfxCue}
                      onChange={(e) =>
                        updateScene(
                          selectedScene.id,
                          { sfxCue: e.target.value as SfxCueType },
                          true
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-slate-100"
                    >
                      {SFX_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => audioEngine.auditionSfx(selectedScene.sfxCue, project.sfxVolume)}
                    disabled={selectedScene.sfxCue === "none"}
                    className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-obsidian-900 hover:bg-obsidian-700 text-[11px] text-amber-300 disabled:opacity-40"
                  >
                    Test
                  </button>
                </div>
              </div>
            </div>
          </CollapsibleCard>

          <CollapsibleCard
            title="Color Grading & LUTs"
            icon={<Palette className="w-3.5 h-3.5" />}
            defaultOpen={false}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(LUT_PRESETS) as LutPreset[]).map((lutKey) => (
                <button
                  key={lutKey}
                  type="button"
                  onClick={() => applyLutToScene(selectedScene.id, lutKey)}
                  className={cn(
                    "px-2 py-1.5 rounded-lg border text-[10px] font-medium text-left transition truncate",
                    selectedScene.grade.lut === lutKey
                      ? "border-amber-400 bg-amber-500/15 text-amber-200"
                      : "border-white/10 bg-obsidian-900 hover:border-white/25 text-slate-300"
                  )}
                >
                  {LUT_PRESETS[lutKey].label}
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              {(
                [
                  { key: "brightness", label: "Brightness", min: 0.5, max: 1.5, step: 0.02, fmt: (v: number) => v.toFixed(2) },
                  { key: "contrast", label: "Contrast", min: 0.5, max: 1.8, step: 0.02, fmt: (v: number) => v.toFixed(2) },
                  { key: "saturation", label: "Saturation", min: 0, max: 2.0, step: 0.02, fmt: (v: number) => v.toFixed(2) },
                  { key: "temperature", label: "Temp (Cool ↔ Warm)", min: -100, max: 100, step: 2, fmt: (v: number) => `${v > 0 ? "+" : ""}${v}` },
                  { key: "vignette", label: "Vignette", min: 0, max: 1, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                  { key: "filmGrain", label: "Film Grain", min: 0, max: 1, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                ] as const
              ).map((slider) => (
                <div key={slider.key}>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-300">{slider.label}</span>
                    <span className="font-mono text-amber-400">
                      {slider.fmt(selectedScene.grade[slider.key])}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    value={selectedScene.grade[slider.key]}
                    onChange={(e) =>
                      updateSceneGrade(selectedScene.id, {
                        [slider.key]: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => applyGradeToAllScenes(selectedScene.id)}
              className="w-full py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-[11px] font-semibold transition"
            >
              Apply Look to All Scenes
            </button>
          </CollapsibleCard>
        </>
      )}
    </div>
  );
}
