import type { CaptionChunk, CaptionWord, Scene } from "@/types/studio";
import { clamp, formatSrtTime, formatVttTime, uid } from "./utils";

export interface PauseRegion {
  start: number;
  end: number;
  midpoint: number;
  duration: number;
}

export interface RmsEnvelope {
  windowSec: number; // 0.02s (20ms)
  values: Float32Array;
  threshold: number;
  pauses: PauseRegion[];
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

/**
 * Computes a 20 ms RMS energy envelope across an AudioBuffer and extracts real spoken pause regions.
 */
export function computeRmsEnvelope(
  buffer: AudioBuffer,
  windowSec = 0.02,
  minPauseSec = 0.14
): RmsEnvelope {
  const sr = buffer.sampleRate;
  const samplesPerWin = Math.max(1, Math.floor(sr * windowSec));
  const numWins = Math.max(1, Math.floor(buffer.length / samplesPerWin));
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const values = new Float32Array(numWins);

  let peak = 0;
  let sumAll = 0;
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
    const rms = count > 0 ? Math.sqrt(sq / count) : 0;
    values[w] = rms;
    if (rms > peak) peak = rms;
    sumAll += rms;
  }

  const mean = sumAll / numWins;
  // Adaptive silence threshold combining noise floor + dynamic range
  const threshold = clamp(Math.min(mean * 0.36, peak * 0.14), 0.008, 0.09);

  const pauses: PauseRegion[] = [];
  let inSilence = false;
  let silenceStartWin = 0;
  for (let w = 0; w < numWins; w++) {
    if (values[w] <= threshold) {
      if (!inSilence) {
        inSilence = true;
        silenceStartWin = w;
      }
    } else if (inSilence) {
      inSilence = false;
      const dur = (w - silenceStartWin) * windowSec;
      if (dur >= minPauseSec) {
        const start = silenceStartWin * windowSec;
        const end = w * windowSec;
        pauses.push({ start, end, midpoint: (start + end) * 0.5, duration: dur });
      }
    }
  }
  if (inSilence) {
    const dur = (numWins - silenceStartWin) * windowSec;
    if (dur >= minPauseSec) {
      const start = silenceStartWin * windowSec;
      const end = numWins * windowSec;
      pauses.push({ start, end, midpoint: (start + end) * 0.5, duration: dur });
    }
  }

  return { windowSec, values, threshold, pauses };
}

function snapToNearestPause(time: number, pauses: PauseRegion[], maxDelta = 0.45): number {
  let best = time;
  let bestDist = maxDelta;
  for (const p of pauses) {
    const d = Math.abs(p.midpoint - time);
    if (d < bestDist) {
      bestDist = d;
      best = p.midpoint;
    }
  }
  return best;
}

/**
 * Distributes script words across totalDuration using syllable/character weighting
 * plus punctuation pause weights. Optionally snaps chunk boundaries to 20ms RMS pauses.
 */
export function generateCaptionChunks(
  script: string,
  totalDuration: number,
  options: {
    wordsPerChunk: number;
    globalPace?: number;
    pauses?: PauseRegion[];
    preAlignedWords?: CaptionWord[];
    leadInSec?: number;
  }
): CaptionChunk[] {
  const wordsPerChunk = clamp(Math.round(options.wordsPerChunk || 3), 1, 12);
  const pace = clamp(options.globalPace || 1, 0.5, 2.0);
  const leadIn = clamp(options.leadInSec ?? 0.08, 0, 1.5);
  const effectiveDuration = Math.max(0.5, totalDuration - leadIn);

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

    const weighted = tokens.map((token) => {
      const syl = estimateSyllables(token);
      const charBonus = Math.min(token.replace(/[^a-zA-Z0-9]/g, "").length * 0.08, 1.2);
      const pause = punctuationPauseWeight(token);
      const speakWeight = Math.max(0.45, syl * 0.85 + charBonus);
      return { token, speakWeight, pauseWeight: pause, total: speakWeight + pause * 0.65 };
    });

    const totalWeight = weighted.reduce((sum, w) => sum + w.total, 0) || 1;
    const targetSpan = clamp(effectiveDuration / pace, 0.5, Math.max(0.5, totalDuration));
    let cursor = leadIn;

    for (const item of weighted) {
      const slotDur = (item.total / totalWeight) * targetSpan;
      const speakRatio = item.speakWeight / item.total;
      const wordEnd = cursor + Math.max(0.07, slotDur * speakRatio);
      words.push({
        text: item.token,
        start: Number(cursor.toFixed(3)),
        end: Number(Math.min(totalDuration, wordEnd).toFixed(3)),
      });
      cursor += slotDur;
    }
  }

  // Group words into display chunks (breaking early on strong sentence punctuation)
  const chunks: CaptionChunk[] = [];
  let current: CaptionWord[] = [];

  const flushChunk = () => {
    if (current.length === 0) return;
    let start = current[0].start;
    let end = current[current.length - 1].end;
    if (options.pauses && options.pauses.length > 0) {
      const snappedEnd = snapToNearestPause(end, options.pauses, 0.38);
      if (snappedEnd > start + 0.25 && snappedEnd <= totalDuration) {
        end = Number(snappedEnd.toFixed(3));
      }
    }
    chunks.push({
      id: uid("cap"),
      text: current.map((w) => w.text).join(" "),
      start: Number(start.toFixed(3)),
      end: Number(Math.max(start + 0.2, end).toFixed(3)),
      words: [...current],
    });
    current = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    current.push(w);
    const strongEnd = /[.!?…]$/.test(w.text);
    const reachedLimit = current.length >= wordsPerChunk;
    if (reachedLimit || (strongEnd && current.length >= Math.max(2, Math.floor(wordsPerChunk * 0.6)))) {
      flushChunk();
    }
  }
  flushChunk();

  // Guarantee non-overlapping monotonically ordered chunk ends
  for (let i = 0; i < chunks.length - 1; i++) {
    if (chunks[i].end > chunks[i + 1].start) {
      chunks[i].end = Number(Math.max(chunks[i].start + 0.12, chunks[i + 1].start - 0.02).toFixed(3));
    }
    // Re-distribute inner word timings smoothly when snapped
    const c = chunks[i];
    if (c.words.length > 0 && c.end > c.start) {
      const last = c.words[c.words.length - 1];
      if (last.end > c.end) {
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
 * Re-balances scene durations to match the audio duration and snaps cut points to 20ms RMS pauses.
 */
export function snapScenesToAudioPauses(
  scenes: Scene[],
  audioDuration: number,
  pauses: PauseRegion[]
): Scene[] {
  if (scenes.length === 0 || audioDuration <= 0) return scenes;
  const totalCurrent = scenes.reduce((sum, s) => sum + Math.max(0.5, s.duration), 0) || 1;
  const rawCuts: number[] = [];
  let acc = 0;
  for (let i = 0; i < scenes.length - 1; i++) {
    acc += (Math.max(0.5, scenes[i].duration) / totalCurrent) * audioDuration;
    const snapped = snapToNearestPause(acc, pauses, 0.85);
    const prev = rawCuts.length > 0 ? rawCuts[rawCuts.length - 1] : 0;
    rawCuts.push(clamp(snapped, prev + 1.0, audioDuration - (scenes.length - 1 - i) * 0.8));
  }

  const nextDurations: number[] = [];
  let start = 0;
  for (const cut of rawCuts) {
    nextDurations.push(Number(Math.max(0.8, cut - start).toFixed(2)));
    start = cut;
  }
  nextDurations.push(Number(Math.max(0.8, audioDuration - start).toFixed(2)));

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
