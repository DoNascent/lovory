import { StickerStyle } from '../types/room';

export interface StickerizeOptions {
  style: StickerStyle;
  /** Whether to run client-side AI background removal first */
  autoCutout: boolean;
  /** Optional cached cutout blob so tweaking border/warmth/style refreshes instantly */
  precomputedCutoutBlob?: Blob | null;
  /** Subtle warm lighting harmony 0..100 (non-destructive) */
  warmth: number;
  /** Outline thickness factor 0..100 */
  borderSize: number;
  /** Optional caption printed cleanly under the sticker / photo when user enables "显示名称" */
  captionText?: string;
  onProgress?: (stage: string, ratio: number) => void;
}

export interface StickerizeResult {
  dataUrl: string;
  aspectRatio: number;
  width: number;
  height: number;
  originalBytes: number;
  outputBytes: number;
  cutoutApplied: boolean;
  cutoutError?: string;
  cutoutBlob?: Blob;
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

async function resizeImageToBlob(file: Blob, maxSide = 960): Promise<Blob> {
  const img = await loadImageFromBlob(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('图片预处理失败'))),
      'image/png',
    );
  });
}

function findAlphaBounds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const a = data[row + x * 4 + 3];
      if (a > 24) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) {
    return { x: 0, y: 0, width: w, height: h };
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX + 1),
    height: Math.max(1, maxY - minY + 1),
  };
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Cleans faint semi-transparent background dust left by AI segmentation on web/studio
 * white-background images (alpha = 2..40), preventing the sticker outline from amplifying
 * invisible noise specks into white circular bubble/lace artifacts.
 */
