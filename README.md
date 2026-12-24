# ReelForge Studio

A production-ready, browser-based cinematic motion-graphics video editor and automated reel maker built with **Next.js (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Zustand**, **HTML5 Canvas 2D**, **Web Audio API**, and **`@google/genai`**.

## Key Features & All 7 SaaS Upgrades

1. **Video Clip Support (Images + Video + Procedural Art)**
   - Upload static images (`.png`, `.jpg`, `.webp`), video clips (`.mp4`, `.webm`, `.mov`), or choose from 8 built-in animated procedural backdrops.
   - Video trimming (`trimStart`, `trimEnd`), mute/unmute + clip volume slider, loop or freeze-last-frame handling, and frame-accurate canvas drawing at each scene's `videoSpeed`.
2. **Dynamic Aspect Ratio Switcher**
   - Instant live canvas reflow between `9:16` Vertical (Reels/Shorts/TikTok), `16:9` Widescreen (YouTube), `1:1` Square (Instagram), and `4:5` Portrait (Instagram/LinkedIn).
   - Automatic caption safe-zone reflow, cover-fit media cropping, and an optional platform **Safe-Zone Overlay Toggle**.
3. **Unlimited Dynamic Scenes**
   - Add, insert, duplicate, delete, and drag-and-drop reorder scenes in both the timeline bar and the scene inspector.
   - Timeline cuts, waveform markers, captions, and procedural SFX anchors recalculate automatically.
4. **Transitions & Color Grading Controls**
   - 9 per-scene transitions (`Crossfade`, `Hard Cut`, `Whip Left`, `Whip Right`, `Whip Down`, `Zoom Through`, `Golden Burst Flash`, `Signal Loss Glitch Flash`, `Fade to Black`) with custom duration (`0.15s–1.2s`).
   - Per-scene brightness, contrast, saturation, warm/cool temperature, vignette, film grain, 6 cinematic LUT presets, and **Apply Look to All Scenes**.
5. **Project Save & Load System**
   - Instant offline auto-save to `IndexedDB` (with `localStorage` fallback).
   - Portable `.reelforge.json` export/import (embeds small media assets and prompts to relink larger local files).
   - Projects Dashboard modal + Undo / Redo (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`).
6. **Real-Time Audio-to-Caption Mapping**
   - Hardware-locked Web Audio clock (`AudioBufferSourceNode` + `audioCtx.currentTime` accumulator — no `<audio>` tag).
   - **20 ms RMS Energy Envelope** silence detector for snapping both scene cuts and caption ends onto real spoken pauses.
   - Real-time word-by-word highlighting across 4 caption styles (`Viral Pop Karaoke`, `Crimson Thriller`, `Clean Pill Box`, `Minimal Cinema`), interactive **Tap-to-Sync** mode (`Spacebar`), inline chunk editor with `-0.1s / +0.1s` nudge buttons, `.SRT`/`.VTT` export, and a modular `/api/asr/align` hook for cloud Whisper forced alignment.
7. **Direct Gemini Account Connection & In-App Error Resolving**
   - Connect via **Google OAuth 2.0** or **Bring-Your-Own Gemini API Key** stored in an AES-GCM 256-bit Web Crypto vault.
   - Global error interceptor captures runtime, `MediaRecorder`, `AudioContext`, and codec errors into a sanitized diagnostic snapshot (redacting keys, never uploading media).
   - **Resolve with Gemini** drawer provides plain-English root-cause analysis, one-click Auto-Fix actions (automatically backing up project state to IndexedDB first), and a concise in-editor AI Copilot.

## Setup Instructions

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a modern Chromium browser for best MP4 H.264 / WebM VP9 `MediaRecorder` export support.

### Optional Environment Variables (`.env.local`)
- `GEMINI_API_KEY` — optional server-side fallback key (users can always BYO key inside the **Connect Gemini** modal).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — enable Google OAuth 2.0 sign-in flow.
- `ASR_API_URL`, `ASR_API_KEY` — connect a Whisper / forced-alignment backend to `/api/asr/align`.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — ready to wire into `/api/projects`.

## Keyboard Shortcuts
- `Space` — Play / Pause (or stamp chunk during Tap-to-Sync mode)
- `R` — Restart playback
- `ArrowLeft` / `ArrowRight` — Seek ±2 seconds
- `Ctrl+Z` / `Ctrl+Shift+Z` or `Ctrl+Y` — Undo / Redo
