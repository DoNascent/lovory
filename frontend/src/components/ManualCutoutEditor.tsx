import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Paintbrush, RotateCcw, Undo2, Wand2 } from 'lucide-react';

type ToolMode = 'erase' | 'restore' | 'wand';

interface ManualCutoutEditorProps {
  /** Original uploaded image file (used for "恢复" brush & reset-to-original) */
  sourceFile: File;
  /** Initial alpha cutout blob (cached manual result or AI cutout result, or null for raw original) */
  initialCutoutBlob: Blob | null;
  /** Optional AI cutout blob so user can reset back to AI baseline anytime */
  aiCutoutBlob: Blob | null;
  onApply: (cutoutBlob: Blob) => void;
  onCancel: () => void;
}

const MAX_EDIT_DIM = 768;

async function blobToBitmap(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export const ManualCutoutEditor: React.FC<ManualCutoutEditorProps> = ({
  sourceFile,
  initialCutoutBlob,
  aiCutoutBlob,
  onApply,
  onCancel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [tool, setTool] = useState<ToolMode>('erase');
  const [brushSize, setBrushSize] = useState(28);
  const [tolerance, setTolerance] = useState(34);
  const [undoCount, setUndoCount] = useState(0);
  const [ready, setReady] = useState(false);

  const pushHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current.push(snap);
    if (historyRef.current.length > 20) historyRef.current.shift();
    setUndoCount(historyRef.current.length);
  };

  const loadIntoCanvas = async (baseBlob: Blob | null, recordHistory = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const origImg = await blobToBitmap(sourceFile);
      const scale = Math.min(1, MAX_EDIT_DIM / Math.max(origImg.naturalWidth || 1, origImg.naturalHeight || 1));
      const w = Math.max(1, Math.round((origImg.naturalWidth || 512) * scale));
      const h = Math.max(1, Math.round((origImg.naturalHeight || 512) * scale));

      if (recordHistory) pushHistory();

      canvas.width = w;
      canvas.height = h;

      // Offscreen original image for "恢复" brush
      let origC = origCanvasRef.current;
      if (!origC) {
        origC = document.createElement('canvas');
        origCanvasRef.current = origC;
      }
      origC.width = w;
      origC.height = h;
      const origCtx = origC.getContext('2d', { willReadFrequently: true })!;
      origCtx.clearRect(0, 0, w, h);
      origCtx.drawImage(origImg, 0, 0, w, h);

      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.clearRect(0, 0, w, h);
      if (baseBlob) {
        const cutImg = await blobToBitmap(baseBlob);
        ctx.drawImage(cutImg, 0, 0, w, h);
      } else {
        ctx.drawImage(origImg, 0, 0, w, h);
      }
      setReady(true);
    } catch (err) {
      console.warn('[ManualCutoutEditor] load failed:', err);
    }
  };

  useEffect(() => {
    historyRef.current = [];
    setUndoCount(0);
    void loadIntoCanvas(initialCutoutBlob, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFile]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const applyBrushStroke = (
    from: { x: number; y: number },
    to: { x: number; y: number },
  ) => {
    const canvas = canvasRef.current;
    const origC = origCanvasRef.current;
    if (!canvas || !origC) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const r = Math.max(4, (brushSize / 100) * Math.min(canvas.width, canvas.height) * 0.22);

    if (tool === 'erase') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = r * 2;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      // Ensure single-tap dot erases cleanly
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.arc(to.x, to.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (tool === 'restore') {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      // Stamp circles along segment to smoothly clip & paint original pixels back
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.35)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = from.x + (to.x - from.x) * t;
        const py = from.y + (to.y - from.y) * t;
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.drawImage(origC, 0, 0);
      ctx.restore();
    }
  };

  const runMagicWand = (pt: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const sx = Math.max(0, Math.min(w - 1, Math.round(pt.x)));
    const sy = Math.max(0, Math.min(h - 1, Math.round(pt.y)));

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const startIdx = (sy * w + sx) * 4;
    if (data[startIdx + 3] < 10) return;

    pushHistory();

    const tr = data[startIdx];
    const tg = data[startIdx + 1];
    const tb = data[startIdx + 2];
    const maxDistSq = Math.pow(tolerance * 2.55, 2) * 3;

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    const startPos = sy * w + sx;
    visited[startPos] = 1;
    queue[tail++] = startPos;

    while (head < tail) {
      const pos = queue[head++];
      const idx = pos * 4;
      data[idx + 3] = 0;

      const x = pos % w;
      const y = (pos - x) / w;
      const neighbors = [
        x > 0 ? pos - 1 : -1,
        x + 1 < w ? pos + 1 : -1,
        y > 0 ? pos - w : -1,
        y + 1 < h ? pos + w : -1,
      ];

      for (const n of neighbors) {
        if (n < 0 || visited[n]) continue;
        const ni = n * 4;
        if (data[ni + 3] < 10) {
          visited[n] = 1;
          continue;
        }
        const dr = data[ni] - tr;
        const dg = data[ni + 1] - tg;
        const db = data[ni + 2] - tb;
        if (dr * dr + dg * dg + db * db <= maxDistSq) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    if (tool === 'wand') {
      runMagicWand(pt);
      return;
    }
    pushHistory();
    drawingRef.current = true;
    lastPtRef.current = pt;
    applyBrushStroke(pt, pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || tool === 'wand') return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const prev = lastPtRef.current || pt;
    applyBrushStroke(prev, pt);
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const prev = historyRef.current.pop()!;
    ctx.putImageData(prev, 0, 0);
    setUndoCount(historyRef.current.length);
  };

  const handleFinish = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) onApply(blob);
    }, 'image/png');
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EB] p-3">
      {/* Top Tool Selector: Erase / Restore / Magic Wand */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 rounded-xl bg-[#EFE3D1]/80 p-0.5">
          {(
            [
              { id: 'erase', label: '擦除', icon: Eraser },
              { id: 'restore', label: '恢复原图', icon: Paintbrush },
              { id: 'wand', label: '魔棒去底', icon: Wand2 },
            ] as { id: ToolMode; label: string; icon: React.FC<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#D97B66] text-white shadow-sm'
                    : 'text-[#6C584C] hover:bg-white/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={undoCount === 0}
            onClick={handleUndo}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-[#5A4A40] shadow-sm transition hover:bg-[#EFE3D1] disabled:opacity-40"
            title="撤销上一步"
          >
            <Undo2 className="h-3 w-3" />
            <span>撤销</span>
          </button>
          <button
            type="button"
            onClick={() => void loadIntoCanvas(null, true)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-[#5A4A40] shadow-sm transition hover:bg-[#EFE3D1]"
            title="重置为原图从零抠"
          >
            <RotateCcw className="h-3 w-3" />
            <span>重置原图</span>
          </button>
          {aiCutoutBlob && (
            <button
              type="button"
              onClick={() => void loadIntoCanvas(aiCutoutBlob, true)}
              className="whitespace-nowrap rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-[#D97B66] shadow-sm transition hover:bg-[#FDF1EC]"
              title="重置为 AI 抠图底稿"
            >
              AI底稿
            </button>
          )}
        </div>
      </div>

      {/* Interactive Checkerboard Canvas */}
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-xl border border-[#DFCBB3] p-1"
        style={{
          backgroundImage:
            'linear-gradient(45deg, rgba(160,130,105,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(160,130,105,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(160,130,105,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(160,130,105,0.12) 75%)',
          backgroundSize: '18px 18px',
          backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className={`max-h-[240px] max-w-full object-contain ${
            tool === 'wand' ? 'cursor-crosshair' : 'cursor-cell'
          }`}
        />
      </div>

      {/* Brush Size or Wand Tolerance Slider + Apply/Cancel */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {tool === 'wand' ? (
          <label className="flex min-w-[140px] flex-1 items-center gap-2 text-[11px] text-[#6C584C]">
            <span className="shrink-0 whitespace-nowrap">容差 {tolerance}</span>
            <input
              type="range"
              min={8}
              max={85}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full accent-[#D97B66]"
            />
          </label>
        ) : (
          <label className="flex min-w-[140px] flex-1 items-center gap-2 text-[11px] text-[#6C584C]">
            <span className="shrink-0 whitespace-nowrap">画笔 {brushSize}</span>
            <input
              type="range"
              min={8}
              max={80}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-[#D97B66]"
            />
          </label>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[#7E6C60] hover:bg-[#EFE3D1]"
          >
            返回预览
          </button>
          <button
            type="button"
            onClick={handleFinish}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#D97B66] px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-[#C66A56]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>应用修补</span>
          </button>
        </div>
      </div>

      <p className="text-[10px] leading-relaxed text-[#8C7A6E]">
        {tool === 'erase'
          ? '涂抹画面即可擦掉多余背景；切回「AI 自动」或「原图」时，你的手动修补记录会自动保留。'
          : tool === 'restore'
            ? '涂抹被误抠缺的区域，即可从原图把细节涂回来。'
            : '点一下背景色块即可一键去除连片同色底色，可调容差控制去底范围。'}
      </p>
    </div>
  );
};
