import { create } from "zustand";
import {
  ASPECT_RATIOS,
  createDefaultScene,
  createDemoProject,
  LUT_PRESETS,
} from "@/lib/constants";
import {
  generateCaptionChunks,
  rebuildChunkWords,
  snapScenesToAudioPauses,
} from "@/lib/captionEngine";
import {
  applyRhythmPresetToScenes,
  computeClipFitVideoSpeed,
  computeFitAudioSpeedForScenes,
  computeMatchSceneDurationToClip,
  fitScenesToVoiceover,
  retimeCaptionChunks,
} from "@/lib/pacing";
import {
  deleteProjectFromDb,
  listProjectsFromDb,
  saveProjectToDb,
  saveRecoveryBackup,
} from "@/lib/idb";
import { clamp, deepClone, getTotalTimelineDuration, uid } from "@/lib/utils";
import type {
  AspectRatio,
  AutoFixAction,
  CaptionChunk,
  ColorGrade,
  CopilotMessage,
  DiagnosticEvent,
  ExportSettings,
  GeminiConnectionState,
  GeminiResolutionResult,
  LutPreset,
  PaceRhythmPreset,
  ProjectSummary,
  ReelForgeProject,
  Scene,
  StudioStatusKind,
  ToastItem,
} from "@/types/studio";

export interface MissingMediaRef {
  kind: "voiceover" | "scene";
  sceneId?: string;
  label: string;
  fileName?: string;
}

const MAX_HISTORY = 40;

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" && Number.isFinite(val) ? val : fallback;
  return clamp(n, min, max);
}

function normalizeProject(project: ReelForgeProject): ReelForgeProject {
  const rawFinaleTitle = project.exportSettings?.finaleTitle?.trim() ?? "";
  const migratedFinaleTitle =
    !rawFinaleTitle || /^reelforge(\s+studio)?$/i.test(rawFinaleTitle)
      ? "THE LAST THEORY"
      : project.exportSettings.finaleTitle;

  return {
    ...project,
    globalMasterSpeed: safeNum(project.globalMasterSpeed, 1, 0.5, 2.0),
    globalVideoSpeed: safeNum(project.globalVideoSpeed, 1, 0.25, 3.0),
    globalAudioSpeed: safeNum(project.globalAudioSpeed, 1, 0.5, 2.0),
    linkGlobalSpeed: Boolean(project.linkGlobalSpeed),
    syncCaptionsToAudioPace: project.syncCaptionsToAudioPace !== false,
    sfxVolume: safeNum(project.sfxVolume, 0.17, 0, 0.3),
    exportSettings: {
      ...project.exportSettings,
      finaleTitle: migratedFinaleTitle,
    },
    scenes: (project.scenes ?? []).map((sc) => ({
      ...sc,
      duration: safeNum(sc.duration, 3.6, 0.3, 30),
      videoSpeed: safeNum(sc.videoSpeed, 1, 0.25, 3.0),
      audioSpeed: safeNum(sc.audioSpeed, 1, 0.5, 2.0),
      audioDelay: safeNum(sc.audioDelay, 0, 0, 2.5),
      transitionDuration: safeNum(sc.transitionDuration, 0.45, 0.15, 1.2),
      sfxOffset: safeNum(sc.sfxOffset, 0, 0, 30),
      watermarkCrop: safeNum(sc.watermarkCrop, 0, 0, 15),
    })),
  };
}

function withInitialCaptions(project: ReelForgeProject): ReelForgeProject {
  const normalized = normalizeProject(project);
  if (normalized.captions.chunks.length > 0 || !normalized.captions.script.trim()) return normalized;
  const total = getTotalTimelineDuration(normalized.scenes, normalized.globalMasterSpeed, false, 0);
  const chunks = generateCaptionChunks(normalized.captions.script, total, {
    wordsPerChunk: normalized.captions.wordsPerChunk,
    globalPace: normalized.captions.globalPace,
  });
  return {
    ...normalized,
    captions: { ...normalized.captions, chunks },
  };
}

interface StudioState {
  project: ReelForgeProject;
  projectsList: ProjectSummary[];
  past: ReelForgeProject[];
  future: ReelForgeProject[];

  // UI & transport state
  status: StudioStatusKind;
  statusLabel: string;
  exportProgress: number;
  isPlaying: boolean;
  currentTime: number;
  selectedSceneId: string | null;
  activeSceneId: string | null;
  activeChunkId: string | null;
  inspectorTab: "scenes" | "pace" | "audio" | "captions" | "export";
  timelineZoom: number; // 1 - 4

  // Tap-to-Sync state
  tapToSyncActive: boolean;
  tapWords: string[];
  tapIndex: number;
  tapWordStart: number | null;
  tapStampedChunks: CaptionChunk[];

  // Audio waveform refresh version
  audioVersion: number;
  detectedPauseCount: number;

