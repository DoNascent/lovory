import { LOVE_TARGET_META, RoomCompletionRecord, RoomData, RoomSummary } from '../types/room';

function loadImgSafe(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

function drawRoundedCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement | HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  const srcW = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const srcH = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;
  if (!srcW || !srcH) return;

  const targetRatio = w / h;
  const srcRatio = srcW / srcH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > targetRatio) {
    sw = srcH * targetRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / targetRatio;
    sy = (srcH - sh) / 2;
  }

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(source, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

export interface GeneratedImageResult {
  dataUrl: string;
  filename: string;
}

export function isWeChatOrInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /MicroMessenger|QQ\/|Weibo|DingTalk|AlipayClient/i.test(navigator.userAgent || '');
}

export function triggerImageDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates a ready-to-share vertical QR Invitation Poster PNG dataUrl for preview / long-press / download.
 */
export async function generateSharePoster(
  room: Pick<RoomData | RoomSummary, 'name' | 'subtitle' | 'loveTarget' | 'ownerNickname' | 'rewardText' | 'coverUrl'>,
  qrDataUrl: string,
  itemCount: number,
): Promise<GeneratedImageResult | null> {
  const W = 760;
  const H = 1040;
  const pad = 44;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  // Warm cream card backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FDF8F0');
  bg.addColorStop(1, '#F6EBDC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#E5D3BD';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  // Header brand
  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  ctx.fillStyle = '#D46B57';
  ctx.font = 'bold 20px Georgia, "Noto Serif SC", serif';
  ctx.fillText('LOVORY · 爱物集屋', pad, 68);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8C7A6E';
  ctx.font = '18px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`${meta.emoji} ${meta.label} · 屋主 ${room.ownerNickname || '屋主'}`, W - pad, 68);
  ctx.textAlign = 'left';

  // Preview image (prefer live 3D room canvas, fallback to coverUrl, fallback to warm gradient)
  const imgX = pad;
  const imgY = 96;
  const imgW = W - pad * 2;
  const imgH = 420;
  const liveCanvas = document.querySelector('#lovory-room-canvas canvas') as HTMLCanvasElement | null;
  let drewImage = false;
  if (liveCanvas && liveCanvas.width > 100 && liveCanvas.height > 100) {
    drawRoundedCoverImage(ctx, liveCanvas, imgX, imgY, imgW, imgH, 24);
    drewImage = true;
  } else if (room.coverUrl) {
    const coverImg = await loadImgSafe(room.coverUrl, 'anonymous');
    if (coverImg) {
      drawRoundedCoverImage(ctx, coverImg, imgX, imgY, imgW, imgH, 24);
      drewImage = true;
    }
  }
  if (!drewImage) {
    const cardGrad = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
    cardGrad.addColorStop(0, '#F3E5D5');
    cardGrad.addColorStop(1, '#E9D2BA');
    ctx.fillStyle = cardGrad;
    drawRoundRect(ctx, imgX, imgY, imgW, imgH, 24);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '72px sans-serif';
    ctx.fillText(meta.emoji, W / 2, imgY + imgH / 2 + 20);
    ctx.textAlign = 'left';
  }

  ctx.strokeStyle = 'rgba(58, 46, 40, 0.12)';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, imgX, imgY, imgW, imgH, 24);
  ctx.stroke();

  // Room title & subtitle
  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 38px Georgia, "Noto Serif SC", serif';
  ctx.fillText(room.name.slice(0, 18), pad, 578, W - pad * 2);

  ctx.fillStyle = '#736257';
  ctx.font = '20px system-ui, -apple-system, "PingFang SC", sans-serif';
  const sub =
    room.subtitle?.trim() ||
    (itemCount > 0
      ? `屋里藏着 ${itemCount} 件珍藏物件，扫码推门来看看吧`
      : '扫码推门走进这间 3D 小屋');
  ctx.fillText(sub.slice(0, 32), pad, 620, W - pad * 2);

  // Reward teaser ribbon (only when owner set a completion reward AND room has keepsakes to find)
  const showRewardRibbon = Boolean(room.rewardText?.trim() && itemCount > 0);
  if (showRewardRibbon) {
    ctx.fillStyle = '#FDF0E8';
    drawRoundRect(ctx, pad, 650, W - pad * 2, 74, 18);
    ctx.fill();
    ctx.strokeStyle = '#E8B8A4';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#C85D48';
    ctx.font = 'bold 21px system-ui, -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(
      `🎁 找齐全部 ${itemCount} 件物件，就能解锁屋主准备的神秘奖励喔！`,
      pad + 22,
      695,
      W - pad * 2 - 44,
    );
  }

  // Bottom QR strip
  const qrBoxY = 760;
  ctx.fillStyle = '#FFFFFF';
  drawRoundRect(ctx, pad, qrBoxY, W - pad * 2, 224, 24);
  ctx.fill();
  ctx.strokeStyle = '#EADAC6';
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrImg = await loadImgSafe(qrDataUrl);
  if (qrImg) {
    ctx.drawImage(qrImg, pad + 24, qrBoxY + 22, 180, 180);
  }

  const tx = pad + 228;
  const maxTextW = W - pad - tx - 16;
  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 26px Georgia, "Noto Serif SC", serif';
  ctx.fillText('扫码直接参观 3D 小屋', tx, qrBoxY + 76, maxTextW);

  ctx.fillStyle = '#736257';
  ctx.font = '19px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('免登录打开 · 旋转房间探索每件珍藏', tx, qrBoxY + 116, maxTextW);
  ctx.fillText(
    showRewardRibbon ? '找齐全部物件后可领专属兑奖凭证' : '点亮全部物件可解锁屋主留下的信笺',
    tx,
    qrBoxY + 150,
    maxTextW,
  );

  ctx.fillStyle = '#B29F91';
  ctx.font = '15px monospace';
  ctx.fillText('aw.rcc320.com', tx, qrBoxY + 188, maxTextW);

  try {
    const dataUrl = out.toDataURL('image/png');
    const safeName = room.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'lovory-room';
    return { dataUrl, filename: `Lovory-邀请海报-${safeName}.png` };
  } catch (err) {
    console.warn('[Lovory] Share poster export failed:', err);
    return null;
  }
}

