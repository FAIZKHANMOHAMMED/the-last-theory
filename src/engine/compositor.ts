import { ASPECT_RATIOS, getOutputDimensions } from "@/lib/constants";
import { getEffectiveVideoSpeed, getVoiceoverOffsetAtTimeline } from "@/lib/pacing";
import type {
  CaptionChunk,
  ColorGrade,
  ReelForgeProject,
  Scene,
} from "@/types/studio";
import {
  clamp,
  easeInOutCubic,
  easeOutQuart,
  getSceneRanges,
  getTotalTimelineDuration,
} from "@/lib/utils";
import { renderProceduralArt } from "./proceduralArt";

interface DustParticle {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  alpha: number;
  depth: number;
}

export interface CompositorCallbacks {
  onMediaError?: (sceneId: string, message: string) => void;
}

interface CachedCaptionLayout {
  key: string;
  font: string;
  spaceW: number;
  widest: number;
  lineH: number;
  blockH: number;
  lines: Array<{
    lineW: number;
    words: Array<{
      text: string;
      label: string;
      start: number;
      end: number;
      width: number;
    }>;
  }>;
}

/**
 * Offscreen Double-Buffered HTML5 Canvas 2D Compositor (`offA` / `offB`).
 * Scales cleanly from preview resolution up to 1080p and 4K via normalized virtual coordinates.
 */
export class ReelForgeCompositor {
  private offA: HTMLCanvasElement;
  private offB: HTMLCanvasElement;
  private ctxA: CanvasRenderingContext2D;
  private ctxB: CanvasRenderingContext2D;

  private grainCanvas: HTMLCanvasElement;
  private grainPattern: CanvasPattern | null = null;
  private dust: DustParticle[] = [];

  private imageCache = new Map<string, HTMLImageElement>();
  private videoCache = new Map<string, HTMLVideoElement>();
  private captionLayoutCache: CachedCaptionLayout | null = null;
  private vignetteCache = new WeakMap<CanvasRenderingContext2D, { key: string; grad: CanvasGradient }>();
  private callbacks: CompositorCallbacks = {};

  constructor(callbacks?: CompositorCallbacks) {
    if (callbacks) this.callbacks = callbacks;
    this.offA = document.createElement("canvas");
    this.offB = document.createElement("canvas");
    this.ctxA = this.offA.getContext("2d", { alpha: false })!;
    this.ctxB = this.offB.getContext("2d", { alpha: false })!;
    this.grainCanvas = this.createFilmGrainTile(192);
    this.initDust();
  }

  public setCallbacks(callbacks: CompositorCallbacks): void {
    this.callbacks = callbacks;
  }

  private createFilmGrainTile(size: number): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 28;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  private initDust(): void {
    this.dust = Array.from({ length: 42 }, (_, i) => ({
      x: ((Math.sin(i * 45.23) * 43758.5453) % 1 + 1) % 1,
      y: ((Math.sin(i * 93.17) * 43758.5453) % 1 + 1) % 1,
      size: 1.2 + (i % 4) * 1.15,
      speedX: (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.004),
      speedY: -(0.012 + (i % 6) * 0.005),
      alpha: 0.14 + (i % 5) * 0.07,
      depth: 0.5 + (i % 3) * 0.35,
    }));
  }

  private ensureBuffers(w: number, h: number): void {
    if (this.offA.width !== w || this.offA.height !== h) {
      this.offA.width = w;
      this.offA.height = h;
    }
    if (this.offB.width !== w || this.offB.height !== h) {
      this.offB.width = w;
      this.offB.height = h;
    }
  }

