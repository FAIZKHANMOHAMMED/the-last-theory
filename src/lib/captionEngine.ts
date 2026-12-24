import type { CaptionChunk, CaptionWord, Scene } from "@/types/studio";
import { clamp, formatSrtTime, formatVttTime, uid } from "./utils";

export interface PauseRegion {
  start: number;
  end: number;
  midpoint: number;
  duration: number;
}

export interface SpeechSegment {
  start: number;
  end: number;
  duration: number;
}

export interface RmsEnvelope {
  windowSec: number; // 0.02s (20ms)
  values: Float32Array;
  threshold: number;
  speechStart: number;
  speechEnd: number;
  pauses: PauseRegion[];
  speechSegments: SpeechSegment[];
}

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return 1;
  if (clean.length <= 3) return 1;
  const stripped = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const matches = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

function punctuationPauseWeight(token: string): number {
  if (/\.{3}$|…$/.test(token)) return 2.2;
  if (/[.!?]$/.test(token)) return 1.85;
  if (/[;:—–]$/.test(token)) return 1.15;
  if (/[,]$/.test(token)) return 0.7;
  return 0;
}

function percentile(sorted: Float32Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp(Math.floor((sorted.length - 1) * p), 0, sorted.length - 1);
  return sorted[idx];
}

/**
 * Computes a 20 ms RMS energy envelope across an AudioBuffer using a percentile-based
 * adaptive silence threshold, extracts denoised pause regions, speech onset/tail bounds,
 * and contiguous active speech segments for zero-drift caption mapping.
 */
export function computeRmsEnvelope(
  buffer: AudioBuffer,
  windowSec = 0.02,
  minPauseSec = 0.14
): RmsEnvelope {
  const sr = buffer.sampleRate;
  const totalDur = buffer.duration;
  const samplesPerWin = Math.max(1, Math.floor(sr * windowSec));
  const numWins = Math.max(1, Math.floor(buffer.length / samplesPerWin));
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const values = new Float32Array(numWins);

  for (let w = 0; w < numWins; w++) {
    const start = w * samplesPerWin;
    const end = Math.min(buffer.length, start + samplesPerWin);
    let sq = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    let count = 0;
    for (let i = start; i < end; i += step) {
      const sample = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      sq += sample * sample;
      count++;
    }
    values[w] = count > 0 ? Math.sqrt(sq / count) : 0;
  }

  // Robust adaptive threshold from 15th-percentile noise floor + 90th-percentile speech level
  const sorted = Float32Array.from(values).sort();
  const noiseFloor = percentile(sorted, 0.15);
  const speechLevel = percentile(sorted, 0.9);
  const dynamic = Math.max(0, speechLevel - noiseFloor);
  const threshold = clamp(
    dynamic > 0.005 ? noiseFloor + dynamic * 0.18 : noiseFloor * 1.5,
    0.008,
    0.095
  );

  // Build raw active speech mask and bridge micro noise blips (<= 60ms) inside silence
  const isActive = new Uint8Array(numWins);
  for (let w = 0; w < numWins; w++) {
    isActive[w] = values[w] > threshold ? 1 : 0;
  }

  const maxBlipWins = Math.max(1, Math.round(0.06 / windowSec));
  let runStart = -1;
  for (let w = 0; w < numWins; w++) {
    if (isActive[w] === 1) {
      if (runStart === -1) runStart = w;
    } else if (runStart !== -1) {
      const runLen = w - runStart;
      if (runLen <= maxBlipWins) {
        const leftSilent = runStart === 0 || isActive[runStart - 1] === 0;
        if (leftSilent) {
          for (let k = runStart; k < w; k++) isActive[k] = 0;
        }
      }
      runStart = -1;
    }
  }

  const pauses: PauseRegion[] = [];
  const speechSegments: SpeechSegment[] = [];
  let inSilence = isActive[0] === 0;
  let segStartWin = 0;

  for (let w = 1; w < numWins; w++) {
    const silentNow = isActive[w] === 0;
    if (silentNow !== inSilence) {
      const start = segStartWin * windowSec;
      const end = w * windowSec;
      const dur = end - start;
      if (inSilence) {
        if (dur >= minPauseSec) {
          pauses.push({ start, end, midpoint: (start + end) * 0.5, duration: dur });
        }
      } else if (dur > 0.02) {
        speechSegments.push({ start, end, duration: dur });
      }
      inSilence = silentNow;
      segStartWin = w;
    }
  }

  // Flush final region
  {
    const start = segStartWin * windowSec;
    const end = Math.min(totalDur, numWins * windowSec);
    const dur = Math.max(0, end - start);
    if (inSilence) {
      if (dur >= minPauseSec) {
        pauses.push({ start, end, midpoint: (start + end) * 0.5, duration: dur });
      }
    } else if (dur > 0.02) {
      speechSegments.push({ start, end, duration: dur });
    }
  }

  // Merge adjacent speech segments separated only by tiny gaps (< minPauseSec)
  const mergedSegments: SpeechSegment[] = [];
  for (const seg of speechSegments) {
    const prev = mergedSegments[mergedSegments.length - 1];
    if (prev && seg.start - prev.end < minPauseSec) {
      prev.end = seg.end;
      prev.duration = prev.end - prev.start;
    } else {
      mergedSegments.push({ ...seg });
    }
  }

  const speechStart =
    mergedSegments.length > 0 ? Math.max(0, mergedSegments[0].start - 0.02) : 0.06;
  const speechEnd =
    mergedSegments.length > 0
      ? Math.min(totalDur, mergedSegments[mergedSegments.length - 1].end + 0.03)
      : totalDur;

  return {
    windowSec,
    values,
    threshold,
    speechStart,
    speechEnd,
    pauses,
    speechSegments: mergedSegments,
  };
}