export async function downloadSharePoster(
  room: Pick<RoomData | RoomSummary, 'name' | 'subtitle' | 'loveTarget' | 'ownerNickname' | 'rewardText' | 'coverUrl'>,
  qrDataUrl: string,
  itemCount: number,
): Promise<boolean> {
  const generated = await generateSharePoster(room, qrDataUrl, itemCount);
  if (!generated) return false;
  triggerImageDownload(generated.dataUrl, generated.filename);
  return true;
}

/**
 * Generates a commemorative Completion & Reward Voucher PNG dataUrl for preview / long-press / download!
 */
export function generateRewardVoucher(
  room: RoomData,
  options: {
    visitorName?: string;
    claimCode?: string;
    receiptText?: string;
  },
): GeneratedImageResult | null {
  const W = 960;
  const H = 1220;
  const pad = 48;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  // Warm archival stationery backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FEFBF5');
  bg.addColorStop(1, '#F6EBDC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#E4D2BC';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Header
  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  ctx.fillStyle = '#D46B57';
  ctx.font = 'bold 22px Georgia, "Noto Serif SC", serif';
  ctx.fillText('LOVORY · 爱物集屋通关凭证', pad, 74);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8C7A6E';
  ctx.font = '18px system-ui, -apple-system, "PingFang SC", sans-serif';
  const nowStr = new Date().toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillText(nowStr, W - pad, 74);
  ctx.textAlign = 'left';

  // Live 3D room snapshot
  const imgW = W - pad * 2;
  const imgH = 470;
  const liveCanvas = document.querySelector('#lovory-room-canvas canvas') as HTMLCanvasElement | null;
  if (liveCanvas && liveCanvas.width > 100 && liveCanvas.height > 100) {
    drawRoundedCoverImage(ctx, liveCanvas, pad, 102, imgW, imgH, 24);
  } else {
    ctx.fillStyle = '#EFE1CF';
    drawRoundRect(ctx, pad, 102, imgW, imgH, 24);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(58, 46, 40, 0.14)';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, pad, 102, imgW, imgH, 24);
  ctx.stroke();

  // Room title + owner
  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 40px Georgia, "Noto Serif SC", serif';
  ctx.fillText(room.name.slice(0, 22), pad, 636, imgW);

  ctx.fillStyle = '#7E6C60';
  ctx.font = '20px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    `${meta.emoji} ${meta.label} · 屋主 ${room.ownerNickname || '屋主'} · 已找齐全部 ${room.items.length} 件珍藏`,
    pad,
    676,
    imgW,
  );

  // Closing letter quote box (aligned with MemoryLetterModal fallback)
  const closingText =
    room.closingNote?.trim() ||
    room.subtitle?.trim() ||
    '谢谢你认真看完了这间屋子里的每一件珍藏。';
  ctx.fillStyle = '#FAF2E6';
  drawRoundRect(ctx, pad, 706, imgW, 136, 20);
  ctx.fill();

  ctx.fillStyle = '#4A3B33';
  ctx.font = '22px Georgia, "Noto Serif SC", serif';
  const line1 = closingText.slice(0, 32);
  const line2 = closingText.slice(32, 64);
  ctx.fillText(`「${line1}${line2 ? '' : '」'}`, pad + 26, 756, imgW - 52);
  if (line2) {
    ctx.fillText(`${line2}」`, pad + 44, 792, imgW - 70);
  }

  if (options.receiptText) {
    ctx.fillStyle = '#8C7A6E';
    ctx.font = '17px system-ui, -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(options.receiptText.slice(0, 48), pad + 26, 826, imgW - 52);
  }

  // Perforated Reward Ticket Strip!
  const ticketY = 874;
  const ticketH = 266;
  ctx.fillStyle = '#FFFDF9';
  drawRoundRect(ctx, pad, ticketY, imgW, ticketH, 26);
  ctx.fill();
  ctx.strokeStyle = '#DF957E';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  const hasReward = Boolean(room.rewardText?.trim());
  ctx.fillStyle = '#D46B57';
  ctx.font = 'bold 21px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    hasReward ? '🎁 通关兑奖券 · 凭此图找屋主兑现' : '✨ 全屋探索完成纪念回执',
    pad + 32,
    ticketY + 52,
    imgW - 64,
  );

  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 42px Georgia, "Noto Serif SC", serif';
  ctx.fillText(
    hasReward ? room.rewardText!.trim().slice(0, 20) : '你认真走完了这间小屋',
    pad + 32,
    ticketY + 122,
    imgW - 64,
  );

  // Dashed divider inside ticket
  ctx.strokeStyle = '#EFE1CF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 32, ticketY + 162);
  ctx.lineTo(W - pad - 32, ticketY + 162);
  ctx.stroke();

  ctx.fillStyle = '#6C584C';
  ctx.font = '20px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    `通关访客：${options.visitorName?.trim() || '匿名访客'}`,
    pad + 32,
    ticketY + 214,
    imgW - 260,
  );

  if (options.claimCode) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#C85D48';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`凭证码 ${options.claimCode}`, W - pad - 32, ticketY + 214, 240);
    ctx.textAlign = 'left';
  }

  try {
    const dataUrl = out.toDataURL('image/png');
    const safeName = room.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'lovory-room';
    return { dataUrl, filename: `Lovory-通关凭证-${safeName}.png` };
  } catch (err) {
    console.warn('[Lovory] Reward voucher export failed:', err);
    return null;
  }
}

