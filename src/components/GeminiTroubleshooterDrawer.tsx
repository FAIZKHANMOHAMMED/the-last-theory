"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { buildDiagnosticSnapshot, createDiagnosticEvent, detectCodecSupport } from "@/lib/diagnostics";
import { askGeminiCopilot, resolveDiagnosticWithGemini } from "@/lib/geminiClient";
import { getTotalTimelineDuration } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import type { AutoFixAction, DiagnosticEvent } from "@/types/studio";

interface GeminiTroubleshooterDrawerProps {
  onAutoFixSideEffect: (actionType: AutoFixAction["actionType"]) => void;
}

export function GeminiTroubleshooterDrawer({
  onAutoFixSideEffect,
}: GeminiTroubleshooterDrawerProps) {
  const open = useStudioStore((s) => s.geminiDrawerOpen);
  const setOpen = useStudioStore((s) => s.setGeminiDrawerOpen);
  const setGeminiAccountModalOpen = useStudioStore((s) => s.setGeminiAccountModalOpen);
  const gemini = useStudioStore((s) => s.gemini);
  const project = useStudioStore((s) => s.project);
  const diagnostics = useStudioStore((s) => s.diagnostics);
  const activeDiagnostic = useStudioStore((s) => s.activeDiagnostic);
  const activeResolution = useStudioStore((s) => s.activeResolution);
  const isResolving = useStudioStore((s) => s.isResolvingGemini);
  const copilotMessages = useStudioStore((s) => s.copilotMessages);

  const setActiveResolution = useStudioStore((s) => s.setActiveResolution);
  const setResolvingGemini = useStudioStore((s) => s.setResolvingGemini);
  const applyAutoFix = useStudioStore((s) => s.applyAutoFix);
  const addCopilotMessage = useStudioStore((s) => s.addCopilotMessage);
  const pushToast = useStudioStore((s) => s.pushToast);

  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  if (!open) return null;

  const targetDiagnostic = activeDiagnostic ?? diagnostics[0] ?? null;

  const handleAnalyzeDiagnostic = async (overrideEvent?: DiagnosticEvent) => {
    const event = overrideEvent ?? targetDiagnostic;
    if (!event) return;
    if (!gemini.connected) {
      setGeminiAccountModalOpen(true);
      return;
    }
    setResolvingGemini(true);
    try {
      const snapshot = buildDiagnosticSnapshot(event, project, diagnostics);
      const result = await resolveDiagnosticWithGemini(snapshot, gemini.model);
      setActiveResolution(result);
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Gemini resolver failed",
        message: err instanceof Error ? err.message : "Could not reach Gemini API.",
      });
    } finally {
      setResolvingGemini(false);
    }
  };

  const handleRunHealthCheck = async () => {
    const codecs = detectCodecSupport();
    const mp4Ok = Boolean(
      codecs["video/mp4;codecs=avc1.4d002a,mp4a.40.2"] ||
        codecs["video/mp4;codecs=avc1.42E01E,mp4a.40.2"] ||
        codecs["video/mp4"]
    );
    const missingCount = project.scenes.filter((s) => s.media.missingOnImport).length;
    const totalDur = getTotalTimelineDuration(
      project.scenes,
      project.globalMasterSpeed,
      project.exportSettings.finaleEnabled,
      project.exportSettings.finaleDuration
    );
    const drift =
      project.voiceover.duration > 0
        ? Math.abs(totalDur - project.voiceover.duration)
        : 0;

    const findings: string[] = [];
    if (project.exportSettings.preferFormat === "mp4" && !mp4Ok) {
      findings.push("Browser does not support MP4 H.264 MediaRecorder — WebM fallback recommended.");
    }
    if (project.exportSettings.resolution === "4k" && project.exportSettings.fps === 60) {
      findings.push("4K 60fps real-time canvas recording may drop frames on CPU-bound devices.");
    }
    if (missingCount > 0) {
      findings.push(`${missingCount} scene(s) have missing imported media.`);
    }
    if (drift > 2.5) {
      findings.push(`Timeline (${totalDur.toFixed(1)}s) drifts ${drift.toFixed(1)}s from voiceover (${project.voiceover.duration.toFixed(1)}s).`);
    }

    const summary =
      findings.length > 0
        ? findings.join(" ")
        : "Health check passed with no critical issues. Ask Gemini for optimal export & pacing tuning.";

    const healthEvent = createDiagnosticEvent(
      findings.length > 0 ? "sync_drift" : "runtime",
      findings.length > 0 ? "warning" : "info",
      summary
    );
    await handleAnalyzeDiagnostic(healthEvent);
  };

  const handleAskCopilot = async () => {
    const q = question.trim();
    if (!q) return;
    if (!gemini.connected) {
      setGeminiAccountModalOpen(true);
      return;
    }
    setQuestion("");
    addCopilotMessage({ role: "user", content: q });
    setAsking(true);
    try {
      const reply = await askGeminiCopilot(
        q,
        {
          aspectRatio: project.aspectRatio,
          sceneCount: project.scenes.length,
          totalDuration: Number(
            getTotalTimelineDuration(
              project.scenes,
              project.globalMasterSpeed,
              project.exportSettings.finaleEnabled,
              project.exportSettings.finaleDuration
            ).toFixed(1)
          ),
          hasVoiceover: project.voiceover.duration > 0,
          captionStyle: project.captions.style,
        },
        gemini.model
      );
      addCopilotMessage({ role: "assistant", content: reply });
    } catch (err) {
      addCopilotMessage({
        role: "assistant",
        content: `Error: ${err instanceof Error ? err.message : "Unable to reach Gemini."}`,
      });
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-obsidian-900 border-l border-violet-500/30 shadow-2xl flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-violet-950/60 to-obsidian-900 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-violet-300" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-white truncate">
                Gemini AI Troubleshooter
              </div>
              <div className="text-[10px] font-mono text-violet-300 truncate">
                {gemini.connected ? `Connected · ${gemini.model}` : "Not connected"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setGeminiAccountModalOpen(true)}
              title="Gemini Account Settings"
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!gemini.connected && (
            <div className="p-3.5 rounded-xl border border-violet-500/40 bg-violet-500/10 space-y-2">
              <div className="text-xs font-semibold text-violet-200">
                Connect Gemini for One-Click Error Resolving
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Link your Google account via OAuth or enter a BYO Gemini API key (stored with
                AES-GCM encryption).
              </p>
              <button
                type="button"
                onClick={() => setGeminiAccountModalOpen(true)}
                className="w-full py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-semibold text-xs transition"
              >
                Connect Gemini Account
              </button>
            </div>
          )}

          {/* Active Diagnostic Card */}
          <div className="rounded-xl border border-white/10 bg-obsidian-850 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                Captured Diagnostic
              </span>
              {targetDiagnostic && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-obsidian-700 text-slate-300">
                  {targetDiagnostic.source}
                </span>
              )}
            </div>

            {targetDiagnostic ? (
              <>
                <div className="text-xs font-mono text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-2.5 break-words">
                  {targetDiagnostic.message}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    Sanitized snapshot only: browser codecs, ratio/FPS, scene count &amp; stack —
                    no media files uploaded.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleAnalyzeDiagnostic()}
                  disabled={isResolving}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-violet-500 to-cyan-500 hover:brightness-110 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-60 transition"
                >
                  {isResolving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isResolving ? "Diagnosing with Gemini..." : "Resolve with Gemini"}
                  </span>
                </button>
              </>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs text-emerald-300 flex items-center gap-2 py-1">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>No crashes captured yet. Run a live health scan anytime.</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunHealthCheck()}
                  disabled={isResolving}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-violet-500 to-cyan-500 hover:brightness-110 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-60 transition"
                >
                  {isResolving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isResolving ? "Scanning with Gemini..." : "Run Health Check & Resolve with Gemini"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Gemini Resolution + One-Click Auto-Fix Actions */}
          {activeResolution && (
            <div className="rounded-xl border border-violet-500/40 bg-violet-950/25 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Root Cause Analysis</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 uppercase">
                  {activeResolution.confidence} confidence
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {activeResolution.rootCause}
              </p>

              {activeResolution.steps.length > 0 && (
                <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                  {activeResolution.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ul>
              )}

              {activeResolution.autoFixes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1">
                    <Wrench className="w-3 h-3" />
                    One-Click Auto-Fix (backs up to IndexedDB first)
                  </div>
                  {activeResolution.autoFixes.map((fix) => (
                    <button
                      key={fix.id}
                      type="button"
                      onClick={() => void applyAutoFix(fix, onAutoFixSideEffect)}
                      className="w-full text-left p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 transition"
                    >
                      <div className="text-xs font-semibold text-amber-200">{fix.label}</div>
                      <div className="text-[10px] text-slate-300 mt-0.5">{fix.description}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick In-Editor AI Copilot */}
          <div className="rounded-xl border border-white/10 bg-obsidian-850 p-3.5 space-y-2.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              In-Editor AI Copilot
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {copilotMessages.length === 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Best export settings for Instagram Reels?",
                    "How do I fix caption sync drift?",
                    "Suggest pacing for a 15s hook reel",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setQuestion(prompt)}
                      className="text-[10px] px-2 py-1 rounded-md border border-white/10 bg-obsidian-900 hover:border-cyan-400/40 text-slate-300 transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              ) : (
                copilotMessages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.role === "user"
                        ? "ml-6 p-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs text-amber-100"
                        : "mr-4 p-2.5 rounded-lg bg-obsidian-900 border border-white/10 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed"
                    }
                  >
                    {m.content}
                  </div>
                ))
              )}
              {asking && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                  <span>Thinking...</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Copilot Input */}
        <div className="p-3 border-t border-white/10 bg-obsidian-950 shrink-0">
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void handleAskCopilot()}
              placeholder="Ask Gemini about pacing, export, or sync..."
              className="flex-1 px-3 py-2 rounded-lg bg-obsidian-900 border border-white/10 text-xs text-white focus:outline-none focus:border-violet-400"
            />
            <button
              type="button"
              onClick={() => void handleAskCopilot()}
              disabled={asking || !question.trim()}
              className="px-3 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white disabled:opacity-40 transition"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
