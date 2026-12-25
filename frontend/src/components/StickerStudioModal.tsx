import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  LOVE_TARGET_META,
  LoveTarget,
  RoomItem,
  StickerStyle,
  SURFACE_ZONE_META,
  SurfaceZone,
} from '../types/room';
import {
  formatFileSize,
  processPhotoToSticker,
  StickerizeResult,
} from '../utils/stickerizer';
import { createRoomItem, dataUrlToBlob, uploadBlobToOss } from '../utils/api';

interface StickerStudioModalProps {
  open: boolean;
  roomId: string;
  defaultLoveTarget: LoveTarget;
  onClose: () => void;
  onItemCreated: (item: RoomItem) => void;
}

const STYLE_OPTIONS: { id: StickerStyle; name: string; desc: string }[] = [
  { id: 'diecut', name: '白边贴纸', desc: '保留原物细节 · 模切白边手账感' },
  { id: 'acrylic', name: '亚克力立牌', desc: '水晶高光边 · 带透明立牌底座' },
  { id: 'polaroid', name: '复古拍立得', desc: '保留完整背景 · 暖白拍立得相纸' },
];

const TAPE_COLORS = ['#F3B8A8', '#C8DEC8', '#F4D58D', '#D8B4F8', '#B5D8EB'];

function defaultPosForZone(zone: SurfaceZone): [number, number, number] {
  const jitter = (Math.random() - 0.5) * 0.45;
  switch (zone) {
    case 'back-wall':
      return [-0.9 + jitter, 1.9 + (Math.random() - 0.5) * 0.3, 0];
    case 'left-wall':
      return [0.2 + jitter, 2.0 + (Math.random() - 0.5) * 0.25, 0];
    case 'desk':
      return [jitter * 0.6, 0, jitter * 0.6];
    case 'shelf':
      return [jitter * 0.7, 0, 0];
    case 'floor':
    default:
      return [jitter * 0.6, 0, jitter * 0.6];
  }
}

