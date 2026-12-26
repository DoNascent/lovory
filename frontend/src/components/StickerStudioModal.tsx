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
  const resultCacheRef = useRef<Map<string, StickerizeResult>>(new Map());
  const runIdRef = useRef(0);
  const dragDepthRef = useRef(0);

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') return false;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? true;
    return finePointer && window.innerWidth >= 640;
  });
  const [isDragging, setIsDragging] = useState(false);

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

  // Gate placing: a photo can only be placed once it is genuinely ready.
  // If AI cutout is on but the result silently fell back to the un-cut rectangle (network / model failure),
  // block "放入爱物集屋" so a raw rectangular photo never ends up stuck in the room by accident.
  const cutoutRequired = autoCutout && style !== 'polaroid';
  const cutoutBlocked = result !== null && cutoutRequired && !result.cutoutApplied;
  const canPlace = result !== null && !isProcessing && !isUploading && !cutoutBlocked;

  useEffect(() => {
    const updateDevice = () => {
      const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? true;
      setIsDesktop(finePointer && window.innerWidth >= 640);
    };
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, []);

  useEffect(() => {
    if (open) {
      setLoveTarget(defaultLoveTarget);
      setUploadError('');
      setIsDragging(false);
      dragDepthRef.current = 0;
    }
  }, [open, defaultLoveTarget]);

  const resetAll = () => {
    runIdRef.current += 1;
    setSourceFile(null);
    cutoutBlobRef.current = null;
    resultCacheRef.current.clear();
    setResult(null);
    setTitle('');
    setStory('');
    setProgressText('');
    setProgressRatio(0);
    setIsProcessing(false);
    setIsUploading(false);
    setIsDragging(false);
    dragDepthRef.current = 0;
    setUploadError('');
  };

  const makeCacheKey = (
    nextStyle: StickerStyle,
    nextCutout: boolean,
    nextWarmth: number,
    nextBorder: number,
    captionText?: string,
  ) =>
    `${nextStyle}|${nextCutout ? 1 : 0}|${nextWarmth}|${nextBorder}|${
      nextStyle === 'polaroid' ? captionText || date : ''
    }`;

  const runPipeline = async (
    file: File,
    nextStyle: StickerStyle,
    nextCutout: boolean,
    nextWarmth: number,
    nextBorder: number,
    captionText?: string,
    forceBypassCache = false,
  ) => {
    const cacheKey = makeCacheKey(nextStyle, nextCutout, nextWarmth, nextBorder, captionText);
    if (!forceBypassCache) {
      const cached = resultCacheRef.current.get(cacheKey);
      if (cached) {
        runIdRef.current += 1;
        setIsProcessing(false);
        setUploadError('');
        setResult(cached);
        return;
      }
    }

    const thisRun = ++runIdRef.current;
    setIsProcessing(true);
    setUploadError('');
    setProgressRatio(0.05);
    setProgressText('准备处理照片...');
    try {
      const res = await processPhotoToSticker(file, {
        style: nextStyle,
        autoCutout: nextCutout,
        precomputedCutoutBlob: nextCutout && !forceBypassCache ? cutoutBlobRef.current : null,
        warmth: nextWarmth,
        borderSize: nextBorder,
        polaroidCaption: captionText || date,
        onProgress: (stage, ratio) => {
          if (runIdRef.current !== thisRun) return;
          setProgressText(stage);
          setProgressRatio(ratio);
        },
      });
      if (runIdRef.current !== thisRun) return;
      if (res.cutoutBlob) {
        cutoutBlobRef.current = res.cutoutBlob;
      }
      // Only cache successful cutout results when cutout was requested
      if (!nextCutout || nextStyle === 'polaroid' || res.cutoutApplied) {
        resultCacheRef.current.set(cacheKey, res);
      }
      setResult(res);
    } catch (err) {
      if (runIdRef.current !== thisRun) return;
      console.error(err);
      setUploadError('图片处理失败，请换一张照片试试。');
    } finally {
      if (runIdRef.current === thisRun) {
        setIsProcessing(false);
      }
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('请选择或拖入图片格式文件（JPG / PNG / WebP 等）');
      return;
    }
    cutoutBlobRef.current = null;
    resultCacheRef.current.clear();
    setSourceFile(file);
    const nextTitle = title || file.name.replace(/\.[^/.]+$/, '').slice(0, 14) || '珍藏的小物件';
    if (!title) {
      setTitle(nextTitle);
    }
    const targetZone = style === 'polaroid' ? 'back-wall' : zone;
    setZone(targetZone);
    void runPipeline(file, style, autoCutout, warmth, borderSize, nextTitle);
  };

  // Support Ctrl+V / Cmd+V image paste on desktop when modal is open
  useEffect(() => {
    if (!open || !isDesktop) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const pasted = items[i].getAsFile();
          if (pasted) {
            e.preventDefault();
            handleFileChange(pasted);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, isDesktop, style, autoCutout, warmth, borderSize, title, date, zone]);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDesktop || isProcessing || isUploading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isProcessing || isUploading) return;
    const dropped = Array.from(e.dataTransfer.files || []).find((f) =>
      f.type.startsWith('image/'),
    );
    if (!dropped) {
      setUploadError('请拖入图片文件（支持 JPG / PNG / WebP）');
      return;
    }
    handleFileChange(dropped);
  };

  const handleReRender = () => {
    if (!sourceFile) return;
    void runPipeline(sourceFile, style, autoCutout, warmth, borderSize, title || date);
  };

  const handleRetryCutout = () => {
    if (!sourceFile) return;
    cutoutBlobRef.current = null;
    resultCacheRef.current.clear();
    void runPipeline(sourceFile, style, true, warmth, borderSize, title || date, true);
  };

  const handleSubmit = async () => {
    if (!result || isProcessing || isUploading) return;
    if (cutoutRequired && !result.cutoutApplied) {
      setUploadError('自动抠图还没成功，已暂缓放入：请点上方「重试抠图」，或关闭「本地 AI 自动抠图」改用原图贴纸。');
      return;
    }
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
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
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
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                <div
                  onClick={() => !isProcessing && !isUploading && fileInputRef.current?.click()}
                  className={`relative flex min-h-[230px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 transition ${
                    isDragging
                      ? 'border-[#D97B66] bg-[#FDF1EC] ring-4 ring-[#D97B66]/20'
                      : 'border-[#DFCBB3] bg-[#F5ECDF]/75 hover:border-[#D97B66]'
                  }`}
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, rgba(160,130,105,0.08) 25%, transparent 25%), linear-gradient(-45deg, rgba(160,130,105,0.08) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(160,130,105,0.08) 75%), linear-gradient(-45deg, transparent 75%, rgba(160,130,105,0.08) 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                  }}
                >
                  {isDragging && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#FDF1EC]/92 backdrop-blur-[2px]">
                      <Upload className="h-8 w-8 animate-bounce text-[#D97B66]" />
                      <p className="text-sm font-bold text-[#D46B57]">松开鼠标即可导入图片</p>
                    </div>
                  )}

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
                      <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-medium text-[#6C584C] shadow-sm">
                          {formatFileSize(result.originalBytes)} → {formatFileSize(result.outputBytes)} (WebP)
                        </span>
                        {autoCutout && style !== 'polaroid' && !result.cutoutApplied && (
                          <div className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRetryCutout();
                              }}
                              className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100"
                            >
                              自动抠图未生效 · 点此重试
                            </button>
                            {result.cutoutError && (
                              <span className="max-w-[260px] truncate text-[10px] text-rose-500" title={result.cutoutError}>
                                原因：{result.cutoutError}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#D97B66] shadow-soft">
                        <Camera className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-[#3A2E28]">
                        {isDesktop ? '拍照 / 相册 / 拖入图片' : '拍照 / 相册'}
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
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                    <span>物件名称</span>
                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                      必填
                    </span>
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="比如：第一次一起看的电影票、团子的项圈..."
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                    <span>物件分类</span>
                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                      必填
                    </span>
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
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                      <span>纪念日期</span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                        选填
                      </span>
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                      <span>摆放位置</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                        必填
                      </span>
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
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                    <span>物件背后的故事</span>
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                      选填
                    </span>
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
            <div className="flex items-center justify-between gap-3 border-t border-[#EFE3D1] bg-[#FAF4EB]/90 px-4 py-3 sm:px-5">
              <span className="hidden min-w-0 flex-1 text-[11px] leading-relaxed text-[#8C7A6E] sm:block">
                {cutoutBlocked
                  ? '自动抠图还没有成功，暂时不能放入：可点上方「重试抠图」，或关闭「本地 AI 自动抠图」改用原图贴纸。'
                  : isProcessing
                    ? '照片正在处理中，完成之后才能放入房间…'
                    : '自动归档进你的个人爱物库，其他房间随时复用'}
              </span>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  onClick={onClose}
                  className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium text-[#7E6C60] hover:bg-[#EFE3D1]/70 sm:px-4"
                >
                  取消
                </button>
                <button
                  disabled={!canPlace}
                  onClick={handleSubmit}
                  title={
                    cutoutBlocked
                      ? '自动抠图未成功：请重试抠图，或关闭自动抠图后再放入'
                      : undefined
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D97B66] px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-[#C66A56] disabled:cursor-not-allowed disabled:opacity-45 sm:px-5"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> 正在上传至云端...
                    </>
                  ) : isProcessing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> 处理中...
                    </>
                  ) : cutoutBlocked ? (
                    <>
                      <Check className="h-4 w-4" /> 抠图未成功 · 暂不能放入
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