  public syncMediaElements(project: ReelForgeProject): void {
    const activeUrls = new Set<string>();

    for (const scene of project.scenes) {
      const url = scene.media.objectUrl || scene.media.embeddedDataUrl;
      if (!url) continue;
      activeUrls.add(url);

      if (scene.media.type === "image") {
        if (!this.imageCache.has(url)) {
          const img = new Image();
          if (url.startsWith("http://") || url.startsWith("https://")) {
            img.crossOrigin = "anonymous";
          }
          img.onerror = () => {
            this.callbacks.onMediaError?.(scene.id, `Failed to load image for "${scene.label}".`);
          };
          img.src = url;
          this.imageCache.set(url, img);
        }
      } else if (scene.media.type === "video") {
        if (!this.videoCache.has(url)) {
          const video = document.createElement("video");
          if (url.startsWith("http://") || url.startsWith("https://")) {
            video.crossOrigin = "anonymous";
          }
          video.playsInline = true;
          video.preload = "auto";
          video.muted = scene.media.video.muted;
          video.onerror = () => {
            if (!video.getAttribute("src")) return;
            const errDetail = video.error?.message || "Unsupported or corrupted video codec";
            this.callbacks.onMediaError?.(
              scene.id,
              `${errDetail} in "${scene.label}".`
            );
          };
          video.src = url;
          this.videoCache.set(url, video);
        } else {
          const video = this.videoCache.get(url)!;
          video.muted = scene.media.video.muted;
          video.volume = clamp(scene.media.video.volume, 0, 1);
        }
      }
    }

    // Pause inactive video clips to keep memory & CPU silky smooth
    for (const [url, video] of this.videoCache.entries()) {
      if (!activeUrls.has(url)) {
        video.onerror = null;
        video.pause();
        video.removeAttribute("src");
        try {
          video.load();
        } catch {
          // ignore
        }
        this.videoCache.delete(url);
      }
    }
    for (const [url] of this.imageCache.entries()) {
      if (!activeUrls.has(url)) {
        this.imageCache.delete(url);
      }
    }
  }

  public pauseAllVideos(exceptSceneUrl?: string): void {
    for (const [url, video] of this.videoCache.entries()) {
      if (url !== exceptSceneUrl && !video.paused) {
        video.pause();
      }
    }
  }

