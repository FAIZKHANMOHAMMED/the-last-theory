"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { audioEngine } from "@/engine/audioEngine";
import { ReelForgeCompositor } from "@/engine/compositor";
import { exportProjectVideo } from "@/engine/exportPipeline";
import { alignWithASR } from "@/lib/asr";
import { loadGeminiVault, maskApiKey, saveGeminiVault } from "@/lib/cryptoVault";
import { createDiagnosticEvent, installGlobalErrorInterceptor } from "@/lib/diagnostics";
import {
  getLastActiveProjectId,
  loadAssetBlob,
  loadProjectFromDb,
  saveAssetBlob,
  saveProjectToDb,
} from "@/lib/idb";
import { importProjectFile } from "@/lib/projectIO";
import { formatBytes, getTotalTimelineDuration, uid } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import type { AutoFixAction, ReelForgeProject } from "@/types/studio";
import { TopBar } from "./TopBar";
import { PreviewStage } from "./PreviewStage";
import { InspectorPanel } from "./InspectorPanel";
import { ProjectsModal } from "./modals/ProjectsModal";
import { GeminiAccountModal } from "./modals/GeminiAccountModal";
import { MissingMediaModal } from "./modals/MissingMediaModal";
import { GeminiTroubleshooterDrawer } from "./GeminiTroubleshooterDrawer";
import { ToastStack } from "./ToastStack";

