import type {
  AspectRatio,
  CameraMotion,
  CaptionStyle,
  ColorGrade,
  LutPreset,
  ProceduralArtPreset,
  ReelForgeProject,
  ResolutionTier,
  Scene,
  SfxCueType,
  TransitionType,
} from "@/types/studio";
import { uid } from "./utils";

export const PROJECT_SCHEMA_VERSION = 1;

export interface AspectRatioSpec {
  id: AspectRatio;
  label: string;
  shortLabel: string;
  platform: string;
  width1080: number;
  height1080: number;
  width4k: number;
  height4k: number;
  safeZone: {
    topPct: number;
    bottomPct: number;
    rightPct: number;
    leftPct: number;
  };
  captionScale: number;
  defaultY: number;
}

export const ASPECT_RATIOS: Record<AspectRatio, AspectRatioSpec> = {
  "9:16": {
    id: "9:16",
    label: "9:16 Vertical",
    shortLabel: "9:16",
    platform: "Reels / Shorts / TikTok",
    width1080: 1080,
    height1080: 1920,
    width4k: 2160,
    height4k: 3840,
    safeZone: { topPct: 12, bottomPct: 22, rightPct: 16, leftPct: 6 },
    captionScale: 1,
    defaultY: 68,
  },
  "16:9": {
    id: "16:9",
    label: "16:9 Widescreen",
    shortLabel: "16:9",
    platform: "YouTube / Landscape",
    width1080: 1920,
    height1080: 1080,
    width4k: 3840,
    height4k: 2160,
    safeZone: { topPct: 8, bottomPct: 14, rightPct: 6, leftPct: 6 },
    captionScale: 0.92,
    defaultY: 82,
  },
  "1:1": {
    id: "1:1",
    label: "1:1 Square",
    shortLabel: "1:1",
    platform: "Instagram Feed",
    width1080: 1080,
    height1080: 1080,
    width4k: 2160,
    height4k: 2160,
    safeZone: { topPct: 8, bottomPct: 14, rightPct: 6, leftPct: 6 },
    captionScale: 0.88,
    defaultY: 78,
  },
  "4:5": {
    id: "4:5",
    label: "4:5 Portrait",
    shortLabel: "4:5",
    platform: "Instagram / LinkedIn",
    width1080: 1080,
    height1080: 1350,
    width4k: 2160,
    height4k: 2700,
    safeZone: { topPct: 9, bottomPct: 16, rightPct: 8, leftPct: 6 },
    captionScale: 0.94,
    defaultY: 75,
  },
};

export function getOutputDimensions(
  ratio: AspectRatio,
  tier: ResolutionTier
): { width: number; height: number } {
  const spec = ASPECT_RATIOS[ratio];
  return tier === "4k"
    ? { width: spec.width4k, height: spec.height4k }
    : { width: spec.width1080, height: spec.height1080 };
}

export const TRANSITION_OPTIONS: Array<{
  id: TransitionType;
  label: string;
  description: string;
}> = [
  { id: "crossfade", label: "Crossfade", description: "Smooth opacity dissolve" },
  { id: "hard_cut", label: "Hard Cut", description: "Instant cinematic cut" },
  { id: "whip_left", label: "Whip Left", description: "Fast lateral pan blur" },
  { id: "whip_right", label: "Whip Right", description: "Reverse lateral pan blur" },
  { id: "whip_down", label: "Whip Down", description: "Vertical drop whip pan" },
  { id: "zoom_through", label: "Zoom Through", description: "Lens punch zoom cross" },
  { id: "golden_burst", label: "Golden Burst Flash", description: "Warm anamorphic flare burst" },
  { id: "glitch_flash", label: "Signal Loss Glitch Flash", description: "RGB split static flash" },
  { id: "fade_to_black", label: "Fade to Black", description: "Classic dip through black" },
];

export const CAMERA_MOTION_OPTIONS: Array<{ id: CameraMotion; label: string }> = [
  { id: "ken_burns_in", label: "Ken Burns Zoom In" },
  { id: "ken_burns_out", label: "Ken Burns Zoom Out" },
  { id: "drift_left", label: "Slow Drift Left" },
  { id: "drift_right", label: "Slow Drift Right" },
  { id: "handheld", label: "Handheld Subtle Shake" },
  { id: "static", label: "Locked Tripod" },
];

export const SFX_OPTIONS: Array<{ id: SfxCueType; label: string; hint: string }> = [
  { id: "none", label: "None", hint: "Silent cut" },
  { id: "subDrop", label: "Sub Drop", hint: "Deep cinema boom" },
  { id: "softWhoosh", label: "Soft Whoosh", hint: "Filtered air sweep" },
  { id: "shimmer", label: "Shimmer", hint: "Harmonic high swell" },
  { id: "riser", label: "Riser", hint: "Tension build pitch up" },
  { id: "signalLock", label: "Signal Lock", hint: "Digital telemetry chirp" },
  { id: "powerReturn", label: "Power Return", hint: "Analog surge restore" },
];

