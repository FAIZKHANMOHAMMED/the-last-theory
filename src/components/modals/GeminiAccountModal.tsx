"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { GEMINI_MODELS } from "@/lib/constants";
import { clearGeminiVault, maskApiKey, saveGeminiVault } from "@/lib/cryptoVault";
import { verifyGeminiApiKey } from "@/lib/geminiClient";
import { useStudioStore } from "@/store/useStudioStore";

const LS_CLIENT_ID_KEY = "reelforge_google_oauth_client_id";

export function GeminiAccountModal() {
  const open = useStudioStore((s) => s.geminiAccountModalOpen);
  const setOpen = useStudioStore((s) => s.setGeminiAccountModalOpen);
  const setGeminiDrawerOpen = useStudioStore((s) => s.setGeminiDrawerOpen);
  const gemini = useStudioStore((s) => s.gemini);
  const setGeminiConnection = useStudioStore((s) => s.setGeminiConnection);
  const pushToast = useStudioStore((s) => s.pushToast);

  const [apiKey, setApiKey] = useState("");
  const [customClientId, setCustomClientId] = useState("");
  const [model, setModel] = useState(gemini.model || "gemini-2.5-flash");
  const [persistKey, setPersistKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showClientIdInput, setShowClientIdInput] = useState(false);
  const [oauthInfo, setOauthInfo] = useState<{
    configured: boolean;
    authUrl?: string;
    redirectUri?: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      if (typeof localStorage !== "undefined") {
        setCustomClientId(localStorage.getItem(LS_CLIENT_ID_KEY) || "");
      }
      fetch("/api/gemini/oauth")
        .then((r) => r.json())
        .then((d) => setOauthInfo(d))
        .catch(() => setOauthInfo({ configured: false }));
    }
  }, [open]);

  if (!open) return null;

  // Direct official Google OAuth 2.0 browser flow (works with server GOOGLE_CLIENT_ID OR pasted Client ID)
  const handleDirectGoogleSignIn = () => {
    if (oauthInfo?.configured && oauthInfo.authUrl) {
      window.location.href = oauthInfo.authUrl;
      return;
    }

    const cid = customClientId.trim();
    if (!cid) {
      setShowClientIdInput(true);
      setErrorMsg(
        "Google requires a Client ID for direct browser sign-in. Paste your Google OAuth Client ID below, or connect instantly with a Gemini API Key."
      );
      return;
    }

    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_CLIENT_ID_KEY, cid);
    }

    const redirectUri = `${window.location.origin}/`;
    const scope = encodeURIComponent(
      "openid email https://www.googleapis.com/auth/generative-language.retriever"
    );
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(cid)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token&include_granted_scopes=true&prompt=select_account&scope=${scope}`;

    window.location.href = authUrl;
  };

  const handleSaveByoKey = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setErrorMsg("Enter a valid Gemini API key.");
      return;
    }
    setTesting(true);
    setErrorMsg(null);
    const check = await verifyGeminiApiKey(trimmed, model);
    setTesting(false);
    if (!check.ok) {
      setErrorMsg(check.error || "Key verification failed.");
      return;
    }
    await saveGeminiVault(
      { apiKey: trimmed, model, mode: "byo_key", savedAt: Date.now() },
      persistKey
    );
    setGeminiConnection({
      connected: true,
      mode: "byo_key",
      model,
      maskedKey: maskApiKey(trimmed),
      lastVerifiedAt: Date.now(),
    });
    setApiKey("");
    pushToast({
      kind: "success",
      title: "Gemini Connected",
      message: `Using ${model} via AES-GCM encrypted vault.`,
    });
    setOpen(false);
    setGeminiDrawerOpen(true);
  };

  const handleDisconnect = () => {
    clearGeminiVault();
    setGeminiConnection({
      connected: false,
      mode: "none",
      maskedKey: undefined,
      accountEmail: undefined,
      lastVerifiedAt: undefined,
    });
    pushToast({ kind: "info", title: "Gemini disconnected" });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-violet-500/30 bg-obsidian-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-violet-950/60 to-obsidian-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-400/40 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-violet-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                Connect Google &amp; Gemini AI
              </h2>
              <p className="text-[11px] text-slate-400">
                Sign in with Google or connect a Gemini key for instant troubleshooting
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {gemini.connected && (
            <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="text-xs min-w-0">
                  <div className="font-semibold text-emerald-200 truncate">
                    {gemini.accountEmail
                      ? `${gemini.accountEmail} · ${gemini.model}`
                      : `Connected · ${gemini.model}`}
                  </div>
                  <div className="text-[10px] font-mono text-emerald-300/80">
                    {gemini.mode === "oauth"
                      ? "Google OAuth 2.0 session"
                      : gemini.mode === "server_env"
                      ? "Server environment key"
                      : `BYO Key (${gemini.maskedKey ?? "encrypted"})`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setGeminiDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-500 hover:bg-violet-400 text-[11px] text-white font-semibold"
                >
                  <Wrench className="w-3 h-3" />
                  Resolve
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-obsidian-900 border border-white/10 hover:border-rose-400/40 text-[11px] text-rose-300"
                  title="Disconnect"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Model Selection */}
          <div>
            <label className="text-[11px] text-slate-300 font-medium block mb-1">
              Gemini Model
            </label>
            <select
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                if (gemini.connected) setGeminiConnection({ model: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-white focus:outline-none focus:border-violet-400"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Option 1: Direct Google Account Sign-In (OAuth 2.0) */}
          <div className="p-3.5 rounded-xl border border-cyan-500/25 bg-cyan-500/5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span>Option 1: Continue with Google Account</span>
              </div>
              {!oauthInfo?.configured && (
                <button
                  type="button"
                  onClick={() => setShowClientIdInput((s) => !s)}
                  className="text-[10px] font-mono text-cyan-300 hover:underline"
                >
                  {showClientIdInput ? "Hide Client ID" : "Enter Client ID"}
                </button>
              )}
            </div>

            {showClientIdInput && !oauthInfo?.configured && (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={customClientId}
                  onChange={(e) => setCustomClientId(e.target.value)}
                  placeholder="123456789-xxxx.apps.googleusercontent.com"
                  className="w-full px-3 py-1.5 rounded-lg bg-obsidian-950 border border-white/10 text-[11px] font-mono text-white focus:outline-none focus:border-cyan-400"
                />
                <p className="text-[10px] text-slate-400 leading-snug">
                  In Google Cloud Console → OAuth Client (Web), add authorized origin{" "}
                  <code className="text-cyan-300">
                    {typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}
                  </code>
                  . No client secret or server restart required.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleDirectGoogleSignIn}
              className="w-full py-2.5 rounded-lg bg-white hover:bg-slate-100 text-obsidian-950 font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>

          {/* Option 2: Instant Gemini API Key (Google AI Studio) */}
          <div className="p-3.5 rounded-xl border border-violet-500/25 bg-violet-500/5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <KeyRound className="w-4 h-4 text-violet-300" />
                <span>Option 2: Instant Gemini API Key</span>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-violet-300 hover:text-violet-200 underline"
              >
                <span>Get Free Key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void handleSaveByoKey()}
              placeholder="Paste AIza... key from Google AI Studio"
              className="w-full px-3 py-2 rounded-lg bg-obsidian-950 border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-violet-400"
            />

            <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={persistKey}
                onChange={(e) => setPersistKey(e.target.checked)}
                className="accent-violet-500"
              />
              <span>Remember encrypted key across browser sessions</span>
            </label>

            {errorMsg && (
              <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSaveByoKey()}
              disabled={testing}
              className="w-full py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-60 transition"
            >
              {testing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>{testing ? "Verifying & connecting..." : "Connect & Open AI Resolver"}</span>
            </button>
            <p className="text-[10px] text-slate-500 leading-snug">
              Encrypted client-side with Web Crypto AES-GCM 256-bit. Diagnostic snapshots redact
              keys and never upload your private media files.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