export function StudioShell() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const compositorRef = useRef<ReelForgeCompositor | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHydratedRef = useRef(false);

  const [isExporting, setIsExporting] = useState(false);

  const project = useStudioStore((s) => s.project);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const currentTime = useStudioStore((s) => s.currentTime);
  const hydrateProject = useStudioStore((s) => s.hydrateProject);
  const setPlaying = useStudioStore((s) => s.setPlaying);
  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setActiveIds = useStudioStore((s) => s.setActiveIds);
  const setStatus = useStudioStore((s) => s.setStatus);
  const setVoiceoverMeta = useStudioStore((s) => s.setVoiceoverMeta);
  const setDetectedPauseCount = useStudioStore((s) => s.setDetectedPauseCount);
  const regenerateCaptions = useStudioStore((s) => s.regenerateCaptions);
  const updateSceneMedia = useStudioStore((s) => s.updateSceneMedia);
  const updateSceneVideo = useStudioStore((s) => s.updateSceneVideo);
  const setMissingMediaRefs = useStudioStore((s) => s.setMissingMediaRefs);
  const setGeminiConnection = useStudioStore((s) => s.setGeminiConnection);
  const recordDiagnostic = useStudioStore((s) => s.recordDiagnostic);
  const pushToast = useStudioStore((s) => s.pushToast);

  // Rehydrate media Blob URLs & voiceover AudioBuffer from IndexedDB for a loaded project
  const rehydrateProjectAssets = useCallback(async (proj: ReelForgeProject) => {
    for (const scene of proj.scenes) {
      if (scene.media.type !== "procedural" && scene.media.assetId && !scene.media.objectUrl) {
        const blob = await loadAssetBlob(scene.media.assetId);
        if (blob) {
          const url = URL.createObjectURL(blob);
          updateSceneMedia(scene.id, { objectUrl: url, missingOnImport: false });
        }
      }
    }
    if (proj.voiceover.assetId) {
      const blob = await loadAssetBlob(proj.voiceover.assetId);
      if (blob) {
        try {
          const arr = await blob.arrayBuffer();
          const { buffer, rms } = await audioEngine.decodeVoiceover(arr);
          setDetectedPauseCount(rms.pauses.length);
          setVoiceoverMeta({
            duration: buffer.duration,
            sampleRate: buffer.sampleRate,
            channels: buffer.numberOfChannels,
            missingOnImport: false,
          });
        } catch (err) {
          recordDiagnostic(
            createDiagnosticEvent(
              "audio_decode",
              "error",
              "Failed to re-decode saved voiceover audio buffer.",
              err
            )
          );
        }
      }
    }
  }, [recordDiagnostic, setDetectedPauseCount, setVoiceoverMeta, updateSceneMedia]);

  // 1. Initial bootstrap: compositor, global error interceptor, IndexedDB restore, Gemini vault restore
  useEffect(() => {
    compositorRef.current = new ReelForgeCompositor({
      onMediaError: (sceneId, message) => {
        recordDiagnostic(
          createDiagnosticEvent("video_codec", "error", message, undefined, sceneId)
        );
      },
    });

    const uninstallErrors = installGlobalErrorInterceptor((event) => {
      recordDiagnostic(event, true);
    });

    const bootstrap = async () => {
      // Check OAuth hash token handoff (supports both server redirect #gemini_access_token= and direct browser OAuth #access_token=)
      if (
        typeof window !== "undefined" &&
        (window.location.hash.includes("gemini_access_token=") ||
          window.location.hash.includes("access_token="))
      ) {
        const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const token = params.get("gemini_access_token") || params.get("access_token");
        let email = params.get("gemini_email") || undefined;
        if (token) {
          if (!email) {
            try {
              const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (userRes.ok) {
                const info = (await userRes.json()) as { email?: string };
                email = info.email;
              }
            } catch {
              // non-fatal
            }
          }
          await saveGeminiVault(
            { oauthToken: token, accountEmail: email, model: "gemini-2.5-flash", mode: "oauth", savedAt: Date.now() },
            false
          );
          setGeminiConnection({
            connected: true,
            mode: "oauth",
            model: "gemini-2.5-flash",
            accountEmail: email,
            lastVerifiedAt: Date.now(),
          });
          window.history.replaceState(null, "", window.location.pathname);
          pushToast({
            kind: "success",
            title: "Google Account Connected",
            message: email ? `Signed in as ${email}` : "Gemini AI session is ready.",
          });
        }
      } else {
        const vault = await loadGeminiVault();
        if (vault) {
          setGeminiConnection({
            connected: true,
            mode: vault.mode,
            model: vault.model,
            accountEmail: vault.accountEmail,
            maskedKey: vault.apiKey ? maskApiKey(vault.apiKey) : undefined,
            lastVerifiedAt: vault.savedAt,
          });
        } else {
          // Check if server has GEMINI_API_KEY configured
          try {
            const res = await fetch("/api/gemini/resolve");
            const data = (await res.json()) as { serverKeyConfigured?: boolean };
            if (data.serverKeyConfigured) {
              setGeminiConnection({
                connected: true,
                mode: "server_env",
                model: "gemini-2.5-flash",
              });
            }
          } catch {
            // offline or unavailable
          }
        }
      }

      try {
        // Restore last active project from IndexedDB
        const lastId = getLastActiveProjectId();
        if (lastId) {
          const saved = await loadProjectFromDb(lastId);
          if (saved && Array.isArray(saved.scenes) && saved.scenes.length > 0) {
            hydrateProject(saved);
            await rehydrateProjectAssets(saved);
          }
        }
      } catch (err) {
        recordDiagnostic(
          createDiagnosticEvent(
            "storage",
            "warning",
            "Could not restore previous session from IndexedDB; starting with demo project.",
            err
          ),
          false
        );
      }
      isHydratedRef.current = true;
    };

    void bootstrap();

    return () => {
      uninstallErrors();
      audioEngine.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Sync media elements in compositor whenever project scenes change
  useEffect(() => {
    compositorRef.current?.syncMediaElements(project);
  }, [project]);

  // 3. Debounced IndexedDB auto-save
  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      void saveProjectToDb(project);
    }, 650);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [project]);

  // 4. Main animation loop locked to Web Audio clock (`audioCtx.currentTime`)
  useEffect(() => {
    let rafId = 0;

    const frame = () => {
      const store = useStudioStore.getState();
      const canvas = canvasRef.current;
      const compositor = compositorRef.current;
      if (canvas && compositor && !isExporting) {
        const total = getTotalTimelineDuration(
          store.project.scenes,
          store.project.globalMasterSpeed,
          store.project.exportSettings.finaleEnabled,
          store.project.exportSettings.finaleDuration
        );
        let t = store.currentTime;
        if (store.isPlaying) {
          t = audioEngine.getCurrentTime();
          audioEngine.tick(store.project, t);
          if (t >= total) {
            audioEngine.pause();
            store.setPlaying(false);
            store.setCurrentTime(total);
            t = total;
          } else {
            store.setCurrentTime(t);
          }
        }
        const ids = compositor.renderFrame(canvas, store.project, t, {
          isPlaying: store.isPlaying,
          includeSafeZone: true,
          forExport: false,
        });
        store.setActiveIds(ids.activeSceneId, ids.activeChunkId);
      }
      if (store.isPlaying) {
        rafId = requestAnimationFrame(frame);
      }
    };

    if (isPlaying && !isExporting) {
      rafId = requestAnimationFrame(frame);
    } else if (canvasRef.current && compositorRef.current && !isExporting) {
      const ids = compositorRef.current.renderFrame(canvasRef.current, project, currentTime, {
        isPlaying: false,
        includeSafeZone: true,
        forExport: false,
      });
      setActiveIds(ids.activeSceneId, ids.activeChunkId);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isExporting, project, currentTime, setActiveIds]);

  const handleTogglePlay = useCallback(() => {
    const store = useStudioStore.getState();
    const total = getTotalTimelineDuration(
      store.project.scenes,
      store.project.globalMasterSpeed,
      store.project.exportSettings.finaleEnabled,
      store.project.exportSettings.finaleDuration
    );
    if (store.isPlaying) {
      const pausedAt = audioEngine.pause();
      setPlaying(false);
      setCurrentTime(pausedAt);
    } else {
      const startAt = store.currentTime >= total - 0.05 ? 0 : store.currentTime;
      setCurrentTime(startAt);
      audioEngine.start(store.project, startAt);
      setPlaying(true);
    }
  }, [setCurrentTime, setPlaying]);

  const handleRestart = useCallback(() => {
    const store = useStudioStore.getState();
    audioEngine.seek(store.project, 0);
    setCurrentTime(0);
    if (!store.isPlaying) {
      audioEngine.start(store.project, 0);
      setPlaying(true);
    }
  }, [setCurrentTime, setPlaying]);

  const handleSeek = useCallback(
    (time: number) => {
      const store = useStudioStore.getState();
      const total = getTotalTimelineDuration(
        store.project.scenes,
        store.project.globalMasterSpeed,
        store.project.exportSettings.finaleEnabled,
        store.project.exportSettings.finaleDuration
      );
      const clamped = Math.max(0, Math.min(total, time));
      audioEngine.seek(store.project, clamped);
      setCurrentTime(clamped);
    },
    [setCurrentTime]
  );

  // 5. Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) useStudioStore.getState().redo();
        else useStudioStore.getState().undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        useStudioStore.getState().redo();
        return;
      }
      if (isTyping) return;

      const store = useStudioStore.getState();
      if (e.code === "Space") {
        e.preventDefault();
        if (store.tapToSyncActive) {
          store.stampTapWord(audioEngine.getCurrentTime());
        } else {
          handleTogglePlay();
        }
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        handleRestart();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek(store.currentTime - 2);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek(store.currentTime + 2);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRestart, handleSeek, handleTogglePlay]);

  // Handlers for media & audio uploads
  const handleUploadVoiceover = async (file: File) => {
    try {
      const arr = await file.arrayBuffer();
      const { buffer, rms } = await audioEngine.decodeVoiceover(arr);
      const assetId = uid("aud");
      await saveAssetBlob(assetId, file);
      setDetectedPauseCount(rms.pauses.length);
      setVoiceoverMeta({
        assetId,
        fileName: file.name,
        mimeType: file.type,
        duration: buffer.duration,
        sampleRate: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        missingOnImport: false,
      });
      regenerateCaptions({
        pauses: rms.pauses,
        speechSegments: rms.speechSegments,
        speechStart: rms.speechStart,
        speechEnd: rms.speechEnd,
        snapScenes: true,
        targetDuration: buffer.duration,
      });
      pushToast({
        kind: "success",
        title: "Voiceover loaded & auto-synced",
        message: `${buffer.duration.toFixed(1)}s decoded · ${rms.speechSegments.length} speech islands · ${rms.pauses.length} pauses snapped.`,
      });
    } catch (err) {
      recordDiagnostic(
        createDiagnosticEvent(
          "audio_decode",
          "error",
          `Could not decode audio file "${file.name}". Unsupported codec or corrupted header.`,
          err
        )
      );
    }
  };

  const handleUploadSceneMedia = async (sceneId: string, file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name);
    const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name);

    if (!isVideo && !isImage) {
      recordDiagnostic(
        createDiagnosticEvent(
          "video_codec",
          "warning",
          `Unsupported file type "${file.name}". Use PNG/JPG/WebP or MP4/WebM/MOV.`,
          undefined,
          sceneId
        )
      );
      return;
    }

    try {
      const assetId = uid(isVideo ? "vid" : "img");
      await saveAssetBlob(assetId, file);
      const objectUrl = URL.createObjectURL(file);

      if (isVideo) {
        // Probe video metadata duration safely
        const probe = document.createElement("video");
        probe.preload = "metadata";
        probe.src = objectUrl;
        probe.onloadedmetadata = () => {
          updateSceneVideo(sceneId, {
            sourceDuration: Number.isFinite(probe.duration) ? probe.duration : undefined,
            trimStart: 0,
            trimEnd: 0,
          });
        };
      }

      updateSceneMedia(sceneId, {
        type: isVideo ? "video" : "image",
        assetId,
        fileName: file.name,
        mimeType: file.type,
        objectUrl,
        missingOnImport: false,
      });

      pushToast({
        kind: "success",
        title: isVideo ? "Video clip attached" : "Image attached",
        message: file.name,
      });
    } catch (err) {
      recordDiagnostic(
        createDiagnosticEvent("storage", "error", `Failed saving "${file.name}" to IndexedDB.`, err, sceneId)
      );
    }
  };

  const handleBulkUploadScenes = async (files: FileList) => {
    const validFiles = Array.from(files).filter(
      (f) =>
        f.type.startsWith("image/") ||
        f.type.startsWith("video/") ||
        /\.(png|jpe?g|webp|mp4|webm|mov)$/i.test(f.name)
    );
    if (validFiles.length === 0) {
      pushToast({
        kind: "warning",
        title: "No supported media files selected",
        message: "Select PNG, JPG, WebP, MP4, WebM, or MOV files.",
      });
      return;
    }

    const store = useStudioStore.getState();
    const emptyScenes = store.project.scenes.filter((s) => s.media.type === "procedural");

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      let targetSceneId: string;
      if (i < emptyScenes.length) {
        targetSceneId = emptyScenes[i].id;
      } else {
        useStudioStore.getState().addScene();
        const updatedScenes = useStudioStore.getState().project.scenes;
        targetSceneId = updatedScenes[updatedScenes.length - 1].id;
      }
      await handleUploadSceneMedia(targetSceneId, file);
    }
    pushToast({
      kind: "success",
      title: `Loaded ${validFiles.length} file(s) into scenes`,
    });
  };

  const handleRunPauseSync = (snapScenes: boolean) => {
    const rms = audioEngine.rmsEnvelope;
    if (!rms) {
      regenerateCaptions();
      pushToast({
        kind: "info",
        title: "Captions mapped to timeline",
        message: "Upload a voiceover for true 20ms RMS pause snapping.",
      });
      return;
    }
    regenerateCaptions({
      pauses: rms.pauses,
      speechSegments: rms.speechSegments,
      speechStart: rms.speechStart,
      speechEnd: rms.speechEnd,
      snapScenes,
      targetDuration: audioEngine.getBuffer()?.duration,
    });
    pushToast({
      kind: "success",
      title: "20ms RMS Pause Sync Complete",
      message: `${rms.speechSegments.length} speech islands & ${rms.pauses.length} pauses mapped.`,
    });
  };

  const handleRunAsrAlign = async () => {
    const voId = useStudioStore.getState().project.voiceover.assetId;
    const blob = voId ? await loadAssetBlob(voId) : null;
    if (!blob) {
      pushToast({
        kind: "warning",
        title: "Upload a voiceover first",
        message: "Forced alignment requires an audio track.",
      });
      return;
    }
    const result = await alignWithASR(blob, useStudioStore.getState().project.captions.script);
    if (!result) {
      handleRunPauseSync(false);
      pushToast({
        kind: "info",
        title: "Cloud ASR hook not configured",
        message: "Fell back seamlessly to 20ms RMS Pause Sync. Set ASR_API_URL in .env.local to connect Whisper.",
      });
      return;
    }
    regenerateCaptions({ preAlignedWords: result.words, targetDuration: result.duration });
    pushToast({ kind: "success", title: "Aligned via Cloud ASR" });
  };

  const handleExport = async () => {
    if (!compositorRef.current || isExporting) return;
    if (isPlaying) {
      audioEngine.pause();
      setPlaying(false);
    }
    setIsExporting(true);
    setStatus("rendering", "Rendering 0%", 0);
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportProjectVideo(useStudioStore.getState().project, compositorRef.current, {
        onProgress: (pct) => setStatus("rendering", `Rendering ${pct}%`, pct),
        onFallbackNotice: (mime) => {
          pushToast({
            kind: "warning",
            title: "Automatic codec fallback",
            message: `MP4 H.264 unavailable in this browser; exporting via ${mime || "WebM"}.`,
          });
        },
        abortSignal: controller.signal,
      });
      setStatus("downloaded", "Downloaded", 100);
      pushToast({
        kind: "success",
        title: "Export Downloaded",
        message: `${result.fileName} · ${formatBytes(result.sizeBytes)} · ${result.framesRendered} frames`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export failed";
      if (msg.includes("cancelled")) {
        setStatus("ready", "Ready");
        pushToast({ kind: "info", title: "Export cancelled" });
      } else {
        setStatus("error", "Error");
        recordDiagnostic(createDiagnosticEvent("media_recorder", "error", msg, err));
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleQuickSave = async () => {
    await saveProjectToDb(useStudioStore.getState().project);
    pushToast({ kind: "success", title: "Project saved to IndexedDB", durationMs: 2000 });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { project: imported, missingAssetRefs } = await importProjectFile(file);
      hydrateProject(imported);
      await saveProjectToDb(imported);
      await rehydrateProjectAssets(imported);
      if (missingAssetRefs.length > 0) {
        setMissingMediaRefs(missingAssetRefs);
      }
      pushToast({
        kind: "success",
        title: "Project imported",
        message: imported.name,
      });
    } catch (err) {
      recordDiagnostic(
        createDiagnosticEvent(
          "storage",
          "error",
          `Failed to import "${file.name}". Ensure it is a valid .thelasttheory.json or .reelforge.json file.`,
          err
        )
      );
    }
  };

  const handleAutoFixSideEffect = (actionType: AutoFixAction["actionType"]) => {
    if (actionType === "rerun_rms_sync") {
      handleRunPauseSync(true);
    } else if (actionType === "clear_audio_buffer") {
      audioEngine.clearVoiceover();
    }
  };

  const handleFullscreen = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void canvas.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian-950 text-slate-100 overflow-hidden">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.thelasttheory.json,.reelforge.json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      <TopBar
        onQuickSave={() => void handleQuickSave()}
        onImportClick={() => importInputRef.current?.click()}
        onExportClick={() => void handleExport()}
        isExporting={isExporting}
      />

      {/* Split Studio Layout */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Full-Height Live Preview Stage (No horizontal timeline bar) */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col">
          <PreviewStage
            canvasRef={canvasRef}
            onTogglePlay={handleTogglePlay}
            onRestart={handleRestart}
            onSeek={handleSeek}
            onToggleFullscreen={handleFullscreen}
          />
        </section>

        {/* Right Scrollable Scene Cards & Inspector */}
        <InspectorPanel
          onSeek={handleSeek}
          onExportClick={() => void handleExport()}
          onCancelExport={() => exportAbortRef.current?.abort()}
          isExporting={isExporting}
          onUploadVoiceover={(f) => void handleUploadVoiceover(f)}
          onRunPauseSync={handleRunPauseSync}
          onRunAsrAlign={() => void handleRunAsrAlign()}
          onUploadSceneMedia={(sceneId, f) => void handleUploadSceneMedia(sceneId, f)}
          onBulkUploadScenes={(files) => void handleBulkUploadScenes(files)}
        />
      </main>

      {/* Modals, AI Drawer & Toast Notifications */}
      <ProjectsModal
        onImportClick={() => importInputRef.current?.click()}
        onHydrated={() => void rehydrateProjectAssets(useStudioStore.getState().project)}
      />
      <GeminiAccountModal />
      <MissingMediaModal
        onRelinkVoiceover={(f) => void handleUploadVoiceover(f)}
        onRelinkSceneMedia={(sceneId, f) => void handleUploadSceneMedia(sceneId, f)}
      />
      <GeminiTroubleshooterDrawer onAutoFixSideEffect={handleAutoFixSideEffect} />
      <ToastStack />
    </div>
  );
}