export const LUT_PRESETS: Record<LutPreset, { label: string; grade: Omit<ColorGrade, "lut"> }> = {
  neutral: {
    label: "Neutral",
    grade: { brightness: 1, contrast: 1, saturation: 1, temperature: 0, vignette: 0.25, filmGrain: 0.14 },
  },
  scifi_teal_orange: {
    label: "Sci-Fi Teal & Orange",
    grade: { brightness: 1.02, contrast: 1.22, saturation: 1.18, temperature: -18, vignette: 0.45, filmGrain: 0.18 },
  },
  midnight_thriller: {
    label: "Midnight Thriller",
    grade: { brightness: 0.9, contrast: 1.32, saturation: 0.72, temperature: -36, vignette: 0.62, filmGrain: 0.26 },
  },
  golden_hour: {
    label: "Golden Hour",
    grade: { brightness: 1.08, contrast: 1.12, saturation: 1.24, temperature: 42, vignette: 0.3, filmGrain: 0.12 },
  },
  bleach_bypass: {
    label: "Bleach Bypass",
    grade: { brightness: 0.96, contrast: 1.45, saturation: 0.55, temperature: 8, vignette: 0.5, filmGrain: 0.3 },
  },
  desaturated_noir: {
    label: "Desaturated Noir",
    grade: { brightness: 0.92, contrast: 1.48, saturation: 0.12, temperature: -8, vignette: 0.68, filmGrain: 0.34 },
  },
};

export const CAPTION_STYLES: Array<{
  id: CaptionStyle;
  label: string;
  description: string;
  previewBg: string;
  previewAccent: string;
}> = [
  {
    id: "viral_pop",
    label: "Viral Pop Karaoke",
    description: "Bold pop scale with amber active word highlight",
    previewBg: "#0d0f17",
    previewAccent: "#fbbf24",
  },
  {
    id: "crimson_thriller",
    label: "Crimson Thriller",
    description: "High-tension shadow text with crimson glow word",
    previewBg: "#12070c",
    previewAccent: "#f43f5e",
  },
  {
    id: "clean_pill",
    label: "Clean Pill Box",
    description: "Rounded translucent pill with crisp cyan accent",
    previewBg: "#07131a",
    previewAccent: "#22d3ee",
  },
  {
    id: "minimal_cinema",
    label: "Minimal Cinema",
    description: "Refined tracked subtitle with subtle editorial line",
    previewBg: "#0e1015",
    previewAccent: "#f8fafc",
  },
];

export const PROCEDURAL_PRESETS: Array<{
  id: ProceduralArtPreset;
  label: string;
  palette: [string, string, string];
}> = [
  { id: "cosmic_nebula", label: "Cosmic Nebula", palette: ["#090a18", "#3b1d6a", "#f59e0b"] },
  { id: "cyber_grid", label: "Cyber Grid", palette: ["#050b16", "#0e7490", "#22d3ee"] },
  { id: "golden_horizon", label: "Golden Horizon", palette: ["#1a0d08", "#b45309", "#fde68a"] },
  { id: "noir_rain", label: "Noir Rain", palette: ["#07090e", "#1e293b", "#94a3b8"] },
  { id: "aurora_pulse", label: "Aurora Pulse", palette: ["#041014", "#047857", "#67e8f9"] },
  { id: "signal_static", label: "Signal Static", palette: ["#0d050c", "#be123c", "#38bdf8"] },
  { id: "quantum_core", label: "Quantum Core", palette: ["#050712", "#4c1d95", "#a78bfa"] },
  { id: "obsidian_drift", label: "Obsidian Drift", palette: ["#050608", "#1f2937", "#f59e0b"] },
];

export const GEMINI_MODELS = [
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Recommended)" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Deep Analysis)" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (Fast)" },
];

export const DEFAULT_SCRIPT =
  "In a quiet lab beneath the clouds, a single frame can bend time. Watch closely as light locks onto sound... Every cut breathes. Every shadow remembers. This is ReelForge Studio — cinema engineered in your browser.";

export function createDefaultScene(
  overrides: Partial<Scene> & { index?: number } = {}
): Scene {
  const presets: ProceduralArtPreset[] = [
    "cosmic_nebula",
    "cyber_grid",
    "golden_horizon",
    "aurora_pulse",
    "signal_static",
    "quantum_core",
    "noir_rain",
    "obsidian_drift",
  ];
  const idx = overrides.index ?? 0;
  const preset = overrides.media?.proceduralPreset ?? presets[idx % presets.length];

  return {
    id: overrides.id ?? uid("scn"),
    label: overrides.label ?? `Scene ${idx + 1}`,
    duration: overrides.duration ?? 3.6,
    videoSpeed: overrides.videoSpeed ?? 1,
    audioSpeed: overrides.audioSpeed ?? 1,
    audioDelay: overrides.audioDelay ?? 0,
    cameraMotion: overrides.cameraMotion ?? (idx % 2 === 0 ? "ken_burns_in" : "drift_right"),
    transitionOut: overrides.transitionOut ?? "crossfade",
    transitionDuration: overrides.transitionDuration ?? 0.45,
    sfxCue: overrides.sfxCue ?? (idx === 0 ? "subDrop" : "softWhoosh"),
    sfxOffset: overrides.sfxOffset ?? 0,
    watermarkCrop: overrides.watermarkCrop ?? 0,
    grade: overrides.grade ?? { lut: "scifi_teal_orange", ...LUT_PRESETS.scifi_teal_orange.grade },
    media: {
      type: "procedural",
      proceduralPreset: preset,
      video: {
        trimStart: 0,
        trimEnd: 0,
        muted: true,
        volume: 0.7,
        loopOrFreeze: "loop",
      },
      ...overrides.media,
    },
    captionHint: overrides.captionHint,
  };
}