export const StickerStudioModal: React.FC<StickerStudioModalProps> = ({
  open,
  roomId,
  defaultLoveTarget,
  onClose,
  onItemCreated,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cutoutBlobRef = useRef<Blob | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [style, setStyle] = useState<StickerStyle>('diecut');
  const [autoCutout, setAutoCutout] = useState(true);
  const [warmth, setWarmth] = useState(22);
  const [borderSize, setBorderSize] = useState(48);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [progressText, setProgressText] = useState('');
  const [progressRatio, setProgressRatio] = useState(0);
  const [result, setResult] = useState<StickerizeResult | null>(null);

  // Metadata fields
  const [title, setTitle] = useState('');
  const [loveTarget, setLoveTarget] = useState<LoveTarget>(defaultLoveTarget);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [story, setStory] = useState('');
  const [zone, setZone] = useState<SurfaceZone>('desk');

  useEffect(() => {
    if (open) {
      setLoveTarget(defaultLoveTarget);
      setUploadError('');
    }
  }, [open, defaultLoveTarget]);

  const resetAll = () => {
    setSourceFile(null);
    cutoutBlobRef.current = null;
    setResult(null);
    setTitle('');
    setStory('');
    setProgressText('');
    setProgressRatio(0);
    setIsProcessing(false);
    setIsUploading(false);
    setUploadError('');
  };

  const runPipeline = async (
    file: File,
    nextStyle: StickerStyle,
    nextCutout: boolean,
    nextWarmth: number,
    nextBorder: number,
    captionText?: string,
  ) => {
    setIsProcessing(true);
    setUploadError('');
    setProgressRatio(0.05);
    setProgressText('准备处理照片...');
    try {
      const res = await processPhotoToSticker(file, {
        style: nextStyle,
        autoCutout: nextCutout,
        precomputedCutoutBlob: nextCutout ? cutoutBlobRef.current : null,
        warmth: nextWarmth,
        borderSize: nextBorder,
        polaroidCaption: captionText || date,
        onProgress: (stage, ratio) => {
          setProgressText(stage);
          setProgressRatio(ratio);
        },
      });
      if (res.cutoutBlob) {
        cutoutBlobRef.current = res.cutoutBlob;
      }
      setResult(res);
    } catch (err) {
      console.error(err);
      setUploadError('图片处理失败，请换一张照片试试。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    cutoutBlobRef.current = null;
    setSourceFile(file);
    if (!title) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 14);
      setTitle(cleanName || '珍藏的小物件');
    }
    const targetZone = style === 'polaroid' ? 'back-wall' : zone;
    setZone(targetZone);
    void runPipeline(file, style, autoCutout, warmth, borderSize, title || date);
  };

  const handleReRender = () => {
    if (!sourceFile) return;
    void runPipeline(sourceFile, style, autoCutout, warmth, borderSize, title || date);
  };

  const handleSubmit = async () => {
    if (!result || isUploading) return;
    setIsUploading(true);
    setUploadError('');
    try {
      const blob = await dataUrlToBlob(result.dataUrl);
      const { objectKey } = await uploadBlobToOss(blob, 'sticker');
      const created = await createRoomItem(roomId, {
        title: title.trim() || '我的珍藏物件',
        loveTarget,
        date,
        story: story.trim(),
        imageKey: objectKey,
        aspectRatio: result.aspectRatio,
        stickerStyle: style,
        zone,
        position: defaultPosForZone(zone),
        scale: style === 'polaroid' ? 0.9 : 0.85,
        rotation: zone === 'back-wall' || zone === 'left-wall' ? (Math.random() - 0.5) * 0.1 : 0.2,
        tapeColor: TAPE_COLORS[Math.floor(Math.random() * TAPE_COLORS.length)],
      });
      onItemCreated(created);
      resetAll();
      onClose();
    } catch (err) {
      setUploadError((err as Error).message || '上传保存失败，请稍后重试');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#231914]/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#E7D8C5] shadow-paper sm:rounded-3xl"
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#EFE3D1] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D97B66]/15 text-[#D97B66]">
                  <Wand2 className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-serif text-base font-bold text-[#3A2E28]">
                    爱物贴纸工坊
                  </h2>
                  <p className="text-[11px] text-[#8C7A6E]">
                    智能自动抠图 · 保留原物真实细节 · 化作专属贴纸与立牌
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="lovory-scroll grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-2">
              {/* Left Column: Photo Upload & Real-Time Sticker Preview */}
              <div className="flex flex-col gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />

                <div
                  onClick={() => !isProcessing && !isUploading && fileInputRef.current?.click()}
                  className="relative flex min-h-[230px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#DFCBB3] bg-[#F5ECDF]/75 p-4 transition hover:border-[#D97B66]"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, rgba(160,130,105,0.08) 25%, transparent 25%), linear-gradient(-45deg, rgba(160,130,105,0.08) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(160,130,105,0.08) 75%), linear-gradient(-45deg, transparent 75%, rgba(160,130,105,0.08) 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                  }}
                >
                  {isProcessing ? (
                    <div className="flex w-full max-w-[220px] flex-col items-center gap-3 text-center">
                      <Loader2 className="h-8 w-8 animate-spin text-[#D97B66]" />
                      <p className="text-xs font-medium text-[#5A4A40]">{progressText}</p>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6D6C3]">
                        <div
                          className="h-full rounded-full bg-[#D97B66] transition-all duration-300"
                          style={{ width: `${Math.max(8, Math.round(progressRatio * 100))}%` }}
                        />
                      </div>
                    </div>
                  ) : result ? (
                    <>
                      <img
                        src={result.dataUrl}
                        alt="贴纸预览"
                        className="max-h-52 max-w-full object-contain"
                      />
                      <span className="mt-2 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-medium text-[#6C584C] shadow-sm">
                        {formatFileSize(result.originalBytes)} → {formatFileSize(result.outputBytes)} (WebP)
                      </span>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#D97B66] shadow-soft">
                        <Camera className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-[#3A2E28]">
                        点击拍照或选择实物照片
                      </p>
                      <p className="text-xs text-[#8C7A6E]">
                        手办、礼物、宠物、周边、电影票根都可以
                      </p>
                    </div>
                  )}
                </div>

                {/* Style Selector */}
                <div className="grid grid-cols-3 gap-2">
                  {STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setStyle(opt.id);
                        if (opt.id === 'polaroid') setZone('back-wall');
                        if (sourceFile) {
                          void runPipeline(
                            sourceFile,
                            opt.id,
                            autoCutout,
                            warmth,
                            borderSize,
                            title || date,
                          );
                        }
                      }}
                      className={`rounded-xl border p-2 text-left transition ${
                        style === opt.id
                          ? 'border-[#D97B66] bg-[#FDF1EC] shadow-sm'
                          : 'border-[#E7D8C5] bg-white/80 hover:border-[#D9B69E]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#3A2E28]">{opt.name}</div>
                      <div className="mt-0.5 text-[10px] leading-tight text-[#8C7A6E]">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Cutout & Non-Destructive Fine-tuning */}
                <div className="space-y-2.5 rounded-2xl border border-[#EADBC8] bg-white/70 p-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#3A2E28]">
                      <Sparkles className="h-3.5 w-3.5 text-[#D97B66]" />
                      本地 AI 自动抠图
                    </label>
                    <input
                      type="checkbox"
                      checked={autoCutout}
                      disabled={style === 'polaroid'}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoCutout(checked);
                        if (sourceFile && style !== 'polaroid') {
                          void runPipeline(sourceFile, style, checked, warmth, borderSize, title || date);
                        }
                      }}
                      className="h-4 w-4 accent-[#D97B66]"
                    />
                  </div>

                  {style !== 'polaroid' && (
                    <div>
                      <div className="flex justify-between text-[11px] text-[#7E6C60]">
                        <span>贴纸白边 / 水晶边厚度</span>
                        <span>{borderSize}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={borderSize}
                        onChange={(e) => setBorderSize(Number(e.target.value))}
                        onPointerUp={() => {
                          if (sourceFile && !isProcessing) {
                            void runPipeline(sourceFile, style, autoCutout, warmth, borderSize, title || date);
                          }
                        }}
                        className="mt-1 w-full accent-[#D97B66]"
                      />
                    </div>
                  )}

                  <div>
                    <div className="flex justify-between text-[11px] text-[#7E6C60]">
                      <span>暖光氛围融合（不改物体原貌）</span>
                      <span>{warmth}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={warmth}
                      onChange={(e) => setWarmth(Number(e.target.value))}
                      onPointerUp={() => {
                        if (sourceFile && !isProcessing) {
                          void runPipeline(sourceFile, style, autoCutout, warmth, borderSize, title || date);
                        }
                      }}
                      className="mt-1 w-full accent-[#D97B66]"
                    />
                  </div>

                  {sourceFile && (
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[11px] text-[#7E6C60] hover:text-[#3A2E28]"
                      >
                        <Upload className="h-3 w-3" /> 换一张图
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={handleReRender}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#EFE3D1] px-2.5 py-1 text-[11px] font-medium text-[#3A2E28] hover:bg-[#E4D1B8]"
                      >
                        <RefreshCw className="h-3 w-3" /> 应用参数刷新预览
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Memory Details & Placement Zone */}
              <div className="flex flex-col gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                    物件名称
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="比如：第一次一起看的电影票、团子的项圈..."
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                    这份爱写给谁？
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(LOVE_TARGET_META) as LoveTarget[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLoveTarget(t)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                          loveTarget === t
                            ? `${LOVE_TARGET_META[t].chipClass} font-semibold shadow-sm`
                            : 'border-[#E7D8C5] bg-white/70 text-[#7E6C60] hover:bg-white'
                        }`}
                      >
                        <span>{LOVE_TARGET_META[t].emoji}</span>
                        <span>{LOVE_TARGET_META[t].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                      纪念日期
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                      摆放在哪里？
                    </label>
                    <select
                      value={zone}
                      onChange={(e) => setZone(e.target.value as SurfaceZone)}
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-2.5 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    >
                      {(Object.keys(SURFACE_ZONE_META) as SurfaceZone[]).map((z) => (
                        <option key={z} value={z}>
                          {SURFACE_ZONE_META[z].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium text-[#6C584C]">
                    物件背后的记忆故事
                  </label>
                  <textarea
                    rows={4}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    placeholder="记录下得到它的那一天、让你心动的小细节，或者想对TA说的一句话..."
                    className="w-full resize-none rounded-xl border border-[#E2CEB3] bg-white p-3 text-sm leading-relaxed text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                {uploadError && (
                  <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
                    {uploadError}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[#EFE3D1] bg-[#FAF4EB]/90 px-5 py-3.5">
              <span className="text-[11px] text-[#8C7A6E]">
                自动归档进你的个人爱物库，其他房间随时复用
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-[#7E6C60] hover:bg-[#EFE3D1]/70"
                >
                  取消
                </button>
                <button
                  disabled={!result || isProcessing || isUploading}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97B66] px-5 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-[#C66A56] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> 正在上传至云端...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" /> 放入爱物集屋
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
