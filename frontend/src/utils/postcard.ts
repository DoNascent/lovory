import { LOVE_TARGET_META, RoomData } from '../types/room';

/**
 * Captures the live 3D room WebGL canvas and frames it as a keepsake Polaroid postcard PNG.
 */
export function downloadRoomPostcard(room: RoomData): boolean {
  const sourceCanvas = document.querySelector('#lovory-room-canvas canvas') as HTMLCanvasElement | null;
  if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
    return false;
  }

  const cardW = 1280;
  const pad = 44;
  const footerH = 156;
  const imgW = cardW - pad * 2;
  const imgH = Math.round(imgW * (sourceCanvas.height / sourceCanvas.width));
  const cardH = pad + imgH + footerH;

  const out = document.createElement('canvas');
  out.width = cardW;
  out.height = cardH;
  const ctx = out.getContext('2d');
  if (!ctx) return false;

  // Warm archival paper background
  ctx.fillStyle = '#FDF9F2';
  ctx.fillRect(0, 0, cardW, cardH);

  // Subtle paper border
  ctx.strokeStyle = '#E7D8C5';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, cardW - 28, cardH - 28);

  // Draw live 3D room snapshot inside rounded frame
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, imgW, imgH, 18);
  ctx.clip();
  ctx.drawImage(sourceCanvas, pad, pad, imgW, imgH);
  ctx.restore();

  ctx.strokeStyle = 'rgba(58, 46, 40, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, imgW, imgH, 18);
  ctx.stroke();

  // Bottom editorial caption
  const textY = pad + imgH + 54;
  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;

  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 34px Georgia, "Noto Serif SC", serif';
  ctx.fillText(room.name.slice(0, 26), pad, textY);

  ctx.fillStyle = '#7E6C60';
  ctx.font = '20px system-ui, -apple-system, "PingFang SC", sans-serif';
  const sub = room.subtitle || '把关于「我爱你」的每一件小物，珍藏进这栋房子';
  ctx.fillText(sub.slice(0, 44), pad, textY + 42);

  // Right-side brand stamp
  ctx.textAlign = 'right';
  ctx.fillStyle = '#D46B57';
  ctx.font = 'bold 20px Georgia, "Noto Serif SC", serif';
  ctx.fillText(`LOVORY · 爱物集屋`, cardW - pad, textY - 4);

  ctx.fillStyle = '#8C7A6E';
  ctx.font = '16px system-ui, -apple-system, "PingFang SC", sans-serif';
  const today = new Date().toISOString().slice(0, 10);
  ctx.fillText(
    `${meta.emoji} ${meta.label} · 珍藏 ${room.items.length} 件爱物 · ${today}`,
    cardW - pad,
    textY + 34,
  );

  const link = document.createElement('a');
  const safeName = room.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'lovory-room';
  link.download = `Lovory-${safeName}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
  return true;
}

/**
 * Captures a lightweight 640x400 (16:10) WebP cover thumbnail (~25-40 KB)
 * directly from the live 3D room WebGL canvas for real room previews in World & My House.
 */
export async function captureRoomCoverBlob(): Promise<Blob | null> {
  const sourceCanvas = document.querySelector('#lovory-room-canvas canvas') as HTMLCanvasElement | null;
  if (!sourceCanvas || sourceCanvas.width < 100 || sourceCanvas.height < 100) {
    return null;
  }

  const targetW = 640;
  const targetH = 400;
  const targetRatio = targetW / targetH;
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const srcRatio = srcW / srcH;

  // Center-crop cleanly to 16:10 so the miniature room stays balanced regardless of portrait/desktop viewport
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > targetRatio) {
    sw = Math.round(srcH * targetRatio);
    sx = Math.round((srcW - sw) / 2);
  } else {
    sh = Math.round(srcW / targetRatio);
    sy = Math.round((srcH - sh) / 2);
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);

  return new Promise((resolve) => {
    out.toBlob(
      (blob) => {
        if (blob && blob.size > 500) {
          resolve(blob);
          return;
        }
        out.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.84);
      },
      'image/webp',
      0.82,
    );
  });
}