export function createDemoProject(
  name = "Signal Beyond — Launch Reel",
  deterministic = false
): ReelForgeProject {
  const now = deterministic ? 0 : Date.now();
  const makeId = (prefix: string, suffix: string) =>
    deterministic ? `${prefix}_demo_${suffix}` : uid(prefix);
  const scenes: Scene[] = [
    createDefaultScene({
      id: makeId("scn", "1"),
      index: 0,
      label: "Opening Signal",
      duration: 3.4,
      cameraMotion: "ken_burns_in",
      transitionOut: "whip_left",
      transitionDuration: 0.42,
      sfxCue: "subDrop",
      grade: { lut: "midnight_thriller", ...LUT_PRESETS.midnight_thriller.grade },
      media: {
        type: "procedural",
        proceduralPreset: "cosmic_nebula",
        video: { trimStart: 0, trimEnd: 0, muted: true, volume: 0.7, loopOrFreeze: "loop" },
      },
    }),
    createDefaultScene({
      id: makeId("scn", "2"),
      index: 1,
      label: "Light Locked to Sound",
      duration: 3.8,
      cameraMotion: "drift_right",
      transitionOut: "golden_burst",
      transitionDuration: 0.5,
      sfxCue: "signalLock",
      grade: { lut: "scifi_teal_orange", ...LUT_PRESETS.scifi_teal_orange.grade },
      media: {
        type: "procedural",
        proceduralPreset: "cyber_grid",
        video: { trimStart: 0, trimEnd: 0, muted: true, volume: 0.7, loopOrFreeze: "loop" },
      },
    }),
    createDefaultScene({
      id: makeId("scn", "3"),
      index: 2,
      label: "Golden Horizon",
      duration: 3.6,
      cameraMotion: "ken_burns_out",
      transitionOut: "zoom_through",
      transitionDuration: 0.55,
      sfxCue: "shimmer",
      grade: { lut: "golden_hour", ...LUT_PRESETS.golden_hour.grade },
      media: {
        type: "procedural",
        proceduralPreset: "golden_horizon",
        video: { trimStart: 0, trimEnd: 0, muted: true, volume: 0.7, loopOrFreeze: "loop" },
      },
    }),
    createDefaultScene({
      id: makeId("scn", "4"),
      index: 3,
      label: "Signal Pulse",
      duration: 3.4,
      cameraMotion: "handheld",
      transitionOut: "glitch_flash",
      transitionDuration: 0.38,
      sfxCue: "riser",
      grade: { lut: "bleach_bypass", ...LUT_PRESETS.bleach_bypass.grade },
      media: {
        type: "procedural",
        proceduralPreset: "quantum_core",
        video: { trimStart: 0, trimEnd: 0, muted: true, volume: 0.7, loopOrFreeze: "loop" },
      },
    }),
    createDefaultScene({
      id: makeId("scn", "5"),
      index: 4,
      label: "Cinema In Browser",
      duration: 3.8,
      cameraMotion: "ken_burns_in",
      transitionOut: "fade_to_black",
      transitionDuration: 0.7,
      sfxCue: "powerReturn",
      grade: { lut: "scifi_teal_orange", ...LUT_PRESETS.scifi_teal_orange.grade },
      media: {
        type: "procedural",
        proceduralPreset: "aurora_pulse",
        video: { trimStart: 0, trimEnd: 0, muted: true, volume: 0.7, loopOrFreeze: "loop" },
      },
    }),
  ];

  return {
    id: makeId("proj", "initial"),
    name,
    version: PROJECT_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    aspectRatio: "9:16",
    globalMasterSpeed: 1,
    globalVideoSpeed: 1,
    globalAudioSpeed: 1,
    linkGlobalSpeed: false,
    syncCaptionsToAudioPace: true,
    sfxVolume: 0.17,
    voiceover: {
      duration: 0,
    },
    scenes,
    captions: {
      enabled: true,
      style: "viral_pop",
      wordsPerChunk: 3,
      fontSize: 64,
      yPosition: 68,
      uppercase: true,
      globalPace: 1,
      script: DEFAULT_SCRIPT,
      chunks: [],
    },
    exportSettings: {
      resolution: "1080p",
      fps: 30,
      bitrateMbps: 12,
      preferFormat: "mp4",
      muteDuringExport: false,
      cornerWatermarkCrop: 0,
      globalFilmGrain: 0.16,
      parallaxDust: true,
      finaleEnabled: true,
      finaleTitle: "REELFORGE STUDIO",
      finaleSubtitle: "CRAFTED IN MOTION",
      finaleDuration: 2.2,
      showSafeZone: false,
    },
  };
}
