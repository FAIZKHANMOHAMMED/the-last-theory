import type { ReelForgeProject, SfxCueType } from "@/types/studio";
import { computeRmsEnvelope, type RmsEnvelope } from "@/lib/captionEngine";
import { getVoiceoverOffsetAtTimeline } from "@/lib/pacing";
import { getSceneRanges, clamp } from "@/lib/utils";
import { extractWaveformPeaks, type CachedWaveformData } from "./waveformRenderer";
import { triggerSfxCue } from "./sfxSynth";

/**
 * Hardware-locked Web Audio Engine.
 * NO <audio> tag is used for timeline voiceover playback — AudioBufferSourceNode +
 * audioCtx.currentTime accumulator drives visuals, captions, and procedural SFX with zero drift.
 */
export class ReelForgeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private speakerGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  private voiceoverBuffer: AudioBuffer | null = null;
  private voiceoverSource: AudioBufferSourceNode | null = null;
  private voiceoverGain: GainNode | null = null;

  public waveform: CachedWaveformData | null = null;
  public rmsEnvelope: RmsEnvelope | null = null;

  private isPlaying = false;
  private timelineOffset = 0; // accumulated timeline seconds at last anchor
  private ctxAnchorTime = 0; // audioCtx.currentTime at last anchor
  private currentPlaybackRate = 1;
  private scheduledInDelay = false;
  private firedSfxIds = new Set<string>();
  private lastSceneIndex = -1;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.speakerGain = this.ctx.createGain();
      this.recordDest = this.ctx.createMediaStreamDestination();

      this.masterGain.connect(this.speakerGain);
      this.speakerGain.connect(this.ctx.destination);
      this.masterGain.connect(this.recordDest);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.recordDest?.stream ?? null;
  }

  public setSpeakerMuted(muted: boolean): void {
    const ctx = this.ensureContext();
    if (this.speakerGain) {
      this.speakerGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.015);
    }
  }

  public getBuffer(): AudioBuffer | null {
    return this.voiceoverBuffer;
  }

  public async decodeVoiceover(arrayBuffer: ArrayBuffer): Promise<{
    buffer: AudioBuffer;
    waveform: CachedWaveformData;
    rms: RmsEnvelope;
  }> {
    const ctx = this.ensureContext();
    // Clone buffer in case decodeAudioData detaches it
    const copy = arrayBuffer.slice(0);
    const buffer = await ctx.decodeAudioData(copy);
    this.voiceoverBuffer = buffer;
    this.waveform = extractWaveformPeaks(buffer, 900);
    this.rmsEnvelope = computeRmsEnvelope(buffer, 0.02, 0.14);
    return { buffer, waveform: this.waveform, rms: this.rmsEnvelope };
  }

  public clearVoiceover(): void {
    this.stopVoiceoverNode();
    this.voiceoverBuffer = null;
    this.waveform = null;
    this.rmsEnvelope = null;
  }

  private stopVoiceoverNode(): void {
    if (this.voiceoverSource) {
      try {
        this.voiceoverSource.stop();
        this.voiceoverSource.disconnect();
      } catch {
        // already stopped
      }
      this.voiceoverSource = null;
    }
    if (this.voiceoverGain) {
      try {
        this.voiceoverGain.disconnect();
      } catch {
        // ignore
      }
      this.voiceoverGain = null;
    }
  }

  public auditionSfx(cue: SfxCueType, volume = 0.17): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    triggerSfxCue(ctx, this.masterGain, cue, clamp(volume, 0, 0.35), ctx.currentTime);
  }

  public getCurrentPlaybackRate(): number {
    return this.currentPlaybackRate;
  }

  /**
   * Computes the current timeline time directly from audioCtx.currentTime accumulator.
   */
  public getCurrentTime(): number {
    if (!this.isPlaying || !this.ctx) return this.timelineOffset;
    const elapsed = Math.max(0, this.ctx.currentTime - this.ctxAnchorTime);
    return this.timelineOffset + elapsed;
  }

  public start(project: ReelForgeProject, startAtTimelineSec: number): void {
    const ctx = this.ensureContext();
    this.stopVoiceoverNode();
    this.isPlaying = true;
    this.timelineOffset = Math.max(0, startAtTimelineSec);
    this.ctxAnchorTime = ctx.currentTime;
    this.firedSfxIds.clear();
    this.lastSceneIndex = -1;

    // Pre-mark SFX cues strictly in the past so resuming mid-timeline doesn't burst old cues
    const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
    for (const r of ranges) {
      const scene = project.scenes[r.index];
      const cueAt = r.start + clamp(scene.sfxOffset || 0, 0, r.effectiveDuration);
      if (cueAt < startAtTimelineSec - 0.08) {
        this.firedSfxIds.add(`${scene.id}_${cueAt.toFixed(2)}`);
      }
    }

    this.scheduleVoiceover(project, startAtTimelineSec);
  }

  private scheduleVoiceover(project: ReelForgeProject, timelineSec: number): void {
    this.stopVoiceoverNode();
    if (!this.voiceoverBuffer || !this.ctx || !this.masterGain) return;

    const info = getVoiceoverOffsetAtTimeline(project, timelineSec);
    this.currentPlaybackRate = info.rate;
    this.scheduledInDelay = info.inDelay;
    this.lastSceneIndex = info.sceneIndex;

    if (info.bufferOffset >= this.voiceoverBuffer.duration - 0.02) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.voiceoverBuffer;
    src.playbackRate.value = info.rate;

    const gain = this.ctx.createGain();
    gain.gain.value = info.inDelay ? 0.0 : 1.0;

    src.connect(gain);
    gain.connect(this.masterGain);

    const remainingDelay = info.inDelay ? info.delayRemaining : 0;

    const when = this.ctx.currentTime + remainingDelay;
    // Brief 10ms micro-fade prevents audible clicks/pops on seek, resume, or delay exit
    if (remainingDelay > 0.005) {
      gain.gain.setValueAtTime(0.0, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.0, when);
      gain.gain.linearRampToValueAtTime(1.0, when + 0.01);
    } else {
      gain.gain.setValueAtTime(0.0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1.0, this.ctx.currentTime + 0.01);
    }

    try {
      src.start(when, Math.max(0, info.bufferOffset));
      this.voiceoverSource = src;
      this.voiceoverGain = gain;
    } catch {
      // offset past buffer end
    }
  }

  /**
   * Called each animation frame during playback to dynamically adapt per-scene playbackRate,
   * handle global/per-scene live pace adjustments, audio delays, and procedural SFX cues.
   */
  public tick(project: ReelForgeProject, timelineSec: number): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;

    const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
    const info = getVoiceoverOffsetAtTimeline(project, timelineSec);

    const sceneChanged = info.sceneIndex !== this.lastSceneIndex;
    const rateChanged = Math.abs(this.currentPlaybackRate - info.rate) > 0.01;
    const delayTransition = info.inDelay !== this.scheduledInDelay;

    if (sceneChanged) {
      this.lastSceneIndex = info.sceneIndex;
    }

    // Re-anchor voiceover when entering a delay or exiting a delay on a new scene
    if (this.voiceoverBuffer && (delayTransition || (sceneChanged && info.inDelay))) {
      this.scheduleVoiceover(project, timelineSec);
    } else if (rateChanged && this.voiceoverSource) {
      // Smooth live rate update (both on scene boundaries AND while dragging pace sliders)
      this.voiceoverSource.playbackRate.setTargetAtTime(info.rate, this.ctx.currentTime, 0.025);
      this.currentPlaybackRate = info.rate;
    }

    // Trigger procedural SFX cues at their exact scene anchors
    for (const r of ranges) {
      const scene = project.scenes[r.index];
      if (!scene.sfxCue || scene.sfxCue === "none") continue;
      const cueAt = r.start + clamp(scene.sfxOffset || 0, 0, Math.max(0, r.effectiveDuration - 0.05));
      const key = `${scene.id}_${cueAt.toFixed(2)}`;
      if (!this.firedSfxIds.has(key) && timelineSec >= cueAt && timelineSec - cueAt < 0.25) {
        this.firedSfxIds.add(key);
        triggerSfxCue(this.ctx, this.masterGain, scene.sfxCue, clamp(project.sfxVolume, 0, 0.3));
      }
    }
  }

  public pause(): number {
    const pos = this.getCurrentTime();
    this.isPlaying = false;
    this.timelineOffset = pos;
    this.stopVoiceoverNode();
    return pos;
  }

  public seek(project: ReelForgeProject, timelineSec: number): void {
    const target = Math.max(0, timelineSec);
    if (this.isPlaying) {
      this.start(project, target);
    } else {
      this.timelineOffset = target;
    }
  }

  public dispose(): void {
    this.pause();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const audioEngine = new ReelForgeAudioEngine();