  /**
   * Pre-warms image and video elements before starting export so frame 0 and early
   * scene cuts render immediately without black frames or decoder stalls.
   */
  public async prepareForExport(project: ReelForgeProject): Promise<void> {
    this.syncMediaElements(project);
    const tasks: Promise<void>[] = [];

    for (const scene of project.scenes) {
      const url = scene.media.objectUrl || scene.media.embeddedDataUrl;
      if (!url) continue;

      if (scene.media.type === "image") {
        const img = this.imageCache.get(url);
        if (img && !img.complete) {
          tasks.push(
            new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, 1500);
              const done = () => {
                clearTimeout(timer);
                resolve();
              };
              img.addEventListener("load", done, { once: true });
              img.addEventListener("error", done, { once: true });
            })
          );
        }
      } else if (scene.media.type === "video") {
        const video = this.videoCache.get(url);
        if (!video) continue;
        const trimStart = Math.max(0, scene.media.video.trimStart || 0);
        tasks.push(
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 1800);
            const finish = () => {
              clearTimeout(timer);
              resolve();
            };
            const doSeek = () => {
              if (Math.abs(video.currentTime - trimStart) <= 0.08) {
                finish();
                return;
              }
              video.addEventListener("seeked", finish, { once: true });
              try {
                video.currentTime = trimStart;
              } catch {
                finish();
              }
            };
            if (video.readyState >= 2) {
              doSeek();
            } else {
              video.addEventListener("canplay", doSeek, { once: true });
              video.addEventListener("error", finish, { once: true });
            }
          })
        );
      }
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }

  private drawMediaCover(
    ctx: CanvasRenderingContext2D,
    source: HTMLImageElement | HTMLVideoElement,
    srcW: number,
    srcH: number,
    destW: number,
    destH: number,
    watermarkCropPct: number
  ): void {
    if (srcW <= 0 || srcH <= 0) return;
    // Apply corner watermark crop by trimming edges inward evenly
    const cropFrac = clamp(watermarkCropPct, 0, 15) / 100;
    const cropX = srcW * cropFrac * 0.5;
    const cropY = srcH * cropFrac * 0.5;
    const effSrcW = Math.max(1, srcW - cropX * 2);
    const effSrcH = Math.max(1, srcH - cropY * 2);

    const srcRatio = effSrcW / effSrcH;
    const destRatio = destW / destH;
    let sx = cropX;
    let sy = cropY;
    let sw = effSrcW;
    let sh = effSrcH;

    if (srcRatio > destRatio) {
      sw = effSrcH * destRatio;
      sx = cropX + (effSrcW - sw) * 0.5;
    } else {
      sh = effSrcW / destRatio;
      sy = cropY + (effSrcH - sh) * 0.5;
    }
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, destW, destH);
  }

  private applyCameraTransform(
    ctx: CanvasRenderingContext2D,
    motion: Scene["cameraMotion"],
    progress: number,
    w: number,
    h: number,
    time: number
  ): void {
    const p = easeInOutCubic(progress);
    let scale = 1.04;
    let tx = 0;
    let ty = 0;
    let rot = 0;

    switch (motion) {
      case "ken_burns_in":
        scale = 1.02 + p * 0.14;
        break;
      case "ken_burns_out":
        scale = 1.16 - p * 0.13;
        break;
      case "drift_left":
        scale = 1.12;
        tx = (0.04 - p * 0.08) * w;
        break;
      case "drift_right":
        scale = 1.12;
        tx = (-0.04 + p * 0.08) * w;
        break;
      case "handheld":
        scale = 1.08;
        tx = Math.sin(time * 2.1) * w * 0.009 + Math.cos(time * 3.7) * w * 0.004;
        ty = Math.cos(time * 1.8) * h * 0.008 + Math.sin(time * 2.9) * h * 0.004;
        rot = Math.sin(time * 1.3) * 0.008;
        break;
      case "static":
      default:
        scale = 1.0;
        break;
    }

    ctx.translate(w * 0.5 + tx, h * 0.5 + ty);
    if (rot !== 0) ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.translate(-w * 0.5, -h * 0.5);
  }

  private buildCssFilter(grade: ColorGrade): string {
    const b = clamp(grade.brightness, 0.4, 1.8).toFixed(2);
    const c = clamp(grade.contrast, 0.4, 2.0).toFixed(2);
    const s = clamp(grade.saturation, 0, 2.2).toFixed(2);
    const warm = grade.temperature;
    const sepia = warm > 0 ? clamp(warm / 260, 0, 0.45).toFixed(2) : "0";
    const hue = warm < 0 ? Math.round((warm / 100) * 18) : 0;
    return `brightness(${b}) contrast(${c}) saturate(${s}) sepia(${sepia}) hue-rotate(${hue}deg)`;
  }

  private renderSceneToBuffer(
    ctx: CanvasRenderingContext2D,
    project: ReelForgeProject,
    scene: Scene,
    w: number,
    h: number,
    localTime: number,
    sceneProgress: number,
    globalTime: number,
    watermarkCrop: number,
    isPlaying: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = "#06070b";
    ctx.fillRect(0, 0, w, h);

    // Camera motion + color grading filter
    this.applyCameraTransform(ctx, scene.cameraMotion, sceneProgress, w, h, globalTime);
    ctx.filter = this.buildCssFilter(scene.grade);

    const cropPct = Math.max(watermarkCrop, scene.watermarkCrop || 0);
    const effectiveVideoRate = getEffectiveVideoSpeed(scene, project);
    const mediaUrl = scene.media.objectUrl || scene.media.embeddedDataUrl;
    let drewMedia = false;

    if (scene.media.type === "image" && mediaUrl) {
      const img = this.imageCache.get(mediaUrl);
      if (img && img.complete && img.naturalWidth > 0) {
        this.drawMediaCover(ctx, img, img.naturalWidth, img.naturalHeight, w, h, cropPct);
        drewMedia = true;
      }
    } else if (scene.media.type === "video" && mediaUrl) {
      const video = this.videoCache.get(mediaUrl);
      if (video && video.readyState >= 2) {
        const trimStart = Math.max(0, scene.media.video.trimStart || 0);
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
        const trimEnd =
          scene.media.video.trimEnd && scene.media.video.trimEnd > trimStart
            ? Math.min(scene.media.video.trimEnd, dur)
            : dur;
        const clipLen = Math.max(0.1, trimEnd - trimStart);
        const scaled = localTime * effectiveVideoRate;
        const targetTime =
          scene.media.video.loopOrFreeze === "loop"
            ? trimStart + (scaled % clipLen)
            : Math.min(trimEnd - 0.04, trimStart + scaled);

        video.playbackRate = clamp(effectiveVideoRate, 0.25, 4.0);
        video.muted = scene.media.video.muted;
        // Wider drift tolerance during continuous playback prevents stalling the video decoder with constant seeks
        const seekTolerance = isPlaying ? 0.38 : 0.12;
        if (Math.abs(video.currentTime - targetTime) > seekTolerance) {
          try {
            video.currentTime = targetTime;
          } catch {
            // ignore seek contention
          }
        }
        if (isPlaying && video.paused) {
          void video.play().catch(() => {});
        } else if (!isPlaying && !video.paused) {
          video.pause();
        }
        this.drawMediaCover(ctx, video, video.videoWidth, video.videoHeight, w, h, cropPct);
        drewMedia = true;
      }
    }

    if (!drewMedia) {
      renderProceduralArt(
        ctx,
        scene.media.proceduralPreset,
        w,
        h,
        globalTime * effectiveVideoRate
      );
    }

    ctx.filter = "none";
    ctx.restore();

    // Temperature tint wash for cinematic teal/orange or warm push
    if (Math.abs(scene.grade.temperature) > 8) {
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      const alpha = Math.min(0.28, Math.abs(scene.grade.temperature) / 280);
      ctx.fillStyle =
        scene.grade.temperature > 0
          ? `rgba(251, 146, 60, ${alpha})`
          : `rgba(14, 165, 233, ${alpha})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Per-scene Vignette (cached per context to remain 100% spec-safe across offA/offB)
    if (scene.grade.vignette > 0.01) {
      ctx.save();
      const vRounded = Math.round(clamp(scene.grade.vignette, 0, 1) * 50) / 50;
      const vKey = `${w}x${h}_${vRounded}`;
      const cached = this.vignetteCache.get(ctx);
      let grad: CanvasGradient;
      if (cached && cached.key === vKey) {
        grad = cached.grad;
      } else {
        grad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.26,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.78
        );
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, `rgba(0,0,0,${clamp(vRounded * 0.85, 0, 0.9)})`);
        this.vignetteCache.set(ctx, { key: vKey, grad });
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  private drawTransition(
    ctx: CanvasRenderingContext2D,
    fromCanvas: HTMLCanvasElement,
    toCanvas: HTMLCanvasElement,
    transition: Scene["transitionOut"],
    progress: number,
    w: number,
    h: number
  ): void {
    const p = easeInOutCubic(progress);
    ctx.save();

    switch (transition) {
      case "hard_cut":
        ctx.drawImage(p < 0.5 ? fromCanvas : toCanvas, 0, 0, w, h);
        break;

      case "whip_left":
        ctx.drawImage(fromCanvas, -w * p, 0, w, h);
        ctx.drawImage(toCanvas, w * (1 - p), 0, w, h);
        break;

      case "whip_right":
        ctx.drawImage(fromCanvas, w * p, 0, w, h);
        ctx.drawImage(toCanvas, -w * (1 - p), 0, w, h);
        break;

      case "whip_down":
        ctx.drawImage(fromCanvas, 0, h * p, w, h);
        ctx.drawImage(toCanvas, 0, -h * (1 - p), w, h);
        break;

      case "zoom_through": {
        const sOut = 1 + p * 0.45;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(sOut, sOut);
        ctx.drawImage(fromCanvas, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();

        const sIn = 0.78 + p * 0.22;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(sIn, sIn);
        ctx.drawImage(toCanvas, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
        break;
      }

      case "golden_burst": {
        ctx.drawImage(p < 0.5 ? fromCanvas : toCanvas, 0, 0, w, h);
        const flash = Math.sin(progress * Math.PI);
        const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
        g.addColorStop(0, `rgba(255, 250, 220, ${flash * 0.96})`);
        g.addColorStop(0.5, `rgba(245, 158, 11, ${flash * 0.65})`);
        g.addColorStop(1, `rgba(180, 83, 9, ${flash * 0.2})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "glitch_flash": {
        const base = p < 0.5 ? fromCanvas : toCanvas;
        ctx.drawImage(base, 0, 0, w, h);
        const intensity = Math.sin(progress * Math.PI);
        const shift = w * 0.035 * intensity * (Math.random() > 0.5 ? 1 : -1);
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.55 * intensity;
        ctx.drawImage(toCanvas, shift, 0, w, h);
        ctx.globalAlpha = 0.35 * intensity;
        ctx.fillStyle = Math.random() > 0.5 ? "rgba(244,63,94,0.6)" : "rgba(34,211,238,0.6)";
        const bandY = Math.random() * h;
        ctx.fillRect(0, bandY, w, h * 0.08 * intensity);
        ctx.globalCompositeOperation = "source-over";
        break;
      }

      case "fade_to_black": {
        if (progress < 0.5) {
          ctx.drawImage(fromCanvas, 0, 0, w, h);
          ctx.fillStyle = `rgba(0,0,0,${progress * 2})`;
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.drawImage(toCanvas, 0, 0, w, h);
          ctx.fillStyle = `rgba(0,0,0,${(1 - progress) * 2})`;
          ctx.fillRect(0, 0, w, h);
        }
        break;
      }

      case "crossfade":
      default:
        ctx.drawImage(fromCanvas, 0, 0, w, h);
        ctx.globalAlpha = p;
        ctx.drawImage(toCanvas, 0, 0, w, h);
        break;
    }

    ctx.restore();
  }

  private drawParallaxDust(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
    ctx.save();
    for (const d of this.dust) {
      const px = (((d.x + time * d.speedX * d.depth) % 1) + 1) % 1;
      const py = (((d.y + time * d.speedY * d.depth) % 1) + 1) % 1;
      ctx.globalAlpha = d.alpha * (0.65 + 0.35 * Math.sin(time * 2 + d.x * 20));
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(px * w, py * h, (d.size / 1080) * Math.min(w, h) * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, time: number): void {
    if (amount <= 0.01) return;
    if (!this.grainPattern) {
      this.grainPattern = ctx.createPattern(this.grainCanvas, "repeat");
    }
    if (!this.grainPattern) return;
    ctx.save();
    ctx.globalAlpha = clamp(amount * 0.9, 0, 0.85);
    const ox = Math.floor(Math.sin(time * 47.3) * 64);
    const oy = Math.floor(Math.cos(time * 61.7) * 64);
    ctx.translate(ox, oy);
    ctx.fillStyle = this.grainPattern;
    ctx.fillRect(-ox, -oy, w + 128, h + 128);
    ctx.restore();
  }

  private drawCaptions(
    ctx: CanvasRenderingContext2D,
    project: ReelForgeProject,
    chunk: CaptionChunk,
    time: number,
    w: number,
    h: number
  ): void {
    const { captions } = project;
    if (!captions.enabled || !chunk.text.trim()) return;

    const spec = ASPECT_RATIOS[project.aspectRatio];
    const baseScale = Math.min(w, h) / 1080;
    const fontSize = Math.round(captions.fontSize * baseScale * spec.captionScale);
    const centerX = w * 0.5;
    const centerY = (clamp(captions.yPosition, 10, 92) / 100) * h;

    const fontWeight = captions.style === "minimal_cinema" ? 600 : 800;
    const fontFamily =
      captions.style === "minimal_cinema"
        ? `"Inter", system-ui, sans-serif`
        : `"Space Grotesk", "Inter", system-ui, sans-serif`;
    const font = `${fontWeight} ${fontSize}px ${fontFamily}`;

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = font;

    // Cache wrapped caption layout & word widths so measureText runs once per chunk (invalidates on text/timing/style edits)
    const layoutKey = `${chunk.id}|${chunk.start}|${chunk.end}|${chunk.text}|${w}x${h}|${fontSize}|${captions.style}|${captions.uppercase ? 1 : 0}`;
    let layout = this.captionLayoutCache;
    if (!layout || layout.key !== layoutKey) {
      const displayWords = chunk.words.length
        ? chunk.words
        : [{ text: chunk.text, start: chunk.start, end: chunk.end }];
      const measuredWords = displayWords.map((wd) => {
        const label = captions.uppercase ? wd.text.toUpperCase() : wd.text;
        return {
          ...wd,
          label,
          width: ctx.measureText(label).width,
        };
      });

      const spaceW = ctx.measureText(" ").width * 1.15;
      const maxLineW = w * 0.84;

      const rawLines: Array<typeof measuredWords> = [[]];
      let currentW = 0;
      for (const wd of measuredWords) {
        const lastLine = rawLines[rawLines.length - 1];
        if (lastLine.length > 0 && currentW + spaceW + wd.width > maxLineW) {
          rawLines.push([wd]);
          currentW = wd.width;
        } else {
          currentW += (lastLine.length > 0 ? spaceW : 0) + wd.width;
          lastLine.push(wd);
        }
      }

      const lines = rawLines.map((ln) => ({
        words: ln,
        lineW: ln.reduce((acc, wd, i) => acc + wd.width + (i > 0 ? spaceW : 0), 0),
      }));
      const widest = lines.reduce((max, ln) => Math.max(max, ln.lineW), 0);
      const lineH = fontSize * 1.24;
      const blockH = lines.length * lineH;

      layout = { key: layoutKey, font, spaceW, widest, lineH, blockH, lines };
      this.captionLayoutCache = layout;
    }

    const { spaceW, widest, lineH, blockH, lines } = layout;
    const blockTop = centerY - blockH * 0.5;

    // Pill box background for Clean Pill Box style
    if (captions.style === "clean_pill") {
      const padX = fontSize * 0.52;
      const padY = fontSize * 0.28;
      const rx = centerX - widest * 0.5 - padX;
      const ry = blockTop - padY;
      const rw = widest + padX * 2;
      const rh = blockH + padY * 2;
      const r = Math.min(28 * baseScale, rh * 0.36);
      ctx.fillStyle = "rgba(8, 12, 20, 0.82)";
      ctx.strokeStyle = "rgba(34, 211, 238, 0.42)";
      ctx.lineWidth = Math.max(2, 2.5 * baseScale);
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, r);
      ctx.fill();
      ctx.stroke();
    }

    lines.forEach((line, lineIdx) => {
      let cursorX = centerX - line.lineW * 0.5;
      const y = blockTop + lineIdx * lineH + lineH * 0.5;

      for (const wd of line.words) {
        const mw = wd.width;
        const isActive = time >= wd.start - 0.03 && time <= wd.end + 0.08;
        const isPast = time > wd.end + 0.08;
        const wordCx = cursorX + mw * 0.5;

        ctx.save();
        if (captions.style === "viral_pop") {
          const popScale = isActive ? 1.12 : 1.0;
          ctx.translate(wordCx, y);
          ctx.scale(popScale, popScale);
          ctx.translate(-wordCx, -y);
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(4, fontSize * 0.17);
          ctx.strokeStyle = "rgba(0,0,0,0.92)";
          ctx.strokeText(wd.label, cursorX, y);
          ctx.fillStyle = isActive ? "#fbbf24" : isPast ? "#ffffff" : "rgba(255,255,255,0.84)";
          ctx.fillText(wd.label, cursorX, y);
        } else if (captions.style === "crimson_thriller") {
          ctx.shadowColor = isActive ? "rgba(244, 63, 94, 0.9)" : "rgba(0, 0, 0, 0.95)";
          ctx.shadowBlur = isActive ? 26 * baseScale : 14 * baseScale;
          ctx.lineWidth = Math.max(3, fontSize * 0.1);
          ctx.strokeStyle = "rgba(10, 4, 8, 0.9)";
          ctx.strokeText(wd.label, cursorX, y);
          ctx.fillStyle = isActive ? "#fb7185" : "#f8fafc";
          ctx.fillText(wd.label, cursorX, y);
        } else if (captions.style === "clean_pill") {
          ctx.fillStyle = isActive ? "#22d3ee" : isPast ? "#f8fafc" : "rgba(226,232,240,0.78)";
          ctx.fillText(wd.label, cursorX, y);
        } else {
          // minimal_cinema
          ctx.shadowColor = "rgba(0,0,0,0.78)";
          ctx.shadowBlur = 12 * baseScale;
          ctx.fillStyle = isActive ? "#ffffff" : "rgba(248,250,252,0.72)";
          ctx.fillText(wd.label, cursorX, y);
          if (isActive) {
            ctx.fillStyle = "#f59e0b";
            ctx.fillRect(cursorX, y + fontSize * 0.52, mw, Math.max(2, 3.5 * baseScale));
          }
        }
        ctx.restore();
        cursorX += mw + spaceW;
      }
    });

    ctx.restore();
  }

  private drawFinale(
    ctx: CanvasRenderingContext2D,
    project: ReelForgeProject,
    progress: number,
    w: number,
    h: number
  ): void {
    const p = clamp(progress, 0, 1);
    const fadeIn = easeOutQuart(Math.min(1, p * 2.4));
    const fadeOut = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
    const alpha = clamp(fadeIn * fadeOut, 0, 1);
    const base = Math.min(w, h) / 1080;

    ctx.save();
    ctx.fillStyle = "#040508";
    ctx.fillRect(0, 0, w, h);

    // Subtle amber radial aura
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.min(w, h) * 0.48);
    g.addColorStop(0, `rgba(245, 158, 11, ${0.18 * alpha})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font = `800 ${Math.round(72 * base)}px "Space Grotesk", "Inter", sans-serif`;
    ctx.fillStyle = "#f8fafc";
    const rawFinale = project.exportSettings.finaleTitle?.trim() ?? "";
    const finaleLabel =
      !rawFinale || /^reelforge(\s+studio)?$/i.test(rawFinale) ? "THE LAST THEORY" : rawFinale;
    ctx.fillText(finaleLabel, w * 0.5, h * 0.48);

    // Accent bar
    const barW = 140 * base * fadeIn;
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(w * 0.5 - barW * 0.5, h * 0.545, barW, Math.max(2, 4 * base));

    if (project.exportSettings.finaleSubtitle) {
      ctx.font = `500 ${Math.round(28 * base)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
      ctx.fillText(project.exportSettings.finaleSubtitle, w * 0.5, h * 0.595);
    }

    ctx.restore();
  }

  private drawSafeZoneOverlay(
    ctx: CanvasRenderingContext2D,
    project: ReelForgeProject,
    w: number,
    h: number
  ): void {
    const { safeZone } = ASPECT_RATIOS[project.aspectRatio];
    const top = (safeZone.topPct / 100) * h;
    const bottom = h - (safeZone.bottomPct / 100) * h;
    const left = (safeZone.leftPct / 100) * w;
    const right = w - (safeZone.rightPct / 100) * w;

    ctx.save();
    // Dim outside area slightly
    ctx.fillStyle = "rgba(244, 63, 94, 0.14)";
    ctx.fillRect(0, 0, w, top);
    ctx.fillRect(0, bottom, w, h - bottom);
    ctx.fillRect(0, top, left, bottom - top);
    ctx.fillRect(right, top, w - right, bottom - top);

    ctx.strokeStyle = "rgba(34, 211, 238, 0.8)";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0025);
    ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.setLineDash([]);

    // Label
    ctx.fillStyle = "rgba(34, 211, 238, 0.92)";
    ctx.font = `600 ${Math.max(12, Math.round(Math.min(w, h) * 0.02))}px "JetBrains Mono", monospace`;
    ctx.fillText(`SAFE ZONE · ${project.aspectRatio}`, left + 8, top + 20);
    ctx.restore();
  }

  /**
   * Renders a full frame onto the target canvas at `currentTime`.
   * Set `includeSafeZone` false when rendering to the export canvas.
   */
  public renderFrame(
    targetCanvas: HTMLCanvasElement,
    project: ReelForgeProject,
    currentTime: number,
    options: {
      isPlaying: boolean;
      includeSafeZone?: boolean;
      forExport?: boolean;
    }
  ): { activeSceneId: string | null; activeChunkId: string | null } {
    const ctx = targetCanvas.getContext("2d", { alpha: false });
    if (!ctx) return { activeSceneId: null, activeChunkId: null };

    const dims = getOutputDimensions(project.aspectRatio, project.exportSettings.resolution);
    // Keep preview snappy; use exact 1080p/4K when exporting
    const maxPreviewLongEdge = 1080;
    let w = dims.width;
    let h = dims.height;
    if (!options.forExport) {
      const longEdge = Math.max(w, h);
      if (longEdge > maxPreviewLongEdge) {
        const scale = maxPreviewLongEdge / longEdge;
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
    }

    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }
    this.ensureBuffers(w, h);

    if (project.scenes.length === 0) {
      ctx.fillStyle = "#07080c";
      ctx.fillRect(0, 0, w, h);
      return { activeSceneId: null, activeChunkId: null };
    }

    const ranges = getSceneRanges(project.scenes, project.globalMasterSpeed);
    const scenesTotal = ranges[ranges.length - 1]?.end ?? 0;
    const total = getTotalTimelineDuration(
      project.scenes,
      project.globalMasterSpeed,
      project.exportSettings.finaleEnabled,
      project.exportSettings.finaleDuration
    );

    const clampedTime = clamp(currentTime, 0, total);

    // Check if we're in the Finale Title Overlay section
    if (project.exportSettings.finaleEnabled && clampedTime >= scenesTotal) {
      this.pauseAllVideos();
      const finaleProg =
        project.exportSettings.finaleDuration > 0
          ? (clampedTime - scenesTotal) / project.exportSettings.finaleDuration
          : 1;
      this.drawFinale(ctx, project, finaleProg, w, h);
      if (options.includeSafeZone && project.exportSettings.showSafeZone) {
        this.drawSafeZoneOverlay(ctx, project, w, h);
      }
      return { activeSceneId: null, activeChunkId: null };
    }

    // Locate active scene index
    let activeIdx = ranges.findIndex((r) => clampedTime >= r.start && clampedTime < r.end);
    if (activeIdx === -1) activeIdx = ranges.length - 1;
    const activeRange = ranges[activeIdx];
    const activeScene = project.scenes[activeIdx];
    const localTime = Math.max(0, clampedTime - activeRange.start);
    const sceneProgress = clamp(localTime / Math.max(0.1, activeRange.effectiveDuration), 0, 1);

    const activeVideoUrl =
      activeScene.media.type === "video"
        ? activeScene.media.objectUrl || activeScene.media.embeddedDataUrl
        : undefined;
    this.pauseAllVideos(activeVideoUrl);

    // Render active scene into offA
    this.renderSceneToBuffer(
      this.ctxA,
      project,
      activeScene,
      w,
      h,
      localTime,
      sceneProgress,
      clampedTime,
      project.exportSettings.cornerWatermarkCrop,
      options.isPlaying
    );

    // Check if we are in an outgoing transition into the next scene
    const nextScene = project.scenes[activeIdx + 1];
    const transDur = clamp(activeScene.transitionDuration || 0.4, 0.15, Math.min(1.2, activeRange.effectiveDuration * 0.48));
    const transStart = activeRange.end - transDur;

    if (nextScene && clampedTime >= transStart && activeScene.transitionOut !== "hard_cut") {
      const nextLocal = Math.max(0, clampedTime - transStart);
      const transProgress = clamp(nextLocal / transDur, 0, 1);
      this.renderSceneToBuffer(
        this.ctxB,
        project,
        nextScene,
        w,
        h,
        nextLocal * 0.35,
        transProgress * 0.1,
        clampedTime,
        project.exportSettings.cornerWatermarkCrop,
        options.isPlaying
      );
      this.drawTransition(ctx, this.offA, this.offB, activeScene.transitionOut, transProgress, w, h);
    } else {
      ctx.drawImage(this.offA, 0, 0, w, h);
    }

    // Parallax dust particles
    if (project.exportSettings.parallaxDust) {
      this.drawParallaxDust(ctx, w, h, clampedTime);
    }

    // Film grain overlay (blends global + per-scene)
    const grainAmount = Math.max(
      project.exportSettings.globalFilmGrain || 0,
      activeScene.grade.filmGrain || 0
    );
    this.drawFilmGrain(ctx, w, h, grainAmount, clampedTime);

    // Active caption chunk with real-time live word highlighting locked to voiceover pace
    let captionClock = clampedTime;
    let suppressForDelay = false;
    if (project.voiceover.duration > 0 && project.syncCaptionsToAudioPace !== false) {
      const voInfo = getVoiceoverOffsetAtTimeline(project, clampedTime);
      captionClock = voInfo.bufferOffset;
      suppressForDelay = voInfo.inDelay;
    }

    const activeChunk = suppressForDelay
      ? undefined
      : project.captions.chunks.find(
          (c) => captionClock >= c.start && captionClock <= c.end
        );
    if (activeChunk) {
      this.drawCaptions(ctx, project, activeChunk, captionClock, w, h);
    }

    // Fade to black at very end when finale is disabled
    if (!project.exportSettings.finaleEnabled && total - clampedTime < 0.5) {
      const fade = clamp(1 - (total - clampedTime) / 0.5, 0, 1);
      ctx.fillStyle = `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Platform Safe-Zone Overlay (preview only)
    if (options.includeSafeZone && project.exportSettings.showSafeZone) {
      this.drawSafeZoneOverlay(ctx, project, w, h);
    }

    return {
      activeSceneId: activeScene.id,
      activeChunkId: activeChunk?.id ?? null,
    };
  }
}