export function downloadRewardVoucher(
  room: RoomData,
  options: {
    visitorName?: string;
    claimCode?: string;
    receiptText?: string;
  },
): boolean {
  const generated = generateRewardVoucher(room, options);
  if (!generated) return false;
  triggerImageDownload(generated.dataUrl, generated.filename);
  return true;
}

export type { RoomCompletionRecord };

/**
 * Captures the live 3D room WebGL canvas and frames it as a keepsake Polaroid postcard PNG dataUrl.
 */
export function generateRoomPostcard(room: RoomData): GeneratedImageResult | null {
  const sourceCanvas = document.querySelector('#lovory-room-canvas canvas') as HTMLCanvasElement | null;
  if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
    return null;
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
  if (!ctx) return null;

  // Warm archival paper background
  ctx.fillStyle = '#FDF9F2';
  ctx.fillRect(0, 0, cardW, cardH);

  // Subtle paper border
  ctx.strokeStyle = '#E7D8C5';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, cardW - 28, cardH - 28);

  // Draw live 3D room snapshot inside rounded frame
  ctx.save();
  drawRoundRect(ctx, pad, pad, imgW, imgH, 18);
  ctx.clip();
  ctx.drawImage(sourceCanvas, pad, pad, imgW, imgH);
  ctx.restore();

  ctx.strokeStyle = 'rgba(58, 46, 40, 0.12)';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, pad, pad, imgW, imgH, 18);
  ctx.stroke();

  // Bottom editorial caption
  const textY = pad + imgH + 54;
  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;

  ctx.fillStyle = '#3A2E28';
  ctx.font = 'bold 34px Georgia, "Noto Serif SC", serif';
  ctx.fillText(room.name.slice(0, 26), pad, textY, 720);

  ctx.fillStyle = '#7E6C60';
  ctx.font = '20px system-ui, -apple-system, "PingFang SC", sans-serif';
  const sub = room.subtitle || '把关于「我爱你」的每一件小物，珍藏进这栋房子';
  ctx.fillText(sub.slice(0, 44), pad, textY + 42, 720);

  // Right-side brand stamp
  ctx.textAlign = 'right';
  ctx.fillStyle = '#D46B57';
  ctx.font = 'bold 20px Georgia, "Noto Serif SC", serif';
  ctx.fillText(`LOVORY · 爱物集屋`, cardW - pad, textY - 4, 420);

  ctx.fillStyle = '#8C7A6E';
  ctx.font = '16px system-ui, -apple-system, "PingFang SC", sans-serif';
  const today = new Date().toISOString().slice(0, 10);
  ctx.fillText(
    `${meta.emoji} ${meta.label} · 珍藏 ${room.items.length} 件爱物 · ${today}`,
    cardW - pad,
    textY + 34,
    420,
  );

  try {
    const dataUrl = out.toDataURL('image/png');
    const safeName = room.name.replace(/[\\/:*?"<>|]/g, '').trim() || 'lovory-room';
    return { dataUrl, filename: `Lovory-${safeName}.png` };
  } catch (err) {
    console.warn('[Lovory] Room postcard export failed:', err);
    return null;
  }
}

export function downloadRoomPostcard(room: RoomData): boolean {
  const generated = generateRoomPostcard(room);
  if (!generated) return false;
  triggerImageDownload(generated.dataUrl, generated.filename);
  return true;
}

/**
 * Captures a lightweight 640x400 (16:10) WebP cover thumbnail (~25-40 KB)
 * using the canonical fixed 45° isometric camera (never affected by owner's rotated view or mobile portrait crop!),
 * falling back to direct canvas capture if the bridge is unavailable.
 */
export async function captureRoomCoverBlob(): Promise<Blob | null> {
  if (typeof window !== 'undefined' && typeof window.__lovoryCaptureCanonicalCover === 'function') {
    try {
      const canonical = await window.__lovoryCaptureCanonicalCover();
      if (canonical && canonical.size > 500) return canonical;
    } catch (err) {
      console.warn('[Lovory] Canonical cover capture fallback:', err);
    }
  }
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
