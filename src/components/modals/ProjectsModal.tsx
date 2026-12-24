"use client";

import React, { useEffect, useState } from "react";
import {
  Copy,
  Download,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { exportProjectFile } from "@/lib/projectIO";
import { loadProjectFromDb } from "@/lib/idb";
import { cn, formatTimecode } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";

interface ProjectsModalProps {
  onImportClick: () => void;
  onHydrated: () => void;
}

export function ProjectsModal({ onImportClick, onHydrated }: ProjectsModalProps) {
  const open = useStudioStore((s) => s.projectsModalOpen);
  const setOpen = useStudioStore((s) => s.setProjectsModalOpen);
  const project = useStudioStore((s) => s.project);
  const projectsList = useStudioStore((s) => s.projectsList);
  const refreshProjectsList = useStudioStore((s) => s.refreshProjectsList);
  const createNewProject = useStudioStore((s) => s.createNewProject);
  const duplicateCurrentProject = useStudioStore((s) => s.duplicateCurrentProject);
  const renameProject = useStudioStore((s) => s.renameProject);
  const deleteProjectById = useStudioStore((s) => s.deleteProjectById);
  const hydrateProject = useStudioStore((s) => s.hydrateProject);
  const pushToast = useStudioStore((s) => s.pushToast);

  const [newName, setNewName] = useState("");
  const [editingName, setEditingName] = useState(project.name);

  useEffect(() => {
    if (open) {
      setEditingName(project.name);
      void refreshProjectsList();
    }
  }, [open, project.name, refreshProjectsList]);

  if (!open) return null;

  const handleOpenProject = async (id: string) => {
    const loaded = await loadProjectFromDb(id);
    if (!loaded) {
      pushToast({ kind: "error", title: "Could not load project" });
      return;
    }
    hydrateProject(loaded);
    onHydrated();
    setOpen(false);
    pushToast({ kind: "success", title: "Project opened", message: loaded.name });
  };

  const handleExportJson = async () => {
    const res = await exportProjectFile(project, true);
    pushToast({
      kind: "success",
      title: `Exported ${res.fileName}`,
      message: `${res.embeddedCount} small asset(s) embedded${res.skippedCount ? `, ${res.skippedCount} large asset(s) referenced` : ""}.`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-obsidian-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-base text-white">Projects Dashboard</h2>
            <p className="text-[11px] text-slate-400">
              Auto-saved locally in IndexedDB · Export portable `.thelasttheory.json` bundles
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Active Project Rename & Export/Import */}
          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
              Active Project
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onBlur={() => renameProject(editingName)}
                onKeyDown={(e) => e.key === "Enter" && renameProject(editingName)}
                className="flex-1 px-3 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => renameProject(editingName)}
                  className="px-2.5 py-1.5 rounded-lg bg-obsidian-800 hover:bg-obsidian-700 border border-white/10 text-xs text-slate-200"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => void duplicateCurrentProject()}
                  className="px-2.5 py-1.5 rounded-lg bg-obsidian-800 hover:bg-obsidian-700 border border-white/10 text-xs text-slate-200 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Duplicate
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-obsidian-950 font-semibold text-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                Export .thelasttheory.json
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onImportClick();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-obsidian-850 hover:bg-obsidian-700 text-slate-200 text-xs transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Import .thelasttheory.json
              </button>
            </div>
          </div>

          {/* Create New Project */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name (e.g., Product Launch Short)..."
              className="flex-1 px-3 py-2 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={async () => {
                await createNewProject(newName.trim() || undefined);
                setNewName("");
                onHydrated();
                setOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-obsidian-950 font-semibold text-xs shrink-0 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>

          {/* Saved Projects List */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Saved Projects ({projectsList.length})
            </div>
            {projectsList.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-white/10 rounded-xl">
                No saved projects yet — your active reel auto-saves automatically.
              </div>
            ) : (
              <div className="space-y-1.5">
                {projectsList.map((item) => {
                  const isActive = item.id === project.id;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition",
                        isActive
                          ? "border-amber-400/50 bg-amber-500/10"
                          : "border-white/10 bg-obsidian-850 hover:border-white/25"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate flex items-center gap-2">
                          <span>{item.name}</span>
                          {isActive && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500 text-obsidian-950">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {item.aspectRatio} · {item.sceneCount} scenes ·{" "}
                          {formatTimecode(item.duration, false)} · Updated{" "}
                          {new Date(item.updatedAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => void handleOpenProject(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-obsidian-700 hover:bg-amber-500 hover:text-obsidian-950 text-slate-200 text-[11px] font-medium transition"
                          >
                            <FolderOpen className="w-3 h-3" />
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteProjectById(item.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
