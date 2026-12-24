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
  framesRendered: number;
  sizeBytes: number;
}

type RequestFrameTrack = MediaStreamTrack & {
  requestFrame?: () => void;
};

/**
 * Hardware-locked, FPS-paced MediaRecorder export pipeline.
 * - Pre-warms image/video clips before frame 0 so exports don't stall or flash fallbacks.
 * - Paces Canvas 2D compositing strictly to target FPS using captureStream(0) + requestFrame()
 *   when supported (eliminates 2x-4x wasted renders on 60/120/144Hz monitors).
 * - Sets explicit 192 kbps audio bitrate and throttles React progress updates.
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
  const frameIntervalSec = 1 / Math.max(1, fps);

  // Pre-warm images and seek video clips to trimStart before creating encoder stream
  await compositor.prepareForExport(project);

  if (options.abortSignal?.aborted) {
    throw new Error("Export cancelled by user.");
  }

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = width;
  exportCanvas.height = height;

  const chosenMime = selectBestRecorderMime(project.exportSettings.preferFormat);
  const usedFallback =
    project.exportSettings.preferFormat === "mp4" && !chosenMime.startsWith("video/mp4");
  if (usedFallback) {
    options.onFallbackNotice?.(chosenMime || "video/webm");
  }

  // Prefer manual frame push (captureStream(0)) so exactly 1 frame is encoded per rendered frame
  let manualFramePush = false;
  let canvasStream: MediaStream;
  try {
    canvasStream = exportCanvas.captureStream(0);
    const vTrack = canvasStream.getVideoTracks()[0] as RequestFrameTrack | undefined;
    if (vTrack && typeof vTrack.requestFrame === "function") {
      manualFramePush = true;
    } else {
      canvasStream.getTracks().forEach((tr) => tr.stop());
      canvasStream = exportCanvas.captureStream(fps);
    }
  } catch {
    canvasStream = exportCanvas.captureStream(fps);
  }

  const videoTrack = canvasStream.getVideoTracks()[0] as RequestFrameTrack | undefined;
  const audioStream = audioEngine.getAudioStream();
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const videoBitsPerSecond = Math.max(2, project.exportSettings.bitrateMbps) * 1_000_000;
  const audioBitsPerSecond = 192_000;

  let recorder: MediaRecorder;
  try {
    const recOpts: MediaRecorderOptions = {
      videoBitsPerSecond,
      audioBitsPerSecond,
      ...(chosenMime ? { mimeType: chosenMime } : {}),
    };
    recorder = new MediaRecorder(combinedStream, recOpts);
  } catch {
    try {
      recorder = chosenMime
        ? new MediaRecorder(combinedStream, { mimeType: chosenMime, videoBitsPerSecond })
        : new MediaRecorder(combinedStream, { videoBitsPerSecond });
    } catch {
      recorder = new MediaRecorder(combinedStream);
    }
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
  // Larger 1000ms timeslice reduces chunk allocations & GC overhead during long exports
  recorder.start(1000);
  if (manualFramePush) videoTrack?.requestFrame?.();

  let framesRendered = 1;
  let lastProgressPct = 0;
  let nextFrameAtSec = frameIntervalSec;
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

        if (t >= totalDuration) {
          // Ensure final frame is rendered cleanly at exact end
          compositor.renderFrame(exportCanvas, project, totalDuration, {
            isPlaying: true,
            includeSafeZone: false,
            forExport: true,
          });
          if (manualFramePush) videoTrack?.requestFrame?.();
          framesRendered++;
          cancelAnimationFrame(rafId);
          resolve();
          return;
        }

        // Only composite & push a frame when the target FPS slot is reached
        if (t >= nextFrameAtSec - 0.002) {
          compositor.renderFrame(exportCanvas, project, t, {
            isPlaying: true,
            includeSafeZone: false,
            forExport: true,
          });
          if (manualFramePush) videoTrack?.requestFrame?.();
          framesRendered++;
          nextFrameAtSec = Math.max(nextFrameAtSec + frameIntervalSec, t + frameIntervalSec * 0.5);

          // Throttle React progress callbacks to integer percent changes only
          const pct = Math.min(99, Math.round((t / Math.max(0.1, totalDuration)) * 100));
          if (pct !== lastProgressPct) {
            lastProgressPct = pct;
            options.onProgress(pct);
          }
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
  // Release offscreen 1080p/4K GPU/RAM buffers immediately after encoding completes
  exportCanvas.width = 0;
  exportCanvas.height = 0;

  options.onProgress(100);

  const actualMime = blob.type || recorder.mimeType || chosenMime || "video/webm";
  const ext = actualMime.includes("mp4") ? "mp4" : "webm";
  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "the-last-theory-export";
  const ratioSlug = project.aspectRatio.replace(":", "x");
  const fileName = `${slug}_${ratioSlug}_${project.exportSettings.resolution}.${ext}`;

  downloadBlob(blob, fileName);

  return {
    blob,
    mimeType: actualMime,
    fileName,
    usedFallback,
    framesRendered,
    sizeBytes: blob.size,
  };
}