/**
 * Finds the best nearby pause weighted by proximity AND pause duration so longer
 * natural sentence breaks beat tiny micro-breaths.
 */
function snapToBestPause(time: number, pauses: PauseRegion[], maxDelta = 0.45): number {
  let best = time;
  let bestScore = -Infinity;
  for (const p of pauses) {
    const d = Math.abs(p.midpoint - time);
    if (d > maxDelta) continue;
    // Higher duration bonus, strong distance penalty
    const score = Math.min(p.duration, 0.8) * 0.55 - d;
    if (score > bestScore) {
      bestScore = score;
      best = p.midpoint;
    }
  }
  return best;
}

/**
 * Maps a normalized active-speech offset [0, activeTotal] onto an actual AudioBuffer timestamp,
 * skipping silent pauses between spoken segments.
 */
function mapActiveSpeechTime(
  activeTime: number,
  segments: SpeechSegment[],
  fallbackStart: number,
  fallbackSpan: number,
  totalActive: number
): number {
  if (segments.length === 0 || totalActive <= 0.05) {
    return fallbackStart + clamp(activeTime, 0, fallbackSpan);
  }
  let remaining = clamp(activeTime, 0, totalActive);
  for (const seg of segments) {
    if (remaining <= seg.duration + 1e-6) {
      return seg.start + remaining;
    }
    remaining -= seg.duration;
  }
  return segments[segments.length - 1].end;
}

/**
 * Distributes script words across totalDuration using syllable/character weighting
 * plus punctuation pause weights. When active speechSegments are provided, words are
 * mapped exclusively onto real spoken audio islands (skipping dead air/pauses!).
 */
