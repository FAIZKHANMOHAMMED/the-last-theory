import type { PauseRegion } from "@/lib/captionEngine";
import type { CaptionChunk } from "@/types/studio";

export interface CachedWaveformData {
  peaks: Float32Array;
  duration: number;
  sampleCount: number;
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 900): CachedWaveformData {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const blockSize = Math.max(1, Math.floor(ch0.length / bars));
  const peaks = new Float32Array(bars);
  let maxPeak = 0;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(ch0.length, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 32));
    let peak = 0;
    for (let j = start; j < end; j += step) {
      const s = Math.abs(ch1 ? (ch0[j] + ch1[j]) * 0.5 : ch0[j]);
      if (s > peak) peak = s;
    }
    peaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak > 0.0001) {
    for (let i = 0; i < bars; i++) peaks[i] /= maxPeak;
  }

  return { peaks, duration: buffer.duration, sampleCount: ch0.length };
}

/**
 * Renders the cached offscreen PCM waveform canvas. Re-baked only when audio/size changes.
 */
export function buildOffscreenWaveformCanvas(
  peaks: Float32Array,
  width: number,
  height: number,
  pauses?: PauseRegion[],
  duration = 1
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  // Subtle background pause regions
  if (pauses && pauses.length > 0 && duration > 0) {
    ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
    for (const p of pauses) {
      const x1 = (p.start / duration) * width;
      const x2 = (p.end / duration) * width;
      ctx.fillRect(x1, 0, Math.max(1, x2 - x1), height);
    }
  }

  const mid = height * 0.5;
  const barCount = peaks.length;
  const barW = Math.max(1, width / barCount);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "rgba(34, 211, 238, 0.72)");
  grad.addColorStop(0.5, "rgba(245, 158, 11, 0.68)");
  grad.addColorStop(1, "rgba(34, 211, 238, 0.72)");
  ctx.fillStyle = grad;

  for (let i = 0; i < barCount; i++) {
    const x = (i / barCount) * width;
    const h = Math.max(2, peaks[i] * (height * 0.84));
    ctx.fillRect(x, mid - h * 0.5, Math.max(1, barW - 0.6), h);
  }

  return canvas;
}

/**
 * Draws the cached waveform canvas plus dynamic scene cut markers, active caption chunk, and playhead.
 */
export function drawWaveformOverlay(
  canvas: HTMLCanvasElement,
  cachedBase: HTMLCanvasElement | null,
  options: {
    totalDuration: number;
    currentTime: number;
    sceneCuts: number[];
    chunks: CaptionChunk[];
    chunkTimelineRanges?: Array<{ id: string; start: number; end: number }>;
    activeChunkId?: string | null;
    peaks?: Float32Array | null;
    voiceoverDuration?: number;
  }
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const targetW = Math.max(1, Math.floor(rect.width * dpr));
  const targetH = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const w = rect.width;
  const h = rect.height;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const total = Math.max(0.5, options.totalDuration);

  // Draw active caption chunk highlight bands (using effective timeline ranges when paced)
  const displayChunks = options.chunkTimelineRanges ?? options.chunks;
  for (const chunk of displayChunks) {
    const x1 = (chunk.start / total) * w;
    const x2 = (chunk.end / total) * w;
    const isActive = chunk.id === options.activeChunkId;
    ctx.fillStyle = isActive ? "rgba(245, 158, 11, 0.28)" : "rgba(255, 255, 255, 0.04)";
    ctx.fillRect(x1, 0, Math.max(1.5, x2 - x1), h);
    if (isActive) {
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(x1, h - 3, Math.max(2, x2 - x1), 3);
    }
  }

  // Draw cached PCM waveform (scaled to voiceoverDuration vs totalDuration)
  if (cachedBase) {
    const ratio =
      options.voiceoverDuration && options.voiceoverDuration > 0
        ? Math.min(1, options.voiceoverDuration / total)
        : 1;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(cachedBase, 0, 0, w * ratio, h);
    ctx.globalAlpha = 1;
  } else {
    // Minimal timeline ruler ticks when no voiceover is loaded
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    const mid = h * 0.5;
    for (let x = 0; x < w; x += 6) {
      const barH = 3 + Math.abs(Math.sin(x * 0.09)) * 7;
      ctx.fillRect(x, mid - barH * 0.5, 2, barH);
    }
  }

  // Scene cut markers
  ctx.strokeStyle = "rgba(248, 250, 252, 0.45)";
  ctx.lineWidth = 1;
  for (const cut of options.sceneCuts) {
    const x = (cut / total) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Playhead line
  const px = Math.max(0, Math.min(w, (options.currentTime / total) * w));
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, 0);
  ctx.lineTo(px, h);
  ctx.stroke();

  ctx.restore();
}