  // Modals & Drawers
  projectsModalOpen: boolean;
  geminiAccountModalOpen: boolean;
  geminiDrawerOpen: boolean;
  missingMediaRefs: MissingMediaRef[];

  // Diagnostics & Gemini AI
  gemini: GeminiConnectionState;
  diagnostics: DiagnosticEvent[];
  activeDiagnostic: DiagnosticEvent | null;
  activeResolution: GeminiResolutionResult | null;
  isResolvingGemini: boolean;
  copilotMessages: CopilotMessage[];
  toasts: ToastItem[];

  // Actions — Project & History
  hydrateProject: (project: ReelForgeProject) => void;
  refreshProjectsList: () => Promise<void>;
  createNewProject: (name?: string) => Promise<void>;
  duplicateCurrentProject: () => Promise<void>;
  renameProject: (name: string) => void;
  deleteProjectById: (id: string) => Promise<void>;
  undo: () => void;
  redo: () => void;
  commitHistory: () => void;

  // Actions — Global / Aspect Ratio / Pace / Export
  setAspectRatio: (ratio: AspectRatio) => void;
  setGlobalMasterSpeed: (speed: number) => void;
  setGlobalVideoSpeed: (speed: number) => void;
  setGlobalAudioSpeed: (speed: number) => void;
  setLinkGlobalSpeed: (linked: boolean) => void;
  setSyncCaptionsToAudioPace: (enabled: boolean) => void;
  applyPaceRhythmPreset: (preset: PaceRhythmPreset) => void;
  fitScenesToAudioPace: () => void;
  fitAudioPaceToScenes: () => void;
  fitVideoClipToScene: (sceneId: string) => void;
  matchSceneToVideoClip: (sceneId: string) => void;
  retimeAllCaptions: (speedFactor: number) => void;
  resetAllPace: () => void;
  setSfxVolume: (vol: number) => void;
  updateExportSettings: (patch: Partial<ExportSettings>) => void;
  setStatus: (status: StudioStatusKind, label?: string, progress?: number) => void;
  setInspectorTab: (tab: StudioState["inspectorTab"]) => void;
  setTimelineZoom: (zoom: number) => void;

  // Actions — Transport
  setPlaying: (playing: boolean) => void;
  setCurrentTime: (time: number) => void;
  setActiveIds: (sceneId: string | null, chunkId: string | null) => void;
  selectScene: (id: string | null) => void;

  // Actions — Unlimited Dynamic Scenes
  addScene: (afterSceneId?: string) => void;
  duplicateScene: (sceneId: string) => void;
  deleteScene: (sceneId: string) => void;
  reorderScenes: (fromIndex: number, toIndex: number) => void;
  updateScene: (sceneId: string, patch: Partial<Scene>, recordHistory?: boolean) => void;
  updateSceneGrade: (sceneId: string, patch: Partial<ColorGrade>, recordHistory?: boolean) => void;
  applyLutToScene: (sceneId: string, lut: LutPreset) => void;
  applyGradeToAllScenes: (sourceSceneId: string) => void;
  updateSceneMedia: (sceneId: string, patch: Partial<Scene["media"]>) => void;
  updateSceneVideo: (sceneId: string, patch: Partial<Scene["media"]["video"]>) => void;

  // Actions — Audio & Captions
  setVoiceoverMeta: (meta: Partial<ReelForgeProject["voiceover"]>, bumpAudioVersion?: boolean) => void;
  clearVoiceoverMeta: () => void;
  setDetectedPauseCount: (count: number) => void;
  updateCaptionSettings: (patch: Partial<ReelForgeProject["captions"]>, recordHistory?: boolean) => void;
  regenerateCaptions: (
    options?: {
      pauses?: Array<{ start: number; end: number; midpoint: number; duration: number }>;
      speechSegments?: Array<{ start: number; end: number; duration: number }>;
      speechStart?: number;
      speechEnd?: number;
      preAlignedWords?: Array<{ text: string; start: number; end: number }>;
      snapScenes?: boolean;
      targetDuration?: number;
    }
  ) => void;
  updateChunk: (chunkId: string, patch: Partial<CaptionChunk>) => void;
  nudgeChunk: (chunkId: string, field: "start" | "end", delta: number) => void;
  deleteChunk: (chunkId: string) => void;
  addChunkAfter: (chunkId?: string) => void;

  // Actions — Tap-to-Sync
  startTapToSync: (atTime: number) => void;
  stampTapWord: (atTime: number) => void;
  stopTapToSync: (commit: boolean) => void;

