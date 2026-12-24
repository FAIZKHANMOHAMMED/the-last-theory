import type { SfxCueType } from "@/types/studio";

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Procedural Web Audio synthesizer for cinematic SFX cues.
 * Zero external audio assets required; routes cleanly to any destination (speakers or MediaStreamDestination).
 */
export function triggerSfxCue(
  ctx: AudioContext,
  destination: AudioNode,
  cue: SfxCueType,
  masterVolume = 0.17,
  startTime?: number
): void {
  if (cue === "none" || masterVolume <= 0.001) return;
  const now = startTime ?? ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(destination);

  switch (cue) {
    case "subDrop": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.95);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(masterVolume * 2.2, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 1.1);
      break;
    }

    case "softWhoosh": {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.75);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.8, now);
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.28);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.7);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(masterVolume * 1.4, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      noise.connect(filter);
      filter.connect(gain);
      noise.start(now);
      noise.stop(now + 0.74);
      break;
    }

    case "shimmer": {
      const freqs = [587.33, 880, 1174.66, 1760];
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(masterVolume * 0.85, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.018, now + 1.3);
        const partialGain = ctx.createGain();
        partialGain.gain.value = 1 / (idx + 1.4);
        osc.connect(partialGain);
        partialGain.connect(gain);
        osc.start(now);
        osc.stop(now + 1.4);
      });
      break;
    }

    case "riser": {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 1.15);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(3800, now + 1.1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(masterVolume * 1.1, now + 1.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.24);
      osc.connect(filter);
      filter.connect(gain);
      osc.start(now);
      osc.stop(now + 1.26);
      break;
    }

    case "signalLock": {
      const notes = [1046.5, 1396.91, 1567.98];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = "square";
        const t = now + i * 0.065;
        osc.frequency.setValueAtTime(f, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(masterVolume * 0.45, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        osc.connect(g);
        g.connect(destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });
      gain.disconnect();
      break;
    }

    case "powerReturn": {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(48, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(110, now + 1.05);
      const sub = ctx.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(64, now);
      sub.frequency.exponentialRampToValueAtTime(128, now + 0.5);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(masterVolume * 1.6, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);
      osc.connect(gain);
      sub.connect(gain);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 1.15);
      sub.stop(now + 1.15);
      break;
    }
  }
}
