import type {
  CaptionChunk,
  PaceRhythmPreset,
  ReelForgeProject,
  Scene,
} from "@/types/studio";
import { clamp, getSceneRanges } from "./utils";

export const PACE_PRESET_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

export const PACE_RHYTHM_PRESETS: Array<{
  id: PaceRhythmPreset;
  label: string;
  description: string;
}> = [
  {
    id: "viral_hook",
    label: "Viral Hook",
    description: "Fast 1.25× opener, steady body, punchy outro",
  },
  {
    id: "cinematic_slow",
    label: "Cinematic Slow",
    description: "0.75× silky visuals with subtle breathing pauses",
  },
  {
    id: "ramp_up",
    label: "Build-Up Ramp",
    description: "Accelerates from 0.80× to 1.45× across scenes",
  },
  {
    id: "breathe",
    label: "Breathing Cuts",
    description: "Adds 0.30s audio lead-in delay on cuts",
  },
  {
    id: "uniform",
    label: "Even 1.0×",
    description: "Uniform speed on every scene (keeps delays)",
  },
  {
    id: "reset",
    label: "Full Reset",
    description: "Resets all speeds to 1.0× and delays to 0.0s",
  },
];

export interface VoiceoverTimelineMapping {
  bufferOffset: number;
  rate: number;
  inDelay: boolean;
  delayRemaining: number;
  sceneIndex: number;
}

export interface PaceSummary {
  scenesTimelineDuration: number;
  voiceoverSourceDuration: number;
  voiceoverEffectiveDuration: number;
  driftSec: number; // positive = voiceover runs longer than scenes
  driftStatus: "no_audio" | "synced" | "audio_longer" | "video_longer";
  globalMasterSpeed: number;
  globalVideoSpeed: number;
  globalAudioSpeed: number;
  avgVideoSpeed: number;
  avgAudioSpeed: number;
  totalDelaySec: number;
}

export function getGlobalVideoMultiplier(project: Pick<ReelForgeProject, "globalVideoSpeed">): number {
  return clamp(project.globalVideoSpeed ?? 1, 0.25, 3.0);
}

export function getGlobalAudioMultiplier(project: Pick<ReelForgeProject, "globalAudioSpeed">): number {
  return clamp(project.globalAudioSpeed ?? 1, 0.5, 2.0);
}

export function getEffectiveVideoSpeed(
  scene: Pick<Scene, "videoSpeed">,
  project: Pick<ReelForgeProject, "globalMasterSpeed" | "globalVideoSpeed">
): number {
  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  const gVid = getGlobalVideoMultiplier(project);
  return clamp((scene.videoSpeed || 1) * gVid * master, 0.25, 4.0);
}

export function getEffectiveAudioSpeed(
  scene: Pick<Scene, "audioSpeed">,
  project: Pick<ReelForgeProject, "globalMasterSpeed" | "globalAudioSpeed">
): number {
  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  const gAud = getGlobalAudioMultiplier(project);
  return clamp((scene.audioSpeed || 1) * gAud * master, 0.25, 4.0);
}

export function getEffectiveAudioDelay(
  scene: Pick<Scene, "audioDelay">,
  project: Pick<ReelForgeProject, "globalMasterSpeed">
): number {
  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  return clamp(scene.audioDelay || 0, 0, 2.5) / master;
}

/**
 * Maps a timeline timestamp (seconds) to the corresponding voiceover AudioBuffer offset,
 * accounting for globalMasterSpeed, globalAudioSpeed, per-scene audioSpeed, and audioDelay.
 */