export function generateCaptionChunks(
  script: string,
  totalDuration: number,
  options: {
    wordsPerChunk: number;
    globalPace?: number;
    pauses?: PauseRegion[];
    speechSegments?: SpeechSegment[];
    speechStart?: number;
    speechEnd?: number;
    preAlignedWords?: CaptionWord[];
    leadInSec?: number;
  }
): CaptionChunk[] {
  const wordsPerChunk = clamp(Math.round(options.wordsPerChunk || 3), 1, 12);
  const pace = clamp(options.globalPace || 1, 0.5, 2.0);
  const leadIn = clamp(options.leadInSec ?? options.speechStart ?? 0.08, 0, 2.0);
  const tailEnd = clamp(options.speechEnd ?? totalDuration, leadIn + 0.5, totalDuration);
  const effectiveSpan = Math.max(0.5, tailEnd - leadIn);

  let words: CaptionWord[] = [];

  if (options.preAlignedWords && options.preAlignedWords.length > 0) {
    words = options.preAlignedWords.map((w) => ({
      text: w.text,
      start: Math.max(0, w.start / pace),
      end: Math.max(0.05, w.end / pace),
    }));
  } else {
    const tokens = script
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
    if (tokens.length === 0) return [];

    const segments = options.speechSegments?.filter((s) => s.duration > 0.04) ?? [];
    const hasSegments = segments.length > 0;
    const totalActive = hasSegments
      ? segments.reduce((sum, s) => sum + s.duration, 0)
      : effectiveSpan;

    const weighted = tokens.map((token) => {
      const syl = estimateSyllables(token);
      const charBonus = Math.min(token.replace(/[^a-zA-Z0-9]/g, "").length * 0.08, 1.2);
      // When mapping onto real speech segments, pauses are already skipped by the audio itself,
      // so punctuation gets a gentler breath weight instead of inflating silence gaps twice.
      const pause = punctuationPauseWeight(token) * (hasSegments ? 0.22 : 0.65);
      const speakWeight = Math.max(0.45, syl * 0.85 + charBonus);
      return { token, speakWeight, total: speakWeight + pause };
    });

    const totalWeight = weighted.reduce((sum, w) => sum + w.total, 0) || 1;
    const targetSpan = clamp(totalActive / pace, 0.5, Math.max(0.5, totalActive));
    let activeCursor = 0;

    for (const item of weighted) {
      const slotDur = (item.total / totalWeight) * targetSpan;
      const speakRatio = item.speakWeight / item.total;
      const wStart = mapActiveSpeechTime(activeCursor, segments, leadIn, effectiveSpan, totalActive);
      const wEndRaw = mapActiveSpeechTime(
        activeCursor + Math.max(0.06, slotDur * speakRatio),
        segments,
        leadIn,
        effectiveSpan,
        totalActive
      );
      const wEnd = Math.min(totalDuration, Math.max(wStart + 0.06, wEndRaw));
      words.push({
        text: item.token,
        start: Number(wStart.toFixed(3)),
        end: Number(wEnd.toFixed(3)),
      });
      activeCursor += slotDur;
    }
  }

  // Group words into display chunks (breaking early on strong punctuation or natural pauses)
  const chunks: CaptionChunk[] = [];
  let current: CaptionWord[] = [];

  const flushChunk = () => {
    if (current.length === 0) return;
    const start = current[0].start;
    let end = current[current.length - 1].end;
    if (options.pauses && options.pauses.length > 0) {
      const snappedEnd = snapToBestPause(end, options.pauses, 0.36);
      if (snappedEnd > start + 0.22 && snappedEnd <= totalDuration) {
        end = Number(snappedEnd.toFixed(3));
      }
    }
    chunks.push({
      id: uid("cap"),
      text: current.map((w) => w.text).join(" "),
      start: Number(start.toFixed(3)),
      end: Number(Math.max(start + 0.18, end).toFixed(3)),
      words: [...current],
    });
    current = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    // If there is a significant spoken gap between previous word and this word, break chunk cleanly
    if (current.length >= 2 && w.start - current[current.length - 1].end >= 0.26) {
      flushChunk();
    }
    current.push(w);
    const strongEnd = /[.!?…]$/.test(w.text);
    const reachedLimit = current.length >= wordsPerChunk;
    if (
      reachedLimit ||
      (strongEnd && current.length >= Math.max(2, Math.floor(wordsPerChunk * 0.6)))
    ) {
      flushChunk();
    }
  }
  flushChunk();

  // Guarantee non-overlapping monotonically ordered chunk ends and inner word bounds (including last chunk)
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    c.start = clamp(c.start, 0, Math.max(0, totalDuration - 0.12));
    c.end = clamp(c.end, c.start + 0.12, totalDuration);

    if (i < chunks.length - 1 && c.end > chunks[i + 1].start) {
      c.end = Number(Math.max(c.start + 0.12, chunks[i + 1].start - 0.02).toFixed(3));
    }

    if (c.words.length > 0 && c.end > c.start) {
      const last = c.words[c.words.length - 1];
      const first = c.words[0];
      if (first.start < c.start || last.end > c.end) {
        const span = c.end - c.start;
        const per = span / c.words.length;
        c.words = c.words.map((wd, idx) => ({
          ...wd,
          start: Number((c.start + idx * per).toFixed(3)),
          end: Number((c.start + (idx + 1) * per).toFixed(3)),
        }));
      }
    }
  }

  return chunks;
}

