import type {
  DiagnosticSnapshot,
  GeminiResolutionResult,
} from "@/types/studio";
import { loadGeminiVault } from "./cryptoVault";

const RESOLVER_SYSTEM_PROMPT = `You are the built-in AI Troubleshooter inside ReelForge Studio, a browser-based cinematic video editor using HTML5 Canvas 2D, Web Audio API, MediaRecorder, IndexedDB, and Next.js.

Analyze the sanitized diagnostic snapshot and return ONLY valid JSON matching this schema:
{
  "rootCause": "Concise 1-2 sentence plain-English root cause explanation.",
  "summary": "Brief actionable overview.",
  "steps": ["Step 1...", "Step 2..."],
  "confidence": "high" | "medium" | "low",
  "autoFixes": [
    {
      "id": "unique_id",
      "label": "Short button label e.g. Switch export to 1080p · 30fps WebM",
      "description": "What this fix changes safely.",
      "actionType": "one of: switch_export_1080p_webm | switch_export_1080p_mp4 | lower_fps_30 | lower_bitrate | rerun_rms_sync | reset_corrupted_scene_media | clear_audio_buffer | clamp_scene_durations | disable_film_grain | mute_export_speakers"
    }
  ]
}
Never ask the user to upload private media files. Always suggest safe, reversible auto-fixes where applicable.`;

function parseResolutionJson(raw: string, modelUsed: string): GeminiResolutionResult {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as Partial<GeminiResolutionResult>;
    return {
      rootCause: parsed.rootCause || "Unable to isolate a single cause from the snapshot.",
      summary: parsed.summary || cleaned.slice(0, 280),
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      autoFixes: Array.isArray(parsed.autoFixes) ? parsed.autoFixes : [],
      confidence:
        parsed.confidence === "high" || parsed.confidence === "low" ? parsed.confidence : "medium",
      modelUsed,
    };
  } catch {
    return {
      rootCause: "Gemini returned a freeform explanation.",
      summary: raw.trim().slice(0, 600),
      steps: [],
      autoFixes: [],
      confidence: "medium",
      modelUsed,
    };
  }
}

export async function verifyGeminiApiKey(
  apiKey: string,
  model = "gemini-2.5-flash"
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/gemini/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "ping",
        apiKey,
        model,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || "API key verification failed." };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function resolveDiagnosticWithGemini(
  snapshot: DiagnosticSnapshot,
  preferredModel?: string
): Promise<GeminiResolutionResult> {
  const vault = await loadGeminiVault();
  const model = preferredModel || vault?.model || "gemini-2.5-flash";

  const res = await fetch("/api/gemini/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "diagnose",
      model,
      apiKey: vault?.mode === "byo_key" ? vault.apiKey : undefined,
      oauthToken: vault?.mode === "oauth" ? vault.oauthToken : undefined,
      systemPrompt: RESOLVER_SYSTEM_PROMPT,
      snapshot,
    }),
  });

  const data = (await res.json()) as {
    text?: string;
    modelUsed?: string;
    error?: string;
  };
  if (!res.ok || !data.text) {
    throw new Error(data.error || "Gemini resolver request failed.");
  }

  return parseResolutionJson(data.text, data.modelUsed || model);
}

export async function askGeminiCopilot(
  question: string,
  context: {
    aspectRatio: string;
    sceneCount: number;
    totalDuration: number;
    hasVoiceover: boolean;
    captionStyle: string;
  },
  preferredModel?: string
): Promise<string> {
  const vault = await loadGeminiVault();
  const model = preferredModel || vault?.model || "gemini-2.5-flash";

  const res = await fetch("/api/gemini/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "copilot",
      model,
      apiKey: vault?.mode === "byo_key" ? vault.apiKey : undefined,
      oauthToken: vault?.mode === "oauth" ? vault.oauthToken : undefined,
      question,
      context,
    }),
  });

  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok || !data.text) {
    throw new Error(data.error || "Gemini Copilot request failed.");
  }
  return data.text;
}
