import { getOutputDimensions } from "@/lib/constants";
import { selectBestRecorderMime } from "@/lib/diagnostics";
import { downloadBlob, getTotalTimelineDuration } from "@/lib/utils";
import type { ReelForgeProject } from "@/types/studio";
import { audioEngine } from "./audioEngine";
import type { ReelForgeCompositor } from "./compositor";

export interface ExportJobResult {
  blob: Blob;
  mimeType: string;
  fileName: string;
  usedFallback: boolean;
}

/**
 * Hardware-locked real-time MediaRecorder export pipeline.
 * Captures the canvas stream + Web Audio MediaStreamDestination (preferring MP4 H.264/AAC
 * with automatic WebM VP9/Opus fallback).
 */
export async function exportProjectVideo(
  project: ReelForgeProject,
  compositor: ReelForgeCompositor,
  options: {
    onProgress: (pct: number) => void;
    onFallbackNotice?: (chosenMime: string) => void;
    abortSignal?: AbortSignal;
  }
): Promise<ExportJobResult> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder API is not supported in this browser.");
  }

  const { width, height } = getOutputDimensions(
    project.aspectRatio,
    project.exportSettings.resolution
  );
  const fps = project.exportSettings.fps;
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = width;
  exportCanvas.height = height;

  const chosenMime = selectBestRecorderMime(project.exportSettings.preferFormat);
  const usedFallback =
    project.exportSettings.preferFormat === "mp4" && !chosenMime.startsWith("video/mp4");
  if (usedFallback) {
    options.onFallbackNotice?.(chosenMime || "video/webm");
  }

  const canvasStream = exportCanvas.captureStream(fps);
  const audioStream = audioEngine.getAudioStream();
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const bitrateBps = Math.max(2, project.exportSettings.bitrateMbps) * 1_000_000;
  let recorder: MediaRecorder;
  try {
    recorder = chosenMime
      ? new MediaRecorder(combinedStream, { mimeType: chosenMime, videoBitsPerSecond: bitrateBps })
      : new MediaRecorder(combinedStream, { videoBitsPerSecond: bitrateBps });
  } catch {
    // Secondary fallback without explicit mimeType
    recorder = new MediaRecorder(combinedStream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const totalDuration = getTotalTimelineDuration(
    project.scenes,
    project.globalMasterSpeed,
    project.exportSettings.finaleEnabled,
    project.exportSettings.finaleDuration
  );

  // Mute speakers during export if user enabled the toggle
  if (project.exportSettings.muteDuringExport) {
    audioEngine.setSpeakerMuted(true);
  }

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || chosenMime || "video/webm" }));
    };
    recorder.onerror = (event) => {
      const errEvent = event as Event & { error?: Error };
      reject(errEvent.error ?? new Error("MediaRecorder encoding failure"));
    };
  });

  // Render first frame before starting recorder so there is zero black lead-in frame
  compositor.renderFrame(exportCanvas, project, 0, {
    isPlaying: true,
    includeSafeZone: false,
    forExport: true,
  });

  audioEngine.start(project, 0);
  recorder.start(250);

  let rafId = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (options.abortSignal?.aborted) {
          cancelAnimationFrame(rafId);
          reject(new Error("Export cancelled by user."));
          return;
        }
        const t = audioEngine.getCurrentTime();
        audioEngine.tick(project, t);
        compositor.renderFrame(exportCanvas, project, t, {
          isPlaying: true,
          includeSafeZone: false,
          forExport: true,
        });
        const pct = Math.min(99, Math.round((t / Math.max(0.1, totalDuration)) * 100));
        options.onProgress(pct);

        if (t >= totalDuration) {
          cancelAnimationFrame(rafId);
          resolve();
          return;
        }
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    });
  } finally {
    audioEngine.pause();
    audioEngine.setSpeakerMuted(false);
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    canvasStream.getTracks().forEach((tr) => tr.stop());
  }

  const blob = await stopPromise;
  options.onProgress(100);

  const actualMime = blob.type || recorder.mimeType || chosenMime || "video/webm";
  const ext = actualMime.includes("mp4") ? "mp4" : "webm";
  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "reelforge-export";
  const ratioSlug = project.aspectRatio.replace(":", "x");
  const fileName = `${slug}_${ratioSlug}_${project.exportSettings.resolution}.${ext}`;

  downloadBlob(blob, fileName);

  return {
    blob,
    mimeType: actualMime,
    fileName,
    usedFallback,
  };
}