export function getVoiceoverOffsetAtTimeline(
  project: ReelForgeProject,
  timelineSec: number
): VoiceoverTimelineMapping {
  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  let bufferAcc = 0;

  for (const r of ranges) {
    const scene = project.scenes[r.index];
    const rate = getEffectiveAudioSpeed(scene, project);
    const delay = getEffectiveAudioDelay(scene, project);

    if (timelineSec < r.end) {
      const local = Math.max(0, timelineSec - r.start);
      if (local < delay) {
        return {
          bufferOffset: bufferAcc,
          rate,
          inDelay: true,
          delayRemaining: Math.max(0, delay - local),
          sceneIndex: r.index,
        };
      }
      const activeLocal = local - delay;
      return {
        bufferOffset: bufferAcc + activeLocal * rate,
        rate,
        inDelay: false,
        delayRemaining: 0,
        sceneIndex: r.index,
      };
    }

    const speakingSpan = Math.max(0, r.effectiveDuration - delay);
    bufferAcc += speakingSpan * rate;
  }

  const lastScene = project.scenes[project.scenes.length - 1];
  const lastRate = lastScene
    ? getEffectiveAudioSpeed(lastScene, project)
    : clamp(getGlobalAudioMultiplier(project) * (project.globalMasterSpeed || 1), 0.25, 4.0);
  const lastEnd = ranges[ranges.length - 1]?.end ?? 0;
  const overflow = Math.max(0, timelineSec - lastEnd);

  return {
    bufferOffset: bufferAcc + overflow * lastRate,
    rate: lastRate,
    inDelay: false,
    delayRemaining: 0,
    sceneIndex: Math.max(0, project.scenes.length - 1),
  };
}

/**
 * Computes the timeline second when the voiceover buffer finishes playing under current pacing.
 */
export function getVoiceoverTimelineEnd(project: ReelForgeProject): number {
  const voDur = project.voiceover.duration;
  if (!voDur || voDur <= 0) return 0;

  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  let remaining = voDur;

  for (const r of ranges) {
    const scene = project.scenes[r.index];
    const rate = getEffectiveAudioSpeed(scene, project);
    const delay = getEffectiveAudioDelay(scene, project);
    const speakingSpan = Math.max(0, r.effectiveDuration - delay);
    const consumed = speakingSpan * rate;

    if (remaining <= consumed + 1e-6) {
      return r.start + delay + remaining / Math.max(0.05, rate);
    }
    remaining -= consumed;
  }

  const lastScene = project.scenes[project.scenes.length - 1];
  const lastRate = lastScene
    ? getEffectiveAudioSpeed(lastScene, project)
    : clamp(getGlobalAudioMultiplier(project) * (project.globalMasterSpeed || 1), 0.25, 4.0);
  const lastEnd = ranges[ranges.length - 1]?.end ?? 0;
  return lastEnd + remaining / Math.max(0.05, lastRate);
}

/**
 * Inverse map: given a voiceover buffer time (seconds), returns the timeline time (seconds)
 * where that audio sample plays under the current pace configuration.
 */
export function getTimelineAtVoiceoverOffset(
  project: ReelForgeProject,
  bufferSec: number
): number {
  const target = Math.max(0, bufferSec);
  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  let bufferAcc = 0;

  for (const r of ranges) {
    const scene = project.scenes[r.index];
    const rate = getEffectiveAudioSpeed(scene, project);
    const delay = getEffectiveAudioDelay(scene, project);
    const speakingSpan = Math.max(0, r.effectiveDuration - delay);
    const consumed = speakingSpan * rate;

    if (target <= bufferAcc + consumed + 1e-6) {
      return r.start + delay + (target - bufferAcc) / Math.max(0.05, rate);
    }
    bufferAcc += consumed;
  }

  const lastScene = project.scenes[project.scenes.length - 1];
  const lastRate = lastScene
    ? getEffectiveAudioSpeed(lastScene, project)
    : clamp(getGlobalAudioMultiplier(project) * (project.globalMasterSpeed || 1), 0.25, 4.0);
  const lastEnd = ranges[ranges.length - 1]?.end ?? 0;
  return lastEnd + (target - bufferAcc) / Math.max(0.05, lastRate);
}

export function computePaceSummary(project: ReelForgeProject): PaceSummary {
  const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
  const scenesTimelineDuration = ranges[ranges.length - 1]?.end ?? 0;
  const voiceoverSourceDuration = Math.max(0, project.voiceover.duration || 0);
  const voiceoverEffectiveDuration =
    voiceoverSourceDuration > 0 ? getVoiceoverTimelineEnd(project) : 0;
  const driftSec =
    voiceoverSourceDuration > 0 ? voiceoverEffectiveDuration - scenesTimelineDuration : 0;

  let driftStatus: PaceSummary["driftStatus"] = "no_audio";
  if (voiceoverSourceDuration > 0) {
    if (Math.abs(driftSec) <= 0.15) driftStatus = "synced";
    else if (driftSec > 0) driftStatus = "audio_longer";
    else driftStatus = "video_longer";
  }

  const count = Math.max(1, project.scenes.length);
  const avgVideoSpeed =
    project.scenes.reduce((sum, s) => sum + getEffectiveVideoSpeed(s, project), 0) / count;
  const avgAudioSpeed =
    project.scenes.reduce((sum, s) => sum + getEffectiveAudioSpeed(s, project), 0) / count;
  const totalDelaySec = project.scenes.reduce(
    (sum, s) => sum + getEffectiveAudioDelay(s, project),
    0
  );

  return {
    scenesTimelineDuration,
    voiceoverSourceDuration,
    voiceoverEffectiveDuration,
    driftSec,
    driftStatus,
    globalMasterSpeed: clamp(project.globalMasterSpeed || 1, 0.5, 2.0),
    globalVideoSpeed: getGlobalVideoMultiplier(project),
    globalAudioSpeed: getGlobalAudioMultiplier(project),
    avgVideoSpeed,
    avgAudioSpeed,
    totalDelaySec,
  };
}

