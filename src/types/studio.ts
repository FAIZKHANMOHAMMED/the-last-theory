export type AspectRatio = "9:16" | "16:9" | "1:1" | "4:5";

export type ResolutionTier = "1080p" | "4k";

export type CameraMotion =
  | "ken_burns_in"
  | "ken_burns_out"
  | "drift_left"
  | "drift_right"
  | "handheld"
  | "static";

export type TransitionType =
  | "crossfade"
  | "hard_cut"
  | "whip_left"
  | "whip_right"
  | "whip_down"
  | "zoom_through"
  | "golden_burst"
  | "glitch_flash"
  | "fade_to_black";

export type LutPreset =
  | "neutral"
  | "scifi_teal_orange"
  | "midnight_thriller"
  | "golden_hour"
  | "bleach_bypass"
  | "desaturated_noir";

export type SfxCueType =
  | "none"
  | "subDrop"
  | "softWhoosh"
  | "shimmer"
  | "riser"
  | "signalLock"
  | "powerReturn";

export type CaptionStyle =
  | "viral_pop"
  | "crimson_thriller"
  | "clean_pill"
  | "minimal_cinema";

export type ProceduralArtPreset =
  | "cosmic_nebula"
  | "cyber_grid"
  | "golden_horizon"
  | "noir_rain"
  | "aurora_pulse"
  | "signal_static"
  | "quantum_core"
  | "obsidian_drift";

export type SceneMediaType = "procedural" | "image" | "video";

export type StudioStatusKind =
  | "ready"
  | "audio_loaded"
  | "rendering"
  | "downloaded"
  | "error";

export interface ColorGrade {
  lut: LutPreset;
  brightness: number; // 0.5 - 1.5 (1 = neutral)
  contrast: number; // 0.5 - 1.8 (1 = neutral)
  saturation: number; // 0 - 2.0 (1 = neutral)
  temperature: number; // -100 (cool) to +100 (warm)
  vignette: number; // 0 - 1
  filmGrain: number; // 0 - 1
}

export interface VideoClipSettings {
  trimStart: number; // seconds
  trimEnd: number; // seconds (0 = full duration)
  muted: boolean;
  volume: number; // 0 - 1
  loopOrFreeze: "loop" | "freeze";
  sourceDuration?: number;
}

export interface SceneMedia {
  type: SceneMediaType;
  proceduralPreset: ProceduralArtPreset;
  assetId?: string; // IndexedDB blob key
  fileName?: string;
  mimeType?: string;
  objectUrl?: string; // ephemeral runtime URL (never persisted)
  embeddedDataUrl?: string; // optional small asset export DataURL
  width?: number;
  height?: number;
  missingOnImport?: boolean;
  video: VideoClipSettings;
}

export interface Scene {
  id: string;
  label: string;
  duration: number; // seconds
  videoSpeed: number; // 0.25 - 3.0
  audioSpeed: number; // 0.5 - 2.0
  audioDelay: number; // 0 - 2.5s
  linkAvSpeed?: boolean; // keep videoSpeed & audioSpeed locked together
  cameraMotion: CameraMotion;
  transitionOut: TransitionType;
  transitionDuration: number; // 0.15 - 1.2s
  sfxCue: SfxCueType;
  sfxOffset: number; // seconds from scene start
  watermarkCrop: number; // 0 - 15 (%) override or global
  grade: ColorGrade;
  media: SceneMedia;
  captionHint?: string;
}

export interface CaptionWord {
  text: string;
  start: number;
  end: number;
}

export interface CaptionChunk {
  id: string;
  text: string;
  start: number;
  end: number;
  words: CaptionWord[];
}

export interface CaptionSettings {
  enabled: boolean;
  style: CaptionStyle;
  wordsPerChunk: number; // 1 - 10
  fontSize: number; // 24 - 110 (normalized to 1080 base width)
  yPosition: number; // 10 - 92 (% from top)
  uppercase: boolean;
  globalPace: number; // 0.7 - 1.4
  script: string;
  chunks: CaptionChunk[];
}

