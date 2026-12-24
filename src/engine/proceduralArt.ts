import type { ProceduralArtPreset } from "@/types/studio";

/**
 * High-aesthetic procedural motion-graphics canvas backdrops.
 * Renders cleanly at any aspect ratio (9:16, 16:9, 1:1, 4:5) with zero external dependencies.
 */
export function renderProceduralArt(
  ctx: CanvasRenderingContext2D,
  preset: ProceduralArtPreset,
  width: number,
  height: number,
  time: number
): void {
  ctx.save();
  const minDim = Math.min(width, height);
  const cx = width * 0.5;
  const cy = height * 0.5;

  switch (preset) {
    case "cosmic_nebula": {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "#050711");
      bg.addColorStop(0.55, "#110b29");
      bg.addColorStop(1, "#070912");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Animated nebula clouds
      const blobs = [
        { x: 0.32 + Math.sin(time * 0.35) * 0.12, y: 0.36 + Math.cos(time * 0.25) * 0.08, r: 0.62, c: "rgba(124, 58, 237, 0.34)" },
        { x: 0.72 + Math.cos(time * 0.28) * 0.1, y: 0.62 + Math.sin(time * 0.32) * 0.1, r: 0.56, c: "rgba(245, 158, 11, 0.26)" },
        { x: 0.5 + Math.sin(time * 0.2) * 0.15, y: 0.24 + Math.sin(time * 0.4) * 0.06, r: 0.45, c: "rgba(6, 182, 212, 0.22)" },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x * width, b.y * height, 0, b.x * width, b.y * height, b.r * minDim);
        g.addColorStop(0, b.c);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // Starfield
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      for (let i = 0; i < 65; i++) {
        const sx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
        const sy = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + i * 1.7));
        ctx.globalAlpha = twinkle * 0.85;
        ctx.beginPath();
        ctx.arc(sx * width, ((sy + time * 0.004 * (1 + (i % 3))) % 1) * height, 1.2 + (i % 3) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "cyber_grid": {
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, "#040813");
      bg.addColorStop(0.52, "#071a2b");
      bg.addColorStop(1, "#02050c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const horizonY = height * 0.56;
      const sunGrad = ctx.createRadialGradient(cx, horizonY, 0, cx, horizonY, minDim * 0.36);
      sunGrad.addColorStop(0, "rgba(34, 211, 238, 0.55)");
      sunGrad.addColorStop(0.5, "rgba(14, 116, 144, 0.2)");
      sunGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, width, height);

      // Perspective grid lines
      ctx.strokeStyle = "rgba(34, 211, 238, 0.32)";
      ctx.lineWidth = Math.max(1, minDim * 0.0022);
      const speedOffset = (time * 0.6) % 1;
      for (let i = 0; i < 14; i++) {
        const p = (i + speedOffset) / 14;
        const y = horizonY + Math.pow(p, 2.15) * (height - horizonY);
        ctx.globalAlpha = p * 0.9;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.4;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * width * 0.035, horizonY);
        ctx.lineTo(cx + i * width * 0.24, height);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Floating telemetry rings
      ctx.strokeStyle = "rgba(103, 232, 249, 0.25)";
      ctx.lineWidth = Math.max(1.5, minDim * 0.003);
      ctx.beginPath();
      ctx.arc(cx, height * 0.38, minDim * (0.16 + Math.sin(time * 1.1) * 0.012), time * 0.5, time * 0.5 + Math.PI * 1.45);
      ctx.stroke();
      break;
    }

    case "golden_horizon": {
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, "#120905");
      bg.addColorStop(0.45, "#421e0a");
      bg.addColorStop(0.7, "#b45309");
      bg.addColorStop(1, "#0f0906");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const sunY = height * (0.48 + Math.sin(time * 0.22) * 0.02);
      const glow = ctx.createRadialGradient(cx, sunY, 0, cx, sunY, minDim * 0.52);
      glow.addColorStop(0, "rgba(254, 243, 199, 0.92)");
      glow.addColorStop(0.28, "rgba(251, 191, 36, 0.55)");
      glow.addColorStop(0.6, "rgba(217, 119, 6, 0.16)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Cinematic silhouette mountain waves
      ctx.fillStyle = "rgba(15, 9, 6, 0.85)";
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += width / 24) {
        const y =
          height * 0.68 +
          Math.sin(x * 0.0045 + time * 0.15) * height * 0.045 +
          Math.cos(x * 0.011) * height * 0.025;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Horizontal anamorphic streak
      const streak = ctx.createLinearGradient(0, sunY, width, sunY);
      streak.addColorStop(0, "rgba(251,191,36,0)");
      streak.addColorStop(0.5, "rgba(254,240,138,0.45)");
      streak.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = streak;
      ctx.fillRect(0, sunY - minDim * 0.006, width, minDim * 0.012);
      break;
    }

    case "noir_rain": {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "#05070b");
      bg.addColorStop(0.5, "#111827");
      bg.addColorStop(1, "#030407");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const spot = ctx.createRadialGradient(
        width * (0.5 + Math.sin(time * 0.3) * 0.15),
        height * 0.2,
        0,
        cx,
        height * 0.55,
        minDim * 0.72
      );
      spot.addColorStop(0, "rgba(203, 213, 225, 0.26)");
      spot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = "rgba(226, 232, 240, 0.22)";
      ctx.lineWidth = Math.max(1, minDim * 0.0018);
      for (let i = 0; i < 90; i++) {
        const seed = ((Math.sin(i * 91.7) * 43758.5453) % 1 + 1) % 1;
        const speed = 0.7 + (i % 5) * 0.25;
        const x = seed * width;
        const y = (((i * 0.13 + time * speed) % 1.2) - 0.1) * height;
        const len = minDim * (0.04 + (i % 4) * 0.018);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.14, y + len);
        ctx.stroke();
      }
      break;
    }

    case "aurora_pulse": {
      ctx.fillStyle = "#03090e";
      ctx.fillRect(0, 0, width, height);

      for (let band = 0; band < 4; band++) {
        ctx.beginPath();
        const baseY = height * (0.28 + band * 0.14);
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += width / 20) {
          const wave =
            Math.sin(x * 0.004 + time * (0.55 + band * 0.15) + band * 1.4) * height * 0.09 +
            Math.cos(x * 0.009 - time * 0.35 + band) * height * 0.04;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, baseY - height * 0.1, 0, height);
        if (band % 2 === 0) {
          g.addColorStop(0, "rgba(16, 185, 129, 0.28)");
          g.addColorStop(1, "rgba(3, 9, 14, 0)");
        } else {
          g.addColorStop(0, "rgba(34, 211, 238, 0.24)");
          g.addColorStop(1, "rgba(3, 9, 14, 0)");
        }
        ctx.fillStyle = g;
        ctx.fill();
      }
      break;
    }

    case "signal_static": {
      ctx.fillStyle = "#0a0409";
      ctx.fillRect(0, 0, width, height);

      const g1 = ctx.createRadialGradient(width * 0.3, height * 0.4, 0, width * 0.3, height * 0.4, minDim * 0.55);
      g1.addColorStop(0, "rgba(225, 29, 72, 0.38)");
      g1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(width * 0.72, height * 0.62, 0, width * 0.72, height * 0.62, minDim * 0.52);
      g2.addColorStop(0, "rgba(56, 189, 248, 0.32)");
      g2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Scanlines & glitch bars
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      const scanSpacing = Math.max(4, Math.floor(minDim * 0.012));
      for (let y = 0; y < height; y += scanSpacing) {
        ctx.fillRect(0, y, width, 1);
      }
      for (let i = 0; i < 6; i++) {
        const y = (((Math.sin(time * 3.1 + i * 7.2) + 1) * 0.5) * height);
        const h = minDim * (0.008 + (i % 3) * 0.012);
        ctx.fillStyle = i % 2 === 0 ? "rgba(244,63,94,0.22)" : "rgba(34,211,238,0.2)";
        ctx.fillRect(0, y, width, h);
      }
      break;
    }

    case "quantum_core": {
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.9);
      bg.addColorStop(0, "#1d103d");
      bg.addColorStop(0.5, "#0a071a");
      bg.addColorStop(1, "#03040a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Concentric rotating orbital ellipses
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time * (0.35 + i * 0.14) * (i % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = i % 2 === 0 ? "rgba(167, 139, 250, 0.45)" : "rgba(245, 158, 11, 0.35)";
        ctx.lineWidth = Math.max(1.5, minDim * 0.003);
        ctx.beginPath();
        ctx.ellipse(0, 0, minDim * (0.18 + i * 0.07), minDim * (0.08 + i * 0.028), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.14);
      core.addColorStop(0, "rgba(255,255,255,0.9)");
      core.addColorStop(0.4, "rgba(139,92,246,0.55)");
      core.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, width, height);
      break;
    }

    case "obsidian_drift":
    default: {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "#050608");
      bg.addColorStop(0.5, "#0f172a");
      bg.addColorStop(1, "#050608");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const accent = ctx.createRadialGradient(
        cx + Math.sin(time * 0.35) * width * 0.2,
        cy + Math.cos(time * 0.25) * height * 0.18,
        0,
        cx,
        cy,
        minDim * 0.65
      );
      accent.addColorStop(0, "rgba(245, 158, 11, 0.22)");
      accent.addColorStop(0.6, "rgba(30, 41, 59, 0.15)");
      accent.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, width, height);
      break;
    }
  }

  ctx.restore();
}
