"use client";

import React from "react";
import { AlertTriangle, FileAudio, Film, Sparkles, Upload, X } from "lucide-react";
import { useStudioStore } from "@/store/useStudioStore";

interface MissingMediaModalProps {
  onRelinkVoiceover: (file: File) => void;
  onRelinkSceneMedia: (sceneId: string, file: File) => void;
}

export function MissingMediaModal({
  onRelinkVoiceover,
  onRelinkSceneMedia,
}: MissingMediaModalProps) {
  const refs = useStudioStore((s) => s.missingMediaRefs);
  const setMissingMediaRefs = useStudioStore((s) => s.setMissingMediaRefs);
  const updateSceneMedia = useStudioStore((s) => s.updateSceneMedia);

  if (refs.length === 0) return null;

  const dismissRef = (idx: number) => {
    setMissingMediaRefs(refs.filter((_, i) => i !== idx));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-obsidian-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            <h2 className="font-display font-bold text-sm">Relink Large Local Assets</h2>
          </div>
          <button
            type="button"
            onClick={() => setMissingMediaRefs([])}
            className="p-1 rounded hover:bg-white/10 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
          <p className="text-xs text-slate-300">
            This imported <code className="text-amber-300">.thelasttheory.json</code> references local
            files that were too large to embed inline. Relink them below or fall back to built-in
            procedural art.
          </p>

          {refs.map((ref, idx) => (
            <div
              key={`${ref.kind}_${ref.sceneId ?? idx}`}
              className="p-3 rounded-xl border border-white/10 bg-obsidian-850 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {ref.kind === "voiceover" ? (
                  <FileAudio className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Film className="w-4 h-4 text-cyan-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{ref.label}</div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {ref.fileName || "Unknown filename"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-obsidian-950 font-semibold text-[11px]">
                  <Upload className="w-3 h-3" />
                  <span>Relink</span>
                  <input
                    type="file"
                    className="hidden"
                    accept={ref.kind === "voiceover" ? "audio/*" : "image/*,video/*"}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (ref.kind === "voiceover") {
                        onRelinkVoiceover(file);
                      } else if (ref.sceneId) {
                        onRelinkSceneMedia(ref.sceneId, file);
                      }
                      dismissRef(idx);
                    }}
                  />
                </label>

                {ref.kind === "scene" && ref.sceneId && (
                  <button
                    type="button"
                    onClick={() => {
                      updateSceneMedia(ref.sceneId!, {
                        type: "procedural",
                        missingOnImport: false,
                      });
                      dismissRef(idx);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-white/10 bg-obsidian-800 hover:bg-obsidian-700 text-slate-200 text-[11px]"
                    title="Use built-in procedural art"
                  >
                    <Sparkles className="w-3 h-3 text-violet-400" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={() => setMissingMediaRefs([])}
            className="px-3 py-1.5 rounded-lg bg-obsidian-800 hover:bg-obsidian-700 text-xs text-slate-200"
          >
            Continue Without Relinking
          </button>
        </div>
      </div>
    </div>
  );
}