export interface VoiceoverMeta {
  assetId?: string;
  fileName?: string;
  mimeType?: string;
  duration: number;
  sampleRate?: number;
  channels?: number;
  missingOnImport?: boolean;
}

export interface ExportSettings {
  resolution: ResolutionTier;
  fps: 24 | 30 | 60;
  bitrateMbps: number; // 4 - 40
  preferFormat: "mp4" | "webm";
  muteDuringExport: boolean;
  cornerWatermarkCrop: number; // 0 - 15 (%)
  globalFilmGrain: number; // 0 - 1
  parallaxDust: boolean;
  finaleEnabled: boolean;
  finaleTitle: string;
  finaleSubtitle: string;
  finaleDuration: number; // seconds
  showSafeZone: boolean;
}

export type PaceRhythmPreset =
  | "uniform"
  | "viral_hook"
  | "cinematic_slow"
  | "ramp_up"
  | "breathe"
  | "reset";

export interface ReelForgeProject {
  id: string;
  name: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  aspectRatio: AspectRatio;
  globalMasterSpeed: number; // 0.5 - 2.0
  globalVideoSpeed?: number; // 0.25 - 3.0 (independent video pace multiplier)
  globalAudioSpeed?: number; // 0.5 - 2.0 (independent audio pace multiplier)
  linkGlobalSpeed?: boolean; // true = master moves audio+video in lockstep
  syncCaptionsToAudioPace?: boolean; // true = lock captions to effective voiceover offset
  sfxVolume: number; // 0 - 0.3 (default 0.17)
  voiceover: VoiceoverMeta;
  scenes: Scene[];
  captions: CaptionSettings;
  exportSettings: ExportSettings;
}

export interface ProjectSummary {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  sceneCount: number;
  duration: number;
  updatedAt: number;
}

export interface AutoFixAction {
  id: string;
  label: string;
  description: string;
  actionType:
    | "switch_export_1080p_webm"
    | "switch_export_1080p_mp4"
    | "lower_fps_30"
    | "lower_bitrate"
    | "rerun_rms_sync"
    | "reset_corrupted_scene_media"
    | "clear_audio_buffer"
    | "clamp_scene_durations"
    | "disable_film_grain"
    | "mute_export_speakers";
  payload?: Record<string, unknown>;
}

export interface DiagnosticEvent {
  id: string;
  timestamp: number;
  severity: "error" | "warning" | "info";
  source:
    | "runtime"
    | "media_recorder"
    | "audio_decode"
    | "video_codec"
    | "sync_drift"
    | "storage"
    | "gemini";
  message: string;
  stack?: string;
  sceneId?: string;
}

export interface DiagnosticSnapshot {
  error: DiagnosticEvent;
  userAgent: string;
  codecSupport: Record<string, boolean>;
  project: {
    id: string;
    aspectRatio: AspectRatio;
    resolution: ResolutionTier;
    fps: number;
    bitrateMbps: number;
    preferFormat: "mp4" | "webm";
    sceneCount: number;
    totalDuration: number;
    hasVoiceover: boolean;
    voiceoverDuration: number;
    voiceoverSampleRate?: number;
    videoClipCount: number;
    captionChunkCount: number;
  };
  recentEvents: DiagnosticEvent[];
}

export interface GeminiResolutionResult {
  rootCause: string;
  summary: string;
  steps: string[];
  autoFixes: AutoFixAction[];
  confidence: "high" | "medium" | "low";
  modelUsed: string;
}

export interface GeminiConnectionState {
  connected: boolean;
  mode: "none" | "byo_key" | "oauth" | "server_env";
  model: string;
  accountEmail?: string;
  lastVerifiedAt?: number;
  maskedKey?: string;
}

export interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  resolution?: GeminiResolutionResult;
}

export interface ToastItem {
  id: string;
  kind: "info" | "success" | "warning" | "error";
  title: string;
  message?: string;
  diagnostic?: DiagnosticEvent;
  durationMs?: number;
}