/**
 * Proportionally scales scene durations so total scenes timeline duration matches
 * the effective voiceover duration (accounting for audio speeds and delays).
 */
export function fitScenesToVoiceover(project: ReelForgeProject): Scene[] {
  const voDur = project.voiceover.duration;
  if (!voDur || voDur <= 0 || project.scenes.length === 0) return project.scenes;

  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  const gAud = getGlobalAudioMultiplier(project);

  // Target total speaking buffer is voDur. Solve for scale factor k on speaking durations.
  // Each scene has base delay d_i and speaking span s_i = max(0, (duration_i / master) - d_i).
  // Total speaking buffer under uniform scale k on scene durations:
  // Actually simpler: keep delays intact and scale each scene's speaking span so sum(speakingSpan_i * rate_i) = voDur.
  const entries = project.scenes.map((scene) => {
    const rate = clamp((scene.audioSpeed || 1) * gAud * master, 0.25, 4.0);
    const delay = clamp(scene.audioDelay || 0, 0, 2.5) / master;
    const effDur = Math.max(0.3, scene.duration / master);
    const speakingSpan = Math.max(0.2, effDur - delay);
    return { scene, rate, delay, speakingSpan };
  });

  const currentBufferCapacity = entries.reduce((sum, e) => sum + e.speakingSpan * e.rate, 0);
  if (currentBufferCapacity <= 0.05) return project.scenes;

  const k = voDur / currentBufferCapacity;

  return entries.map(({ scene, delay, speakingSpan }) => {
    const nextEffDur = delay + speakingSpan * k;
    const nextBaseDur = clamp(nextEffDur * master, 0.8, 30);
    return {
      ...scene,
      duration: Number(nextBaseDur.toFixed(2)),
    };
  });
}

/**
 * Computes the globalAudioSpeed needed so the entire voiceover finishes cleanly at the end
 * of the current scenes timeline (preserving relative per-scene audio speeds and delays).
 */
export function computeFitAudioSpeedForScenes(project: ReelForgeProject): number | null {
  const voDur = project.voiceover.duration;
  if (!voDur || voDur <= 0 || project.scenes.length === 0) return null;

  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  const ranges = getSceneRanges(project.scenes, master);

  // sum(speakingSpan_i * scene.audioSpeed_i * master) * globalAudioSpeed = voDur
  let weightedCapacityAtUnitGlobal = 0;
  for (const r of ranges) {
    const scene = project.scenes[r.index];
    const delay = clamp(scene.audioDelay || 0, 0, 2.5) / master;
    const speakingSpan = Math.max(0, r.effectiveDuration - delay);
    weightedCapacityAtUnitGlobal += speakingSpan * clamp(scene.audioSpeed || 1, 0.25, 4) * master;
  }

  if (weightedCapacityAtUnitGlobal <= 0.05) return null;
  const needed = voDur / weightedCapacityAtUnitGlobal;
  return Number(clamp(needed, 0.5, 2.0).toFixed(2));
}

/**
 * Returns the trimmed duration of a scene's video clip (in source seconds), if known.
 */
export function getVideoClipTrimmedDuration(scene: Scene): number | null {
  if (scene.media.type !== "video") return null;
  const srcDur = scene.media.video.sourceDuration;
  if (!srcDur || !Number.isFinite(srcDur) || srcDur <= 0) return null;
  const start = Math.max(0, scene.media.video.trimStart || 0);
  const end =
    scene.media.video.trimEnd && scene.media.video.trimEnd > start
      ? Math.min(scene.media.video.trimEnd, srcDur)
      : srcDur;
  return Math.max(0.1, end - start);
}

