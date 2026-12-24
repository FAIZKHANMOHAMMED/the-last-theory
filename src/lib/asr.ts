import type { CaptionWord } from "@/types/studio";

export interface ASRAlignmentResult {
  provider: "cloud_asr" | "local_fallback";
  words: CaptionWord[];
  duration: number;
  confidence?: number;
}

/**
 * Modular ASR / Forced-Alignment interface.
 * Calls `/api/asr/align` when configured with a cloud Whisper/forced-alignment backend,
 * and gracefully returns null so the caller uses the built-in 20ms RMS + syllable mapper.
 */
export async function alignWithASR(
  audioBlob: Blob | null,
  script: string
): Promise<ASRAlignmentResult | null> {
  if (!audioBlob || !script.trim()) return null;
  try {
    const form = new FormData();
    form.append("audio", audioBlob, "voiceover.wav");
    form.append("script", script);
    const res = await fetch("/api/asr/align", {
      method: "POST",
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      configured?: boolean;
      words?: CaptionWord[];
      duration?: number;
      confidence?: number;
    };
    if (!data.configured || !Array.isArray(data.words) || data.words.length === 0) {
      return null;
    }
    return {
      provider: "cloud_asr",
      words: data.words,
      duration: data.duration ?? data.words[data.words.length - 1].end,
      confidence: data.confidence,
    };
  } catch {
    return null;
  }
}
