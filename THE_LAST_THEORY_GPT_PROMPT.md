# THE LAST THEORY — GPT Production Prompt Template

Copy and paste the **All-in-One Master Prompt** below into ChatGPT (or any LLM) to generate a complete, THE LAST THEORY-ready production package in a single shot — visuals, clean voiceover audio, captions, pacing, transitions, color grading LUTs, and SFX cues.

---

## All-in-One Master Prompt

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

## Optional Follow-Up Prompt (Pace & Retention Review)

```text
Review the pacing of these scenes for a 9:16 retention curve.
Make Scene 1 snappier (1.2x-1.3x video speed), vary scene lengths so cuts feel dynamic,
and suggest where to add a 0.15-0.4s audioDelay before key reveals.
```

---

## How to Use GPT's Output in THE LAST THEORY

1. **Generate Voiceover (Dry Only):** Feed **Section 2 + Section 3** into your TTS tool and export as `.mp3`, `.wav`, `.ogg`, or `.m4a` with **no background music or baked-in SFX** (so 20ms RMS pause detection stays sharp).
2. **Upload Audio:** Load the voiceover in the **Audio** tab. THE LAST THEORY detects active speech segments and pauses automatically and snaps scenes/captions.
3. **Sync Captions:** Paste **Section 3** verbatim into the **Captions** tab, choose the suggested caption style, and fine-tune live video-timeline chunk bounds if needed (use the **Pin** buttons to stamp start/end to the playhead).
4. **Upload Visuals:** Generate images/videos from **Section 5** prompts and bulk upload or drag them onto scene cards in the **Scenes** tab.
5. **Tune Pace:** Apply **Sections 4 & 5** speed/delay/transition/LUT/SFX settings, then use **Pace → Fit Scenes to Audio** or **Auto-Pace Audio** if the narration runs slightly long or short.
6. **Export:** Render from the **Export** tab (1080p/4K, MP4 H.264 with automatic WebM VP9/Opus fallback).