/**
 * Computes the videoSpeed needed for a trimmed clip to play exactly once within scene.duration.
 */
export function computeClipFitVideoSpeed(
  scene: Scene,
  project: Pick<ReelForgeProject, "globalMasterSpeed" | "globalVideoSpeed">
): number | null {
  const clipLen = getVideoClipTrimmedDuration(scene);
  if (!clipLen) return null;
  const effDur = Math.max(0.3, scene.duration / clamp(project.globalMasterSpeed || 1, 0.25, 4));
  const gVid = getGlobalVideoMultiplier(project);
  const master = clamp(project.globalMasterSpeed || 1, 0.25, 4);
  const raw = clipLen / Math.max(0.1, effDur * gVid * master);
  return Number(clamp(raw, 0.25, 3.0).toFixed(2));
}

/**
 * Computes the scene.duration needed so a trimmed clip finishes exactly once at its current video speed.
 */
export function computeMatchSceneDurationToClip(
  scene: Scene,
  project: Pick<ReelForgeProject, "globalMasterSpeed" | "globalVideoSpeed">
): number | null {
  const clipLen = getVideoClipTrimmedDuration(scene);
  if (!clipLen) return null;
  const effVidRate = getEffectiveVideoSpeed(scene, project);
  const effDur = clipLen / Math.max(0.1, effVidRate);
  const baseDur = effDur * clamp(project.globalMasterSpeed || 1, 0.25, 4);
  return Number(clamp(baseDur, 0.8, 30).toFixed(2));
}

/**
 * Applies a curated pacing rhythm curve across all scenes.
 */
export function applyRhythmPresetToScenes(
  scenes: Scene[],
  preset: PaceRhythmPreset
): Scene[] {
  const n = scenes.length;
  if (n === 0) return scenes;

  return scenes.map((scene, idx) => {
    const t = n > 1 ? idx / (n - 1) : 0;
    switch (preset) {
      case "viral_hook": {
        if (idx === 0) {
          return { ...scene, videoSpeed: 1.25, audioSpeed: 1.12, audioDelay: 0 };
        }
        if (idx === n - 1) {
          return { ...scene, videoSpeed: 1.15, audioSpeed: 1.05, audioDelay: 0 };
        }
        return { ...scene, videoSpeed: 1.0, audioSpeed: 1.0, audioDelay: 0 };
      }
      case "cinematic_slow":
        return {
          ...scene,
          videoSpeed: 0.75,
          audioSpeed: 0.95,
          audioDelay: idx === 0 ? 0 : 0.25,
        };
      case "ramp_up": {
        const speed = Number((0.8 + t * 0.65).toFixed(2));
        const audio = Number((0.92 + t * 0.28).toFixed(2));
        return { ...scene, videoSpeed: speed, audioSpeed: audio, audioDelay: 0 };
      }
      case "breathe":
        return {
          ...scene,
          videoSpeed: 1.0,
          audioSpeed: 1.0,
          audioDelay: idx === 0 ? 0 : 0.3,
        };
      case "uniform":
        return { ...scene, videoSpeed: 1.0, audioSpeed: 1.0 };
      case "reset":
      default:
        return { ...scene, videoSpeed: 1.0, audioSpeed: 1.0, audioDelay: 0 };
    }
  });
}

/**
 * Retimes caption chunks and inner word timestamps by a multiplier (e.g. 0.8x = tighter/faster, 1.25x = slower).
 */
export function retimeCaptionChunks(
  chunks: CaptionChunk[],
  speedFactor: number
): CaptionChunk[] {
  const safeFactor = clamp(speedFactor || 1, 0.25, 4.0);
  if (Math.abs(safeFactor - 1) < 0.001) return chunks;
  return chunks.map((chunk) => {
    const start = Number((chunk.start / safeFactor).toFixed(3));
    const end = Number(Math.max(start + 0.15, chunk.end / safeFactor).toFixed(3));
    const words = chunk.words.map((w) => {
      const ws = Number((w.start / safeFactor).toFixed(3));
      const we = Number(Math.max(ws + 0.04, w.end / safeFactor).toFixed(3));
      return { ...w, start: ws, end: Math.min(end, we) };
    });
    return { ...chunk, start, end, words };
  });
}
