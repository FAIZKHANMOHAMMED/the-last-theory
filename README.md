# THE LAST THEORY

**THE LAST THEORY** is a free, browser-based video editor for making short-form reels, Shorts, TikToks, and YouTube videos — with **animated scenes**, **voiceover auto-sync**, **live karaoke captions**, **audio & video pace control**, and **one-click video export**.

Everything runs directly inside your web browser. Your projects and media stay saved on your own computer (no uploading private videos to a server).

---

## Table of Contents

1. [How THE LAST THEORY Works (Plain English)](#how-the-last-theory-works)
2. [Step-by-Step Setup (First Time)](#step-by-step-setup)
3. [Step-by-Step: Make Your First Video with GPT](#step-by-step-make-your-first-video-with-gpt)
4. [Copy-Paste All-in-One GPT Prompt](#copy-paste-all-in-one-gpt-prompt)
5. [Audio, Video & Pace Controls Explained](#audio-video--pace-controls-explained)
6. [Keyboard Shortcuts](#keyboard-shortcuts)
7. [Optional: Connect Gemini AI or Cloud Features](#optional-connect-gemini-ai-or-cloud-features)
8. [Common Troubleshooting](#common-troubleshooting)

---

## How THE LAST THEORY Works

Think of THE LAST THEORY as **5 simple building blocks** synced to a single accurate clock:

1. **Scenes** — The visual slices of your video (uploaded images, video clips, or built-in animated backgrounds).
2. **Audio** — Your **dry voiceover** file (`.mp3`, `.wav`, `.ogg`, `.m4a`). THE LAST THEORY analyzes the audio to find natural spoken pauses every `20ms`.
3. **Captions** — Your spoken script is automatically matched to those pauses and highlighted **word-by-word** as the video plays.
4. **Pace** — Control the speed of your **whole video**, **only the visuals**, **only the voiceover**, or **each individual scene** — captions stay locked to the audio automatically.
5. **Export** — Records your finished video directly in the browser as **MP4** (or **WebM** if your browser doesn't support H.264 MP4 recording) in `1080p` or `4K`.

```text
Your Idea → GPT Prompt → Dry Voiceover + Images/Videos → THE LAST THEORY → Exported Video
```

---

## Step-by-Step Setup

### What You Need
- **Node.js 18 or newer** — download from https://nodejs.org (choose the LTS version)
- **A modern Chromium browser** — Google Chrome, Microsoft Edge, or Brave (recommended for MP4 export)
- **Git** (optional, to clone the repo) — https://git-scm.com

### 1. Download the Project
```bash
git clone https://github.com/FAIZKHANMOHAMMED/reelforge-studio.git
cd reelforge-studio
```

### 2. Install Dependencies
```bash
npm install
```

### 3. (Optional) Create Your Environment File
If you want optional server-side keys later, copy the example file. You can skip this step to start using the editor immediately.

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env.local
```

**macOS / Linux:**
```bash
cp .env.example .env.local
```

### 4. Start THE LAST THEORY
```bash
npm run dev
```

### 5. Open It in Your Browser
Go to: **http://localhost:3000**

You should immediately see the live preview stage on the left and the 5 inspector tabs on the right: **Scenes · Pace · Audio · Captions · Export**.

> **Tip:** Your work auto-saves in your browser's local storage (`IndexedDB`). You can also click the **Projects** button in the top bar to create new projects or export a `.thelasttheory.json` backup.

---

## Step-by-Step: Make Your First Video with GPT

Follow these 7 steps from blank idea to finished video:

### Step 1 — Generate Your Plan with GPT
1. Copy the [All-in-One GPT Prompt](#copy-paste-all-in-one-gpt-prompt) below (also saved in [THE_LAST_THEORY_GPT_PROMPT.md](./THE_LAST_THEORY_GPT_PROMPT.md)).
2. Replace the bracketed fields in `=== BRIEF ===` (Topic, Audience/Tone, Aspect Ratio, Target Duration, Scenes, Visual Style, TTS Tool).
3. Paste it into ChatGPT (or any AI assistant). You'll get:
   - A shared visual style lock
   - Voiceover delivery instructions
   - A clean spoken script ready for both TTS and captions
   - Global THE LAST THEORY settings
   - A complete scene-by-scene breakdown with image/video prompts

### Step 2 — Generate a Clean ("Dry") Voiceover
1. Paste **Section 2 (Voiceover Profile)** and **Section 3 (Clean Spoken Script)** into your text-to-speech tool (ElevenLabs, OpenAI TTS, Google AI Studio, etc.) — or record your own mic.
2. Export as **`.mp3`, `.wav`, `.ogg`, or `.m4a`**.
3. **Important:** Keep the audio **voice only** (no background music, no heavy reverb, no baked-in sound effects). THE LAST THEORY detects silent gaps automatically — music fills those gaps and makes auto-sync less accurate.

### Step 3 — Generate Your Visuals
1. Copy each scene's **Image/Video Prompt** from **Section 5** into your image/video generator (Midjourney, Flux, Kling, Runway, Sora, Veo, etc.).
2. Generate images (`.png`, `.jpg`, `.webp`) or short video clips (`.mp4`, `.webm`, `.mov`) in the **same aspect ratio** as your project (`9:16`, `16:9`, `1:1`, or `4:5`).
3. Leave clean space near the lower third so captions stay easy to read.

### Step 4 — Upload Voiceover & Visuals in THE LAST THEORY
1. Open the **Audio** tab → click **Upload Voiceover** → pick your dry voiceover file.
   - THE LAST THEORY automatically decodes the audio, maps active speech segments and pauses, and snaps your scenes & captions.
2. Open the **Scenes** tab → click **Bulk Upload** (or drag & drop a file directly onto any scene card).
   - Add, duplicate, delete, or drag cards to reorder as many scenes as you want.
   - For video clips, you can trim `Trim Start` / `Trim End`, mute/unmute, adjust volume, and choose **Loop** or **Freeze Last Frame**.

### Step 5 — Set Up & Fine-Tune Captions
1. Open the **Captions** tab.
2. Paste the **exact same Clean Spoken Script** (Section 3) into **Narration Script**.
3. Click **Auto-Sync Pauses** (or use **Tap-to-Sync** and press `Space` in time with your audio).
4. Pick a style (`Viral Pop Karaoke`, `Crimson Thriller`, `Clean Pill Box`, or `Minimal Cinema`), font size, words per chunk, and Y position.
5. Check the **Inline Chunk Editor**:
   - Every chunk timestamp tracks the **actual live video timeline** (even after changing speeds or delays!).
   - Click any timestamp to jump the playhead straight there.
   - Use `-` / `+` (`±0.1s`) or the cyan **Pin** buttons to stamp a chunk's start/end directly to the current playhead.
   - Export matching `.SRT` or `.VTT` subtitles anytime.

### Step 6 — Dial In Pace, Transitions & Look
1. Open the **Pace** tab to check the **A/V Pace & Sync Meter**:
   - If the voiceover is longer than your scenes, click **Fit Scenes to Audio**.
   - If you want to keep your scene timing fixed, click **Auto-Pace Audio**.
   - Try one-click **Rhythm Presets** (*Viral Hook*, *Cinematic Slow*, *Build-Up Ramp*, *Breathing Cuts*) or tweak each scene individually.
2. In the **Scenes** tab, select a scene's **Camera Motion**, **Transition Out**, **Color Grade / LUT**, and **SFX Cue** (`subDrop`, `softWhoosh`, `shimmer`, `riser`, `signalLock`, `powerReturn`).

### Step 7 — Preview & Export
1. Turn on **Safe Zone** in the preview bar to confirm captions aren't covered by Reels/Shorts/TikTok buttons.
2. Open the **Export** tab → pick **Resolution** (`1080p` or `4K`), **FPS** (`24`, `30`, or `60`), **Format** (`MP4` with automatic `WebM` fallback), and **Bitrate**.
3. Click **Render & Export**. Your video downloads automatically when finished with file size and frame count shown in the confirmation toast.

---

## Copy-Paste All-in-One GPT Prompt

*(Also stored separately in [THE_LAST_THEORY_GPT_PROMPT.md](./THE_LAST_THEORY_GPT_PROMPT.md) for quick sharing.)*

```text
You are a short-form film director, scriptwriter, and voiceover director creating a complete production package for THE LAST THEORY.

=== BRIEF ===
Topic: [YOUR TOPIC]
Audience / Tone: [e.g., curious tech fans, cinematic thriller / upbeat explainer]
Aspect Ratio: [9:16 / 16:9 / 1:1 / 4:5]
Target Duration: [e.g., 30 seconds]
Scenes: [e.g., 6 scenes]
Visual Style: [e.g., photorealistic moody neon / 3D sci-fi / warm editorial]
TTS Tool: [e.g., ElevenLabs / OpenAI TTS / Google AI Studio]

=== OUTPUT ALL 5 SECTIONS IN ORDER ===

1. VISUAL CONSISTENCY LOCK
   - One reusable style suffix (lighting, color palette, lens, film look) for every image/video prompt.
   - Always include: no text, no logos, no watermarks, clean lower-third space for captions.

2. VOICEOVER PROFILE (for TTS tool)
   - Voice type, warmth/texture, speaking pace (~145 WPM), emotion curve (hook -> build -> outro).
   - Note: dry isolated voice only, no background music, no reverb, no baked-in SFX.

3. CLEAN SPOKEN SCRIPT (paste-ready for BOTH TTS and THE LAST THEORY Captions)
   - Plain spoken words only (~2.5 words/sec for [TARGET DURATION]).
   - NO [brackets], NO stage directions, NO emojis.
   - Spell out numbers/symbols as spoken ("twenty-four", not "24").
   - Use periods (.) and ellipses (...) intentionally for natural 0.3-0.6s pauses so THE LAST THEORY's 20ms RMS pause detector syncs captions and cuts cleanly.

4. GLOBAL THE LAST THEORY SETTINGS
   - Aspect Ratio: 9:16 | 16:9 | 1:1 | 4:5
   - Caption Style: viral_pop | crimson_thriller | clean_pill | minimal_cinema
   - Words per Chunk: [2-4]
   - Global Master Speed: [0.5x-2.0x]
   - Global Video Speed: [0.25x-3.0x]
   - Global Audio Speed: [0.5x-2.0x]
   - SFX Volume: [5%-20%]
   - Finale Title & Subtitle: [short closing card text]

5. SCENE-BY-SCENE BREAKDOWN (output as a table or numbered list)
   For every scene include:
   - Scene # & Label (2-4 words)
   - Duration (seconds — total must match Target Duration)
   - Spoken Line (exact slice of Section 3)
   - Image/Video Prompt (subject + action + setting + camera framing for [ASPECT RATIO] + Visual Consistency Lock)
   - Video Speed (0.25x-3.0x) | Audio Speed (0.5x-2.0x) | Audio Delay (0-0.5s)
   - Camera Motion: ken_burns_in | ken_burns_out | drift_left | drift_right | handheld | static
   - Transition Out: crossfade | hard_cut | whip_left | whip_right | whip_down | zoom_through | golden_burst | glitch_flash | fade_to_black
   - LUT: neutral | scifi_teal_orange | midnight_thriller | golden_hour | bleach_bypass | desaturated_noir
   - SFX Cue: none | subDrop | softWhoosh | shimmer | riser | signalLock | powerReturn
```

---

## Audio, Video & Pace Controls Explained

| Control | What It Does | When to Use It |
| --- | --- | --- |
| **Master Speed** (`0.5×–2.0×`) | Speeds up or slows down *everything* together (scenes, video clips, voiceover, and delays). | Making the whole reel feel faster or slower in one click. |
| **Video Pace** (`0.25×–3.0×`) | Changes only video clip & animation speed without changing the voiceover. | Slow-motion b-roll or speeding up sluggish clips. |
| **Audio Pace** (`0.5×–2.0×`) | Changes only voiceover speaking speed without changing scene cuts. | Fitting a slightly long narration into a fixed visual edit. |
| **Linked / Independent** | Locks Video & Audio multipliers together or lets them move separately. | Toggle **Independent** whenever you want separate speeds. |
| **Per-Scene Vid / Aud / Delay** | Custom speeds and `0–2.5s` audio lead-in delay for one scene. | Creating tension before a reveal or a punchy fast opening hook. |
| **Fit Scenes to Audio** | Proportionally scales all scene durations to match the voiceover length. | One-click fix when audio ends before or after your visuals. |
| **Auto-Pace Audio** | Calculates the exact Audio Pace so narration ends right on the final frame. | Keeping exact scene cut timing while eliminating drift. |
| **Fit Speed / Match Dur.** | On video clips: fits clip speed to scene length, or matches scene length to clip. | Preventing awkward cut-offs or unintended looping. |
| **Lock Captions to Audio Pace** | Keeps karaoke captions & inline timeline timestamps locked automatically. | Leave **ON** so speed/delay changes never desync subtitles. |

---

## Keyboard Shortcuts

- `Space` — Play / Pause (or stamp caption chunk during **Tap-to-Sync** mode)
- `R` — Restart playback from `00:00`
- `ArrowLeft` / `ArrowRight` — Seek `-2s` / `+2s`
- `Ctrl+Z` — Undo
- `Ctrl+Shift+Z` or `Ctrl+Y` — Redo

---

## Optional: Connect Gemini AI or Cloud Features

You can run THE LAST THEORY completely free and offline with zero API keys. If you want built-in AI troubleshooting or cloud hooks, add these to `.env.local`:

- `GEMINI_API_KEY` — Server-side fallback Gemini key *(users can also click **Connect Gemini** in the top bar to sign in via Google OAuth or paste their own key, encrypted locally with AES-GCM)*.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — Enable Google OAuth 2.0 sign-in inside the **Connect Gemini** modal.
- `ASR_API_URL`, `ASR_API_KEY` — Connect a Whisper / forced-alignment backend to `/api/asr/align`.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Ready to wire into `/api/projects`.

---

## Common Troubleshooting

- **Seeing `500 Internal Server Error` or `Cannot find module './vendor-chunks/lucide-react.js'`?**
  - This happens when `npm run build` is run while `npm run dev` is still open (both write to `.next/`).
  - Stop the dev server (`Ctrl+C`), delete `.next`, restart, and hard-refresh (`Ctrl+Shift+R`):
    ```powershell
    # Windows PowerShell
    Remove-Item -Recurse -Force .next; npm run dev
    ```
    ```bash
    # macOS / Linux
    rm -rf .next && npm run dev
    ```
- **Auto-synced captions look slightly off?**
  - Make sure your voiceover is **dry voice only** (no background music) and matches the script in the **Captions** tab.
  - You can fine-tune individual chunks directly in the **Inline Chunk Editor** using the `-` / `+` buttons or the **Pin** button at the live playhead.
- **Export downloads `.webm` instead of `.mp4`?**
  - Some browsers don't support H.264 MP4 inside `MediaRecorder`. THE LAST THEORY automatically falls back to WebM VP9/Opus so exports never fail. Use Chrome or Edge for best MP4 support.
- **Need to report or fix an issue inside the app?**
  - Click **Connect Gemini** (top bar) → **Resolve with Gemini** for a plain-English diagnosis and one-click safe auto-fixes (automatically creates an IndexedDB recovery backup first).