/**
 * Re-balances scene durations to match the paced audio duration and snaps cut points
 * to the strongest nearby 20ms RMS pauses.
 */
export function snapScenesToAudioPauses(
  scenes: Scene[],
  audioDuration: number,
  pauses: PauseRegion[],
  paceOptions?: {
    globalMasterSpeed?: number;
    globalAudioSpeed?: number;
  }
): Scene[] {
  if (scenes.length === 0 || audioDuration <= 0) return scenes;

  const master = clamp(paceOptions?.globalMasterSpeed ?? 1, 0.25, 4);
  const gAud = clamp(paceOptions?.globalAudioSpeed ?? 1, 0.5, 2.0);
  const totalCurrent = scenes.reduce((sum, s) => sum + Math.max(0.5, s.duration), 0) || 1;

  // Map proportional scene boundaries into audio buffer seconds, snap to strongest pause,
  // then convert back to base scene.duration factoring audioSpeed, audioDelay, and global pace.
  const rawCuts: number[] = [];
  let acc = 0;
  for (let i = 0; i < scenes.length - 1; i++) {
    acc += (Math.max(0.5, scenes[i].duration) / totalCurrent) * audioDuration;
    const snapped = snapToBestPause(acc, pauses, 0.9);
    const prev = rawCuts.length > 0 ? rawCuts[rawCuts.length - 1] : 0;
    rawCuts.push(clamp(snapped, prev + 0.9, audioDuration - (scenes.length - 1 - i) * 0.75));
  }

  const nextDurations: number[] = [];
  let start = 0;
  for (let i = 0; i < scenes.length; i++) {
    const end = i < rawCuts.length ? rawCuts[i] : audioDuration;
    const bufferSpan = Math.max(0.5, end - start);
    const scene = scenes[i];
    const effAudRate = clamp((scene.audioSpeed || 1) * gAud * master, 0.25, 4.0);
    const effDelay = clamp(scene.audioDelay || 0, 0, 2.5) / master;
    const effSceneDur = effDelay + bufferSpan / effAudRate;
    const baseDur = clamp(effSceneDur * master, 0.8, 30);
    nextDurations.push(Number(baseDur.toFixed(2)));
    start = end;
  }

  return scenes.map((s, idx) => ({ ...s, duration: nextDurations[idx] ?? s.duration }));
}

export function rebuildChunkWords(chunk: CaptionChunk): CaptionChunk {
  const tokens = chunk.text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (tokens.length === 0) return { ...chunk, words: [] };
  const span = Math.max(0.15, chunk.end - chunk.start);
  const weights = tokens.map((t) => Math.max(0.5, estimateSyllables(t)));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = chunk.start;
  const words: CaptionWord[] = tokens.map((text, idx) => {
    const dur = (weights[idx] / total) * span;
    const w = {
      text,
      start: Number(cursor.toFixed(3)),
      end: Number(Math.min(chunk.end, cursor + dur).toFixed(3)),
    };
    cursor += dur;
    return w;
  });
  return { ...chunk, words };
}

export function exportChunksToSrt(chunks: CaptionChunk[], uppercase = false): string {
  return chunks
    .map((chunk, idx) => {
      const text = uppercase ? chunk.text.toUpperCase() : chunk.text;
      return `${idx + 1}\n${formatSrtTime(chunk.start)} --> ${formatSrtTime(chunk.end)}\n${text}\n`;
    })
    .join("\n");
}

export function exportChunksToVtt(chunks: CaptionChunk[], uppercase = false): string {
  const body = chunks
    .map((chunk) => {
      const text = uppercase ? chunk.text.toUpperCase() : chunk.text;
      return `${formatVttTime(chunk.start)} --> ${formatVttTime(chunk.end)}\n${text}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${body}`;
}