  // Actions — Modals, Diagnostics & Gemini
  setProjectsModalOpen: (open: boolean) => void;
  setGeminiAccountModalOpen: (open: boolean) => void;
  setGeminiDrawerOpen: (open: boolean) => void;
  setMissingMediaRefs: (refs: MissingMediaRef[]) => void;
  setGeminiConnection: (state: Partial<GeminiConnectionState>) => void;
  recordDiagnostic: (event: DiagnosticEvent, showToast?: boolean) => void;
  openTroubleshooterFor: (event: DiagnosticEvent) => void;
  setActiveResolution: (res: GeminiResolutionResult | null) => void;
  setResolvingGemini: (loading: boolean) => void;
  addCopilotMessage: (msg: Omit<CopilotMessage, "id" | "timestamp">) => void;
  clearCopilotMessages: () => void;
  applyAutoFix: (fix: AutoFixAction, onSideEffect?: (actionType: AutoFixAction["actionType"]) => void) => Promise<void>;

  // Actions — Toasts
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const initialProject = withInitialCaptions(createDemoProject("THE LAST THEORY — Launch Reel", true));

export const useStudioStore = create<StudioState>((set, get) => ({
  project: initialProject,
  projectsList: [],
  past: [],
  future: [],

  status: "ready",
  statusLabel: "Ready",
  exportProgress: 0,
  isPlaying: false,
  currentTime: 0,
  selectedSceneId: initialProject.scenes[0]?.id ?? null,
  activeSceneId: initialProject.scenes[0]?.id ?? null,
  activeChunkId: initialProject.captions.chunks[0]?.id ?? null,
  inspectorTab: "scenes",
  timelineZoom: 1,

  tapToSyncActive: false,
  tapWords: [],
  tapIndex: 0,
  tapWordStart: null,
  tapStampedChunks: [],

  audioVersion: 0,
  detectedPauseCount: 0,

  projectsModalOpen: false,
  geminiAccountModalOpen: false,
  geminiDrawerOpen: false,
  missingMediaRefs: [],

  gemini: {
    connected: false,
    mode: "none",
    model: "gemini-2.5-flash",
  },
  diagnostics: [],
  activeDiagnostic: null,
  activeResolution: null,
  isResolvingGemini: false,
  copilotMessages: [],
  toasts: [],

  commitHistory: () => {
    const { project, past } = get();
    const nextPast = [...past, deepClone(project)].slice(-MAX_HISTORY);
    set({ past: nextPast, future: [] });
  },

  undo: () => {
    const { past, future, project } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      project: prev,
      past: past.slice(0, -1),
      future: [deepClone(project), ...future].slice(0, MAX_HISTORY),
      selectedSceneId: prev.scenes[0]?.id ?? null,
    });
    get().pushToast({ kind: "info", title: "Undid last change", durationMs: 1800 });
  },

  redo: () => {
    const { past, future, project } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      project: next,
      past: [...past, deepClone(project)].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedSceneId: next.scenes[0]?.id ?? null,
    });
    get().pushToast({ kind: "info", title: "Redid change", durationMs: 1800 });
  },

  hydrateProject: (project) => {
    const hydrated = withInitialCaptions(project);
    set({
      project: hydrated,
      past: [],
      future: [],
      currentTime: 0,
      isPlaying: false,
      selectedSceneId: hydrated.scenes[0]?.id ?? null,
      activeSceneId: hydrated.scenes[0]?.id ?? null,
      status: hydrated.voiceover.duration > 0 ? "audio_loaded" : "ready",
      statusLabel: hydrated.voiceover.duration > 0 ? "Audio Loaded" : "Ready",
    });
  },

  refreshProjectsList: async () => {
    const list = await listProjectsFromDb();
    set({ projectsList: list });
  },

  createNewProject: async (name) => {
    const fresh = withInitialCaptions(createDemoProject(name || `Untitled Reel ${new Date().toLocaleDateString()}`));
    await saveProjectToDb(fresh);
    get().hydrateProject(fresh);
    await get().refreshProjectsList();
    get().pushToast({ kind: "success", title: "Created new project", message: fresh.name });
  },

  duplicateCurrentProject: async () => {
    const { project } = get();
    const copy: ReelForgeProject = {
      ...deepClone(project),
      id: uid("proj"),
      name: `${project.name} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveProjectToDb(copy);
    get().hydrateProject(copy);
    await get().refreshProjectsList();
    get().pushToast({ kind: "success", title: "Project duplicated", message: copy.name });
  },

  renameProject: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((s) => ({
      project: { ...s.project, name: trimmed, updatedAt: Date.now() },
    }));
  },

  deleteProjectById: async (id) => {
    await deleteProjectFromDb(id);
    const { project } = get();
    await get().refreshProjectsList();
    if (project.id === id) {
      const remaining = get().projectsList;
      if (remaining.length > 0) {
        const { loadProjectFromDb } = await import("@/lib/idb");
        const next = await loadProjectFromDb(remaining[0].id);
        if (next) {
          get().hydrateProject(next);
          return;
        }
      }
      await get().createNewProject("New THE LAST THEORY Project");
    }
  },

  setAspectRatio: (ratio) => {
    get().commitHistory();
    const spec = ASPECT_RATIOS[ratio];
    set((s) => ({
      project: {
        ...s.project,
        aspectRatio: ratio,
        captions: {
          ...s.project.captions,
          yPosition: spec.defaultY,
        },
        updatedAt: Date.now(),
      },
    }));
  },

  setGlobalMasterSpeed: (speed) => {
    const safe = clamp(speed, 0.5, 2.0);
    set((s) => ({
      project: { ...s.project, globalMasterSpeed: safe, updatedAt: Date.now() },
    }));
  },

  setGlobalVideoSpeed: (speed) => {
    const safe = clamp(speed, 0.25, 3.0);
    set((s) => ({
      project: {
        ...s.project,
        globalVideoSpeed: safe,
        ...(s.project.linkGlobalSpeed ? { globalAudioSpeed: clamp(safe, 0.5, 2.0) } : {}),
        updatedAt: Date.now(),
      },
    }));
  },

  setGlobalAudioSpeed: (speed) => {
    const safe = clamp(speed, 0.5, 2.0);
    set((s) => ({
      project: {
        ...s.project,
        globalAudioSpeed: safe,
        ...(s.project.linkGlobalSpeed ? { globalVideoSpeed: safe } : {}),
        updatedAt: Date.now(),
      },
    }));
  },

  setLinkGlobalSpeed: (linked) => {
    set((s) => ({
      project: {
        ...s.project,
        linkGlobalSpeed: linked,
        ...(linked
          ? { globalVideoSpeed: clamp(s.project.globalAudioSpeed ?? 1, 0.5, 2.0) }
          : {}),
        updatedAt: Date.now(),
      },
    }));
  },

  setSyncCaptionsToAudioPace: (enabled) => {
    set((s) => ({
      project: {
        ...s.project,
        syncCaptionsToAudioPace: enabled,
        updatedAt: Date.now(),
      },
    }));
  },

  applyPaceRhythmPreset: (preset) => {
    get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        scenes: applyRhythmPresetToScenes(s.project.scenes, preset),
        ...(preset === "reset"
          ? { globalMasterSpeed: 1, globalVideoSpeed: 1, globalAudioSpeed: 1 }
          : {}),
        updatedAt: Date.now(),
      },
    }));
    get().pushToast({
      kind: "success",
      title: preset === "reset" ? "All pacing reset to 1.0×" : "Pace rhythm preset applied",
      durationMs: 2200,
    });
  },

  fitScenesToAudioPace: () => {
    const { project } = get();
    if (!project.voiceover.duration || project.voiceover.duration <= 0) {
      get().pushToast({
        kind: "warning",
        title: "Upload a voiceover first",
        message: "Auto-fitting scene durations requires an audio track.",
      });
      return;
    }
    get().commitHistory();
    const nextScenes = fitScenesToVoiceover(project);
    set((s) => ({
      project: { ...s.project, scenes: nextScenes, updatedAt: Date.now() },
    }));
    get().pushToast({
      kind: "success",
      title: "Scenes fitted to voiceover pace",
      message: "Scene durations scaled proportionally to eliminate drift.",
    });
  },

  fitAudioPaceToScenes: () => {
    const { project } = get();
    const needed = computeFitAudioSpeedForScenes(project);
    if (needed === null) {
      get().pushToast({
        kind: "warning",
        title: "Upload a voiceover first",
        message: "Auto-pacing audio requires a voiceover track.",
      });
      return;
    }
    get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        globalAudioSpeed: needed,
        ...(s.project.linkGlobalSpeed ? { linkGlobalSpeed: false } : {}),
        updatedAt: Date.now(),
      },
    }));
    get().pushToast({
      kind: "success",
      title: `Global audio pace set to ${needed.toFixed(2)}×`,
      message: "Voiceover now aligns cleanly with your scene timeline.",
    });
  },

  fitVideoClipToScene: (sceneId) => {
    const { project } = get();
    const scene = project.scenes.find((sc) => sc.id === sceneId);
    if (!scene) return;
    const speed = computeClipFitVideoSpeed(scene, project);
    if (speed === null) {
      get().pushToast({
        kind: "warning",
        title: "No video clip duration available",
        message: "Upload a video clip to this scene first.",
      });
      return;
    }
    get().commitHistory();
    get().updateScene(sceneId, { videoSpeed: speed });
    get().pushToast({
      kind: "success",
      title: `Video speed fitted to ${speed.toFixed(2)}×`,
      message: `Clip now plays once cleanly inside ${scene.label}.`,
    });
  },

  matchSceneToVideoClip: (sceneId) => {
    const { project } = get();
    const scene = project.scenes.find((sc) => sc.id === sceneId);
    if (!scene) return;
    const dur = computeMatchSceneDurationToClip(scene, project);
    if (dur === null) {
      get().pushToast({
        kind: "warning",
        title: "No video clip duration available",
        message: "Upload a video clip to this scene first.",
      });
      return;
    }
    get().commitHistory();
    get().updateScene(sceneId, { duration: dur });
    get().pushToast({
      kind: "success",
      title: `Scene duration set to ${dur.toFixed(2)}s`,
      message: `${scene.label} now matches the trimmed video length.`,
    });
  },

  retimeAllCaptions: (speedFactor) => {
    const { project } = get();
    if (project.captions.chunks.length === 0) return;
    get().commitHistory();
    const retimed = retimeCaptionChunks(project.captions.chunks, speedFactor);
    set((s) => ({
      project: {
        ...s.project,
        captions: { ...s.project.captions, chunks: retimed },
        updatedAt: Date.now(),
      },
    }));
    get().pushToast({
      kind: "success",
      title: `Retimed captions by ${speedFactor.toFixed(2)}×`,
      durationMs: 2200,
    });
  },

  resetAllPace: () => {
    get().applyPaceRhythmPreset("reset");
  },

  setSfxVolume: (vol) => {
    set((s) => ({
      project: { ...s.project, sfxVolume: vol, updatedAt: Date.now() },
    }));
  },

  updateExportSettings: (patch) => {
    set((s) => ({
      project: {
        ...s.project,
        exportSettings: { ...s.project.exportSettings, ...patch },
        updatedAt: Date.now(),
      },
    }));
  },

  setStatus: (status, label, progress) => {
    const defaultLabels: Record<StudioStatusKind, string> = {
      ready: "Ready",
      audio_loaded: "Audio Loaded",
      rendering: `Rendering ${progress ?? 0}%`,
      downloaded: "Downloaded",
      error: "Error",
    };
    set({
      status,
      statusLabel: label ?? defaultLabels[status],
      exportProgress: progress ?? (status === "downloaded" ? 100 : 0),
    });
  },

  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setTimelineZoom: (zoom) => set({ timelineZoom: Math.max(1, Math.min(4, zoom)) }),
  setPlaying: (playing) => set({ isPlaying: playing }),
  setCurrentTime: (time) => set({ currentTime: Math.max(0, time) }),
  setActiveIds: (sceneId, chunkId) => {
    const cur = get();
    if (cur.activeSceneId !== sceneId || cur.activeChunkId !== chunkId) {
      set({ activeSceneId: sceneId, activeChunkId: chunkId });
    }
  },
  selectScene: (id) => set({ selectedSceneId: id }),

  addScene: (afterSceneId) => {
    get().commitHistory();
    set((s) => {
      const scenes = [...s.project.scenes];
      const newScene = createDefaultScene({ index: scenes.length });
      if (afterSceneId) {
        const idx = scenes.findIndex((sc) => sc.id === afterSceneId);
        if (idx >= 0) {
          scenes.splice(idx + 1, 0, newScene);
        } else {
          scenes.push(newScene);
        }
      } else {
        scenes.push(newScene);
      }
      return {
        project: { ...s.project, scenes, updatedAt: Date.now() },
        selectedSceneId: newScene.id,
      };
    });
    get().pushToast({ kind: "success", title: "Scene added", durationMs: 1800 });
  },

  duplicateScene: (sceneId) => {
    get().commitHistory();
    set((s) => {
      const idx = s.project.scenes.findIndex((sc) => sc.id === sceneId);
      if (idx === -1) return s;
      const orig = s.project.scenes[idx];
      const copy: Scene = {
        ...deepClone(orig),
        id: uid("scn"),
        label: `${orig.label} Copy`,
        media: {
          ...deepClone(orig.media),
          objectUrl: orig.media.objectUrl,
        },
      };
      const scenes = [...s.project.scenes];
      scenes.splice(idx + 1, 0, copy);
      return {
        project: { ...s.project, scenes, updatedAt: Date.now() },
        selectedSceneId: copy.id,
      };
    });
    get().pushToast({ kind: "info", title: "Scene duplicated", durationMs: 1800 });
  },

  deleteScene: (sceneId) => {
    const { project } = get();
    if (project.scenes.length <= 1) {
      get().pushToast({
        kind: "warning",
        title: "Cannot delete last scene",
        message: "At least one scene is required on the timeline.",
      });
      return;
    }
    get().commitHistory();
    set((s) => {
      const scenes = s.project.scenes.filter((sc) => sc.id !== sceneId);
      const selectedSceneId =
        s.selectedSceneId === sceneId ? (scenes[0]?.id ?? null) : s.selectedSceneId;
      return {
        project: { ...s.project, scenes, updatedAt: Date.now() },
        selectedSceneId,
      };
    });
    get().pushToast({ kind: "info", title: "Scene removed (Ctrl+Z to undo)", durationMs: 2200 });
  },

  reorderScenes: (fromIndex, toIndex) => {
    if (fromIndex === toIndex) return;
    get().commitHistory();
    set((s) => {
      const scenes = [...s.project.scenes];
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= scenes.length ||
        toIndex >= scenes.length
      ) {
        return s;
      }
      const [moved] = scenes.splice(fromIndex, 1);
      scenes.splice(toIndex, 0, moved);
      return {
        project: { ...s.project, scenes, updatedAt: Date.now() },
      };
    });
  },

  updateScene: (sceneId, patch, recordHistory = false) => {
    if (recordHistory) get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        scenes: s.project.scenes.map((sc) => {
          if (sc.id !== sceneId) return sc;
          const nextPatch = { ...patch };
          if (sc.linkAvSpeed) {
            if (patch.videoSpeed !== undefined && patch.audioSpeed === undefined) {
              nextPatch.audioSpeed = clamp(patch.videoSpeed, 0.5, 2.0);
            } else if (patch.audioSpeed !== undefined && patch.videoSpeed === undefined) {
              nextPatch.videoSpeed = clamp(patch.audioSpeed, 0.25, 3.0);
            }
          }
          return { ...sc, ...nextPatch };
        }),
        updatedAt: Date.now(),
      },
    }));
  },

  updateSceneGrade: (sceneId, patch, recordHistory = false) => {
    if (recordHistory) get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        scenes: s.project.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, grade: { ...sc.grade, ...patch } } : sc
        ),
        updatedAt: Date.now(),
      },
    }));
  },

  applyLutToScene: (sceneId, lut) => {
    get().commitHistory();
    const preset = LUT_PRESETS[lut];
    set((s) => ({
      project: {
        ...s.project,
        scenes: s.project.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, grade: { lut, ...preset.grade } } : sc
        ),
        updatedAt: Date.now(),
      },
    }));
  },

  applyGradeToAllScenes: (sourceSceneId) => {
    get().commitHistory();
    set((s) => {
      const src = s.project.scenes.find((sc) => sc.id === sourceSceneId);
      if (!src) return s;
      return {
        project: {
          ...s.project,
          scenes: s.project.scenes.map((sc) => ({
            ...sc,
            grade: deepClone(src.grade),
          })),
          updatedAt: Date.now(),
        },
      };
    });
    get().pushToast({ kind: "success", title: "Color grade applied to all scenes" });
  },

  updateSceneMedia: (sceneId, patch) => {
    get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        scenes: s.project.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, media: { ...sc.media, ...patch } } : sc
        ),
        updatedAt: Date.now(),
      },
    }));
  },

  updateSceneVideo: (sceneId, patch) => {
    set((s) => ({
      project: {
        ...s.project,
        scenes: s.project.scenes.map((sc) =>
          sc.id === sceneId
            ? { ...sc, media: { ...sc.media, video: { ...sc.media.video, ...patch } } }
            : sc
        ),
        updatedAt: Date.now(),
      },
    }));
  },

  setVoiceoverMeta: (meta, bumpAudioVersion = true) => {
    set((s) => ({
      project: {
        ...s.project,
        voiceover: { ...s.project.voiceover, ...meta },
        updatedAt: Date.now(),
      },
      audioVersion: bumpAudioVersion ? s.audioVersion + 1 : s.audioVersion,
      status: (meta.duration ?? s.project.voiceover.duration) > 0 ? "audio_loaded" : s.status,
      statusLabel:
        (meta.duration ?? s.project.voiceover.duration) > 0 ? "Audio Loaded" : s.statusLabel,
    }));
  },

  clearVoiceoverMeta: () => {
    set((s) => ({
      project: {
        ...s.project,
        voiceover: { duration: 0 },
        updatedAt: Date.now(),
      },
      audioVersion: s.audioVersion + 1,
      detectedPauseCount: 0,
      status: "ready",
      statusLabel: "Ready",
    }));
  },

  setDetectedPauseCount: (count) => set({ detectedPauseCount: count }),

  updateCaptionSettings: (patch, recordHistory = false) => {
    if (recordHistory) get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        captions: { ...s.project.captions, ...patch },
        updatedAt: Date.now(),
      },
    }));
  },

  regenerateCaptions: (options) => {
    get().commitHistory();
    set((s) => {
      const targetDur =
        options?.targetDuration ??
        (s.project.voiceover.duration > 0
          ? s.project.voiceover.duration
          : getTotalTimelineDuration(s.project.scenes, s.project.globalMasterSpeed, false, 0));

      const nextScenes =
        options?.snapScenes && options.pauses && s.project.voiceover.duration > 0
          ? snapScenesToAudioPauses(s.project.scenes, s.project.voiceover.duration, options.pauses, {
              globalMasterSpeed: s.project.globalMasterSpeed,
              globalAudioSpeed: s.project.globalAudioSpeed,
            })
          : s.project.scenes;

      const chunks = generateCaptionChunks(s.project.captions.script, targetDur, {
        wordsPerChunk: s.project.captions.wordsPerChunk,
        globalPace: s.project.captions.globalPace,
        pauses: options?.pauses,
        speechSegments: options?.speechSegments,
        speechStart: options?.speechStart,
        speechEnd: options?.speechEnd,
        preAlignedWords: options?.preAlignedWords,
      });

      return {
        project: {
          ...s.project,
          scenes: nextScenes,
          captions: { ...s.project.captions, chunks },
          updatedAt: Date.now(),
        },
      };
    });
  },

  updateChunk: (chunkId, patch) => {
    set((s) => ({
      project: {
        ...s.project,
        captions: {
          ...s.project.captions,
          chunks: s.project.captions.chunks.map((c) => {
            if (c.id !== chunkId) return c;
            const merged = { ...c, ...patch };
            if (patch.text !== undefined || patch.start !== undefined || patch.end !== undefined) {
              return rebuildChunkWords(merged);
            }
            return merged;
          }),
        },
        updatedAt: Date.now(),
      },
    }));
  },

  nudgeChunk: (chunkId, field, delta) => {
    set((s) => ({
      project: {
        ...s.project,
        captions: {
          ...s.project.captions,
          chunks: s.project.captions.chunks.map((c) => {
            if (c.id !== chunkId) return c;
            const nextVal = Math.max(0, Number(((c[field] || 0) + delta).toFixed(2)));
            const start = field === "start" ? Math.min(nextVal, c.end - 0.1) : c.start;
            const end = field === "end" ? Math.max(nextVal, c.start + 0.1) : c.end;
            return rebuildChunkWords({ ...c, start: Math.max(0, start), end });
          }),
        },
        updatedAt: Date.now(),
      },
    }));
  },

  deleteChunk: (chunkId) => {
    get().commitHistory();
    set((s) => ({
      project: {
        ...s.project,
        captions: {
          ...s.project.captions,
          chunks: s.project.captions.chunks.filter((c) => c.id !== chunkId),
        },
        updatedAt: Date.now(),
      },
    }));
  },

  addChunkAfter: (chunkId) => {
    get().commitHistory();
    set((s) => {
      const chunks = [...s.project.captions.chunks];
      const idx = chunkId ? chunks.findIndex((c) => c.id === chunkId) : chunks.length - 1;
      const prevEnd = idx >= 0 ? chunks[idx].end : 0;
      const newChunk = rebuildChunkWords({
        id: uid("cap"),
        text: "New caption line",
        start: Number(prevEnd.toFixed(2)),
        end: Number((prevEnd + 1.5).toFixed(2)),
        words: [],
      });
      chunks.splice(idx + 1, 0, newChunk);
      return {
        project: {
          ...s.project,
          captions: { ...s.project.captions, chunks },
          updatedAt: Date.now(),
        },
      };
    });
  },

  startTapToSync: (atTime) => {
    const words = get()
      .project.captions.script.replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
    if (words.length === 0) {
      get().pushToast({
        kind: "warning",
        title: "Add script text first",
        message: "Tap-to-Sync stamps timestamps onto words from your script.",
      });
      return;
    }
    set({
      tapToSyncActive: true,
      tapWords: words,
      tapIndex: 0,
      tapWordStart: atTime,
      tapStampedChunks: [],
    });
  },

  stampTapWord: (atTime) => {
    const s = get();
    if (!s.tapToSyncActive || s.tapIndex >= s.tapWords.length) return;
    const perChunk = Math.max(1, s.project.captions.wordsPerChunk);
    const chunkWords = s.tapWords.slice(s.tapIndex, s.tapIndex + perChunk);
    const start = s.tapWordStart ?? Math.max(0, atTime - 0.6);
    const end = Math.max(start + 0.18, atTime);
    const chunk = rebuildChunkWords({
      id: uid("cap"),
      text: chunkWords.join(" "),
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      words: [],
    });
    const nextIdx = s.tapIndex + perChunk;
    const nextStamped = [...s.tapStampedChunks, chunk];

    if (nextIdx >= s.tapWords.length) {
      get().commitHistory();
      set({
        tapToSyncActive: false,
        tapIndex: 0,
        tapWordStart: null,
        tapStampedChunks: [],
        project: {
          ...s.project,
          captions: { ...s.project.captions, chunks: nextStamped },
          updatedAt: Date.now(),
        },
      });
      get().pushToast({ kind: "success", title: "Tap-to-Sync complete!", message: `${nextStamped.length} chunks stamped.` });
    } else {
      set({
        tapIndex: nextIdx,
        tapWordStart: end,
        tapStampedChunks: nextStamped,
      });
    }
  },

  stopTapToSync: (commit) => {
    const s = get();
    if (commit && s.tapStampedChunks.length > 0) {
      get().commitHistory();
      set({
        project: {
          ...s.project,
          captions: { ...s.project.captions, chunks: s.tapStampedChunks },
          updatedAt: Date.now(),
        },
      });
      get().pushToast({
        kind: "success",
        title: "Saved Tap-to-Sync chunks",
        message: `${s.tapStampedChunks.length} chunks committed.`,
      });
    }
    set({
      tapToSyncActive: false,
      tapIndex: 0,
      tapWordStart: null,
      tapStampedChunks: [],
    });
  },

  setProjectsModalOpen: (open) => set({ projectsModalOpen: open }),
  setGeminiAccountModalOpen: (open) => set({ geminiAccountModalOpen: open }),
  setGeminiDrawerOpen: (open) => set({ geminiDrawerOpen: open }),
  setMissingMediaRefs: (refs) => set({ missingMediaRefs: refs }),
  setGeminiConnection: (state) => set((s) => ({ gemini: { ...s.gemini, ...state } })),

  recordDiagnostic: (event, showToast = true) => {
    set((s) => ({
      diagnostics: [event, ...s.diagnostics].slice(0, 30),
      activeDiagnostic: event.severity === "error" ? event : s.activeDiagnostic,
      status: event.severity === "error" ? "error" : s.status,
      statusLabel: event.severity === "error" ? "Error" : s.statusLabel,
    }));
    if (showToast) {
      get().pushToast({
        kind: event.severity === "error" ? "error" : "warning",
        title: event.severity === "error" ? "Issue detected" : "Studio warning",
        message: event.message,
        diagnostic: event,
        durationMs: 7000,
      });
    }
  },

  openTroubleshooterFor: (event) => {
    set({ activeDiagnostic: event, activeResolution: null, geminiDrawerOpen: true });
  },

  setActiveResolution: (res) => set({ activeResolution: res }),
  setResolvingGemini: (loading) => set({ isResolvingGemini: loading }),

  addCopilotMessage: (msg) =>
    set((s) => ({
      copilotMessages: [
        ...s.copilotMessages,
        { ...msg, id: uid("msg"), timestamp: Date.now() },
      ],
    })),

  clearCopilotMessages: () => set({ copilotMessages: [] }),

  applyAutoFix: async (fix, onSideEffect) => {
    const { project } = get();
    // Safe State Recovery: always snapshot to IndexedDB before applying a fix
    await saveRecoveryBackup(project, `Pre-AutoFix: ${fix.label}`);
    get().commitHistory();

    switch (fix.actionType) {
      case "switch_export_1080p_webm":
        get().updateExportSettings({
          resolution: "1080p",
          fps: 30,
          preferFormat: "webm",
          bitrateMbps: Math.min(project.exportSettings.bitrateMbps, 10),
        });
        break;
      case "switch_export_1080p_mp4":
        get().updateExportSettings({
          resolution: "1080p",
          fps: 30,
          preferFormat: "mp4",
          bitrateMbps: Math.min(project.exportSettings.bitrateMbps, 12),
        });
        break;
      case "lower_fps_30":
        get().updateExportSettings({ fps: 30 });
        break;
      case "lower_bitrate":
        get().updateExportSettings({ bitrateMbps: 8 });
        break;
      case "disable_film_grain":
        get().updateExportSettings({ globalFilmGrain: 0 });
        break;
      case "mute_export_speakers":
        get().updateExportSettings({ muteDuringExport: true });
        break;
      case "clamp_scene_durations":
        set((s) => ({
          project: {
            ...s.project,
            scenes: s.project.scenes.map((sc) => ({
              ...sc,
              duration: Math.max(1.2, Math.min(15, sc.duration || 3.5)),
            })),
          },
        }));
        break;
      case "reset_corrupted_scene_media": {
        const sceneId = get().activeDiagnostic?.sceneId ?? get().selectedSceneId;
        if (sceneId) {
          get().updateSceneMedia(sceneId, {
            type: "procedural",
            objectUrl: undefined,
            embeddedDataUrl: undefined,
            missingOnImport: false,
          });
        }
        break;
      }
      case "clear_audio_buffer":
        get().clearVoiceoverMeta();
        break;
      case "rerun_rms_sync":
        // Handled by side-effect hook connected to audioEngine
        break;
    }

    onSideEffect?.(fix.actionType);
    get().setStatus("ready", "Ready");
    get().pushToast({
      kind: "success",
      title: `Applied: ${fix.label}`,
      message: "A recovery backup was saved to IndexedDB first.",
      durationMs: 4200,
    });
  },

  pushToast: (toast) => {
    const id = uid("tst");
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    const timeout = toast.durationMs ?? 3800;
    if (timeout > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, timeout);
    }
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
