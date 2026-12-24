import type {
  DiagnosticEvent,
  DiagnosticSnapshot,
  ReelForgeProject,
} from "@/types/studio";
import { getTotalTimelineDuration, uid } from "./utils";

const CANDIDATE_MIME_TYPES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1.4d002a,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

export function detectCodecSupport(): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { mediaRecorderAvailable: false };
  }
  result.mediaRecorderAvailable = true;
  for (const mime of CANDIDATE_MIME_TYPES) {
    try {
      result[mime] = MediaRecorder.isTypeSupported(mime);
    } catch {
      result[mime] = false;
    }
  }
  return result;
}

export function selectBestRecorderMime(preferFormat: "mp4" | "webm"): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const mp4Candidates = [
    "video/mp4;codecs=avc1.4d002a,mp4a.40.2",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
  ];
  const webmCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const order =
    preferFormat === "mp4"
      ? [...mp4Candidates, ...webmCandidates]
      : [...webmCandidates, ...mp4Candidates];

  for (const mime of order) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // continue
    }
  }
  return "";
}

export function createDiagnosticEvent(
  source: DiagnosticEvent["source"],
  severity: DiagnosticEvent["severity"],
  message: string,
  error?: unknown,
  sceneId?: string
): DiagnosticEvent {
  const stack =
    error instanceof Error
      ? error.stack?.split("\n").slice(0, 8).join("\n")
      : undefined;
  return {
    id: uid("diag"),
    timestamp: Date.now(),
    severity,
    source,
    message: sanitizeMessage(message),
    stack: stack ? sanitizeMessage(stack) : undefined,
    sceneId,
  };
}

function sanitizeMessage(text: string): string {
  // Strip potential API keys or bearer tokens from logs before sending to Gemini
  return text
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
}

export function buildDiagnosticSnapshot(
  event: DiagnosticEvent,
  project: ReelForgeProject,
  recentEvents: DiagnosticEvent[]
): DiagnosticSnapshot {
  return {
    error: event,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
    codecSupport: detectCodecSupport(),
    project: {
      id: project.id,
      aspectRatio: project.aspectRatio,
      resolution: project.exportSettings.resolution,
      fps: project.exportSettings.fps,
      bitrateMbps: project.exportSettings.bitrateMbps,
      preferFormat: project.exportSettings.preferFormat,
      sceneCount: project.scenes.length,
      totalDuration: Number(
        getTotalTimelineDuration(
          project.scenes,
          project.globalMasterSpeed,
          project.exportSettings.finaleEnabled,
          project.exportSettings.finaleDuration
        ).toFixed(2)
      ),
      hasVoiceover: project.voiceover.duration > 0,
      voiceoverDuration: Number((project.voiceover.duration || 0).toFixed(2)),
      voiceoverSampleRate: project.voiceover.sampleRate,
      videoClipCount: project.scenes.filter((s) => s.media.type === "video").length,
      captionChunkCount: project.captions.chunks.length,
    },
    recentEvents: recentEvents.slice(0, 6),
  };
}

export function installGlobalErrorInterceptor(
  onCapture: (event: DiagnosticEvent) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleError = (e: ErrorEvent) => {
    // Ignore noisy cross-origin script errors without detail
    if (e.message === "Script error.") return;
    onCapture(
      createDiagnosticEvent("runtime", "error", e.message || "Unhandled runtime error", e.error)
    );
  };

  const handleRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason;
    let message = "Unhandled promise rejection";
    if (reason instanceof Error) {
      message = reason.message;
    } else if (typeof Event !== "undefined" && reason instanceof Event) {
      const target = reason.target as HTMLElement | null;
      const tag = target && "tagName" in target ? target.tagName.toLowerCase() : "resource";
      message = `Async ${reason.type || "error"} event on <${tag}> (often a blocked font, codec, or browser extension).`;
      e.preventDefault();
      onCapture(createDiagnosticEvent("runtime", "warning", message));
      return;
    } else if (reason) {
      message = String(reason);
    }
    onCapture(createDiagnosticEvent("runtime", "error", message, reason));
  };

  window.addEventListener("error", handleError);
  window.addEventListener("unhandledrejection", handleRejection);

  return () => {
    window.removeEventListener("error", handleError);
    window.removeEventListener("unhandledrejection", handleRejection);
  };
}