function cleanCutoutAlpha(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  // Step 1: Suppress faint background noise (<72) and smoothly anti-alias true edges (72..190)
  const fg = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const a = data[i * 4 + 3];
    if (a < 72) {
      data[i * 4 + 3] = 0;
    } else if (a < 190) {
      const remapped = Math.round(((a - 72) / (190 - 72)) * 255);
      data[i * 4 + 3] = remapped;
      if (remapped >= 128) fg[i] = 1;
    } else {
      data[i * 4 + 3] = 255;
      fg[i] = 1;
    }
  }

  // Step 2: Connected-component island filter (removes isolated stray specks/blotches)
  const labels = new Int32Array(total);
  const compSizes: number[] = [0]; // 1-indexed component sizes
  const queue = new Int32Array(total);
  let nextLabel = 0;
  let maxArea = 0;

  for (let i = 0; i < total; i++) {
    if (fg[i] === 0 || labels[i] !== 0) continue;
    nextLabel += 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = nextLabel;

    while (head < tail) {
      const cur = queue[head++];
      const x = cur % w;
      const y = (cur - x) / w;

      if (x > 0) {
        const n = cur - 1;
        if (fg[n] && labels[n] === 0) {
          labels[n] = nextLabel;
          queue[tail++] = n;
        }
      }
      if (x + 1 < w) {
        const n = cur + 1;
        if (fg[n] && labels[n] === 0) {
          labels[n] = nextLabel;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = cur - w;
        if (fg[n] && labels[n] === 0) {
          labels[n] = nextLabel;
          queue[tail++] = n;
        }
      }
      if (y + 1 < h) {
        const n = cur + w;
        if (fg[n] && labels[n] === 0) {
          labels[n] = nextLabel;
          queue[tail++] = n;
        }
      }
    }

    compSizes.push(tail);
    if (tail > maxArea) maxArea = tail;
  }

  // Keep main subject and any meaningful detached parts (>= 1.2% of main area), erase stray specks
  if (maxArea > 0) {
    const minKeepArea = Math.max(48, Math.round(maxArea * 0.012));
    const keepMask = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const lbl = labels[i];
      if (lbl > 0 && compSizes[lbl] >= minKeepArea) {
        keepMask[i] = 1;
      }
    }

    // Dilate keepMask by 2px so soft anti-aliased edge pixels touching kept subjects stay smooth
    const dilated = new Uint8Array(total);
    for (let y = 0; y < h; y++) {
      const yMin = Math.max(0, y - 2);
      const yMax = Math.min(h - 1, y + 2);
      for (let x = 0; x < w; x++) {
        if (!keepMask[y * w + x]) continue;
        const xMin = Math.max(0, x - 2);
        const xMax = Math.min(w - 1, x + 2);
        for (let ny = yMin; ny <= yMax; ny++) {
          const row = ny * w;
          for (let nx = xMin; nx <= xMax; nx++) {
            dilated[row + nx] = 1;
          }
        }
      }
    }

    for (let i = 0; i < total; i++) {
      if (!dilated[i]) {
        data[i * 4 + 3] = 0;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function createSilhouetteCanvas(source: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0);

  // Hard-threshold alpha before stamping border color so semi-transparent dust NEVER creates circular ring artifacts
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const data = imgData.data;
  for (let i = 3; i < data.length; i += 4) {
    data[i] = data[i] >= 135 ? 255 : 0;
  }
  ctx.putImageData(imgData, 0, 0);

  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function applyWarmHarmony(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  dx: number,
  dy: number,
  warmth: number,
) {
  const w = source.width;
  const h = source.height;
  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  const tctx = temp.getContext('2d')!;

  const warmRatio = Math.max(0, Math.min(1, warmth / 100));
  if (warmRatio <= 0.005) {
    ctx.drawImage(source, dx, dy);
    return;
  }

  const sepia = (warmRatio * 0.42).toFixed(3);
  const saturate = (1 + warmRatio * 0.28).toFixed(3);
  const brightness = (1 + warmRatio * 0.07).toFixed(3);

  tctx.filter = `sepia(${sepia}) saturate(${saturate}) brightness(${brightness})`;
  tctx.drawImage(source, 0, 0);
  tctx.filter = 'none';

  tctx.globalCompositeOperation = 'source-atop';
  tctx.fillStyle = `rgba(255, 198, 130, ${(warmRatio * 0.24).toFixed(3)})`;
  tctx.fillRect(0, 0, w, h);

  ctx.drawImage(temp, dx, dy);
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.round((b64Len * 3) / 4);
}

let cutoutWorker: Worker | null = null;
let cutoutJobSeq = 0;

function resetCutoutWorker() {
  if (cutoutWorker) {
    try {
      cutoutWorker.terminate();
    } catch {
      // ignore terminate errors
    }
    cutoutWorker = null;
  }
}

function getCutoutWorker(): Worker {
  if (!cutoutWorker) {
    cutoutWorker = new Worker(new URL('./cutout.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return cutoutWorker;
}

/**
 * Runs AI background removal inside a dedicated Web Worker so the browser main thread
 * NEVER freezes (zero Chrome "Page Unresponsive" dialogs even on CPU-only devices).
 */
async function runCutoutOffThread(
  blob: Blob,
  publicPath: string,
  sourceLabel: string,
  preferGpu: boolean,
  onProgress?: (stage: string, ratio: number) => void,
): Promise<Blob> {
  // Fallback to main thread only on legacy browsers without Worker or OffscreenCanvas
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    const { removeBackground } = await import('@imgly/background-removal');
    return removeBackground(blob, {
      model: 'isnet_quint8',
      device: 'cpu',
      publicPath,
      progress: (key: string, current: number, total: number) => {
        if (total > 0) {
          const p = Math.min(1, current / total);
          const label = key.includes('fetch')
            ? `首次需下载 AI 模型（约 10～20 秒，之后缓存免等）· ${Math.round(p * 100)}%`
            : `正在智能抠图（预计 3～8 秒）...`;
          onProgress?.(label, 0.14 + p * 0.68);
        }
      },
      output: {
        format: 'image/png',
        quality: 0.92,
      },
    });
  }

  return new Promise<Blob>((resolve, reject) => {
    const worker = getCutoutWorker();
    const jobId = ++cutoutJobSeq;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };

    const timeoutId = window.setTimeout(() => {
      cleanup();
      resetCutoutWorker();
      reject(new Error('抠图超时，请重试'));
    }, 60_000);

    const onMessage = (
      e: MessageEvent<
        | { id: number; type: 'progress'; stage: string; ratio: number }
        | { id: number; type: 'done'; blob: Blob; device: string }
        | { id: number; type: 'error'; message: string }
      >,
    ) => {
      const msg = e.data;
      if (!msg || msg.id !== jobId) return;
      if (msg.type === 'progress') {
        onProgress?.(msg.stage, msg.ratio);
      } else if (msg.type === 'done') {
        cleanup();
        resolve(msg.blob);
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message || '后台抠图失败'));
      }
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      resetCutoutWorker();
      reject(new Error(err.message || '后台抠图线程异常'));
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ id: jobId, blob, publicPath, sourceLabel, preferGpu });
  });
}

async function runSmartCutout(
  blob: Blob,
  publicPath: string,
  sourceLabel: string,
  onProgress?: (stage: string, ratio: number) => void,
): Promise<Blob> {
  try {
    // 1. Prefer WebGPU inside the background Worker (10x faster on modern desktop GPUs, zero UI freeze)
    return await runCutoutOffThread(blob, publicPath, sourceLabel, true, onProgress);
  } catch (gpuErr) {
    console.warn('[Lovory] WebGPU cutout unavailable/failed, falling back to background CPU worker:', gpuErr);
    // Reset worker so ONNX cleanly initializes CPU WASM provider
    resetCutoutWorker();
    onProgress?.('正在切换后台 CPU 模式抠图（预计 3～8 秒，页面不卡顿）...', 0.22);
    return await runCutoutOffThread(blob, publicPath, sourceLabel, false, onProgress);
  }
}

/**
 * Full non-destructive photo -> Aliyun-OSS-accelerated AI cutout -> sticker / acrylic / polaroid WebP pipeline.
 */
export async function processPhotoToSticker(
  file: Blob,
  options: StickerizeOptions,
): Promise<StickerizeResult> {
  const {
    style,
    autoCutout,
    precomputedCutoutBlob,
    warmth,
    borderSize,
    captionText,
    onProgress,
  } = options;
  const originalBytes = file.size;

  let workingBlob: Blob;
  let cutoutApplied = false;
  let cutoutError: string | undefined;
  let cachedCutoutBlob: Blob | undefined = precomputedCutoutBlob || undefined;

  if (autoCutout && style !== 'polaroid' && precomputedCutoutBlob) {
    workingBlob = precomputedCutoutBlob;
    cutoutApplied = true;
    onProgress?.('正在刷新贴纸描边与暖光质感...', 0.72);
  } else {
    onProgress?.('正在优化原图尺寸...', 0.08);
    const resizedBlob = await resizeImageToBlob(file, 768);
    workingBlob = resizedBlob;

    if (autoCutout && style !== 'polaroid') {
      onProgress?.('正在启动后台 AI 抠图（首次约 10～20 秒，后续 2～6 秒）...', 0.14);
      const ossPublicPath = `${window.location.origin}/api/assets/bg-removal-v170/`;
      const cdnFallbackPath = 'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/';
      try {
        workingBlob = await runSmartCutout(resizedBlob, ossPublicPath, '国内节点', onProgress);
        cutoutApplied = true;
        cachedCutoutBlob = workingBlob;
      } catch (ossErr) {
        console.warn('[Lovory] OSS cutout failed, retrying official CDN fallback:', ossErr);
        resetCutoutWorker();
        onProgress?.('国内节点异常，正在自动切换备用线路加载抠图模型...', 0.2);
        try {
          workingBlob = await runSmartCutout(resizedBlob, cdnFallbackPath, '备用线路', onProgress);
          cutoutApplied = true;
          cachedCutoutBlob = workingBlob;
        } catch (cdnErr) {
          console.error('[Lovory] AI cutout failed on both OSS and CDN:', { ossErr, cdnErr });
          cutoutError = (ossErr instanceof Error ? ossErr.message : String(ossErr)).slice(0, 120);
          onProgress?.('自动抠图未成功，已暂时切换为原图贴纸...', 0.8);
          workingBlob = resizedBlob;
          cutoutApplied = false;
        }
      }
    }
  }

  onProgress?.('正在生成非破坏性贴纸描边与立体质感...', 0.88);
  const img = await loadImageFromBlob(workingBlob);

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = img.width;
  rawCanvas.height = img.height;
  const rawCtx = rawCanvas.getContext('2d')!;
  rawCtx.drawImage(img, 0, 0);

  if (cutoutApplied) {
    cleanCutoutAlpha(rawCtx, img.width, img.height);
  }

  const bounds = cutoutApplied
    ? findAlphaBounds(rawCtx, img.width, img.height)
    : { x: 0, y: 0, width: img.width, height: img.height };

  const maxSubjectSide = 720;
  const subjectScale = Math.min(1, maxSubjectSide / Math.max(bounds.width, bounds.height));
  const sw = Math.max(1, Math.round(bounds.width * subjectScale));
  const sh = Math.max(1, Math.round(bounds.height * subjectScale));

  const subjectCanvas = document.createElement('canvas');
  subjectCanvas.width = sw;
  subjectCanvas.height = sh;
  const sctx = subjectCanvas.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(rawCanvas, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, sw, sh);

  let outCanvas: HTMLCanvasElement;

  const cleanCaption = (captionText || '').trim().slice(0, 16);

  if (style === 'polaroid') {
    if (cleanCaption) {
      // Clean photo card with subtle warm-white frame & live-synced title caption at bottom
      const framePad = Math.round(Math.max(sw, sh) * 0.055);
      const bottomPad = Math.round(Math.max(sw, sh) * 0.18);
      const shadowPad = 20;
      const cardW = sw + framePad * 2;
      const cardH = sh + framePad + bottomPad;

      outCanvas = document.createElement('canvas');
      outCanvas.width = cardW + shadowPad * 2;
      outCanvas.height = cardH + shadowPad * 2;
      const ctx = outCanvas.getContext('2d')!;

      ctx.save();
      ctx.shadowColor = 'rgba(58, 42, 30, 0.24)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 7;
      ctx.fillStyle = '#FFFDF9';
      drawRoundRect(ctx, shadowPad, shadowPad, cardW, cardH, 12);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(180, 156, 134, 0.26)';
      ctx.lineWidth = 2;
      drawRoundRect(ctx, shadowPad, shadowPad, cardW, cardH, 12);
      ctx.stroke();

      applyWarmHarmony(ctx, subjectCanvas, shadowPad + framePad, shadowPad + framePad, warmth);

      ctx.fillStyle = '#5A463B';
      const fontSize = Math.max(20, Math.round(bottomPad * 0.34));
      ctx.font = `600 ${fontSize}px Georgia, "Noto Serif SC", "PingFang SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        cleanCaption,
        shadowPad + cardW / 2,
        shadowPad + framePad + sh + bottomPad * 0.52,
      );
    } else {
      // Pure borderless rounded original photo (ZERO text, ZERO frame!)
      const shadowPad = 18;
      const radius = Math.max(8, Math.round(Math.min(sw, sh) * 0.035));

      outCanvas = document.createElement('canvas');
      outCanvas.width = sw + shadowPad * 2;
      outCanvas.height = sh + shadowPad * 2;
      const ctx = outCanvas.getContext('2d')!;

      ctx.save();
      ctx.shadowColor = 'rgba(42, 30, 22, 0.24)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#FFFFFF';
      drawRoundRect(ctx, shadowPad, shadowPad, sw, sh, radius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundRect(ctx, shadowPad, shadowPad, sw, sh, radius);
      ctx.clip();
      applyWarmHarmony(ctx, subjectCanvas, shadowPad, shadowPad, warmth);
      ctx.restore();
    }
  } else {
    // borderSize 0 => pure 0px border (no white outline at all!); 100 => bold ~58px die-cut outline
    const baseOutline =
      borderSize <= 0 ? 0 : Math.max(2, Math.round(Math.max(sw, sh) * (borderSize / 100) * 0.08));
    const shadowPad = 24;
    const pad = baseOutline + shadowPad;
    const labelBandH = cleanCaption ? Math.max(54, Math.round(Math.max(sw, sh) * 0.11)) : 0;

    outCanvas = document.createElement('canvas');
    outCanvas.width = sw + pad * 2;
    outCanvas.height = sh + pad * 2 + labelBandH;
    const ctx = outCanvas.getContext('2d')!;

    const isAcrylic = style === 'acrylic';
    let glossMask: HTMLCanvasElement | null = null;

    if (baseOutline > 0) {
      const outlineColor = isAcrylic ? 'rgba(244, 249, 255, 0.88)' : '#FFFDFB';
      const silhouette = createSilhouetteCanvas(subjectCanvas, outlineColor);

      const outlineLayer = document.createElement('canvas');
      outlineLayer.width = outCanvas.width;
      outlineLayer.height = sh + pad * 2;
      const octx = outlineLayer.getContext('2d')!;

      const steps = 28;
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        octx.drawImage(
          silhouette,
          pad + Math.cos(angle) * baseOutline,
          pad + Math.sin(angle) * baseOutline,
        );
      }
      if (baseOutline > 6) {
        const midRadius = baseOutline * 0.52;
        for (let i = 0; i < 14; i++) {
          const angle = (i / 14) * Math.PI * 2;
          octx.drawImage(
            silhouette,
            pad + Math.cos(angle) * midRadius,
            pad + Math.sin(angle) * midRadius,
          );
        }
      }
      octx.drawImage(silhouette, pad, pad);

      ctx.save();
      ctx.shadowColor = isAcrylic ? 'rgba(54, 68, 92, 0.22)' : 'rgba(66, 46, 32, 0.24)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 7;
      ctx.drawImage(outlineLayer, 0, 0);
      ctx.restore();

      if (isAcrylic) {
        const rim = createSilhouetteCanvas(outlineLayer, 'rgba(210, 232, 255, 0.45)');
        ctx.drawImage(rim, 1.5, -1.5);
      }
      glossMask = outlineLayer;
    } else {
      const shadowMask = createSilhouetteCanvas(subjectCanvas, 'rgba(0, 0, 0, 0.01)');
      ctx.save();
      ctx.shadowColor = isAcrylic ? 'rgba(54, 68, 92, 0.22)' : 'rgba(66, 46, 32, 0.24)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(shadowMask, pad, pad);
      ctx.restore();
      if (isAcrylic) {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = outCanvas.width;
        maskCanvas.height = sh + pad * 2;
        maskCanvas.getContext('2d')!.drawImage(subjectCanvas, pad, pad);
        glossMask = maskCanvas;
      }
    }

    applyWarmHarmony(ctx, subjectCanvas, pad, pad, warmth);

    if (isAcrylic && glossMask) {
      const glossLayer = document.createElement('canvas');
      glossLayer.width = outCanvas.width;
      glossLayer.height = sh + pad * 2;
      const gctx = glossLayer.getContext('2d')!;
      gctx.drawImage(glossMask, 0, 0);
      gctx.globalCompositeOperation = 'source-in';

      const grad = gctx.createLinearGradient(0, 0, outCanvas.width, sh + pad * 2);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.0)');
      grad.addColorStop(0.36, 'rgba(255, 255, 255, 0.26)');
      grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.04)');
      grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.0)');
      grad.addColorStop(0.74, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, outCanvas.width, sh + pad * 2);

      ctx.drawImage(glossLayer, 0, 0);
    }

    // Optional clean hand-journal title pill right under the sticker when user chooses "显示"
    if (cleanCaption && labelBandH > 0) {
      const fontSize = Math.max(22, Math.round(labelBandH * 0.44));
      ctx.font = `600 ${fontSize}px Georgia, "Noto Serif SC", "PingFang SC", serif`;
      const textW = ctx.measureText(cleanCaption).width;
      const pillW = Math.min(outCanvas.width - 28, Math.max(textW + fontSize * 1.4, fontSize * 3.2));
      const pillH = Math.round(fontSize * 1.65);
      const pillX = (outCanvas.width - pillW) / 2;
      const pillY = sh + pad * 2 + Math.round((labelBandH - pillH) / 2) - 4;

      ctx.save();
      ctx.shadowColor = 'rgba(58, 42, 30, 0.20)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = isAcrylic ? 'rgba(246, 251, 255, 0.94)' : '#FFFDF8';
      drawRoundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = isAcrylic ? 'rgba(176, 206, 236, 0.55)' : 'rgba(217, 174, 138, 0.45)';
      ctx.lineWidth = 2;
      drawRoundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.stroke();

      ctx.fillStyle = '#4A3930';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanCaption, outCanvas.width / 2, pillY + pillH / 2 + 1, pillW - 18);
    }
  }

  onProgress?.('正在压缩为透明 WebP 格式...', 0.96);
  let dataUrl = outCanvas.toDataURL('image/webp', 0.88);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = outCanvas.toDataURL('image/png');
  }

  onProgress?.('完成！', 1);

  return {
    dataUrl,
    aspectRatio: outCanvas.width / outCanvas.height,
    width: outCanvas.width,
    height: outCanvas.height,
    originalBytes,
    outputBytes: estimateDataUrlBytes(dataUrl),
    cutoutApplied,
    cutoutError,
    cutoutBlob: cachedCutoutBlob,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
