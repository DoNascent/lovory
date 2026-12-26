import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  Loader2,
  Paintbrush,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  LoveTarget,
  RoomItem,
  StickerStyle,
  SurfaceZone,
} from '../types/room';
import {
  formatFileSize,
  processPhotoToSticker,
  StickerizeResult,
} from '../utils/stickerizer';
import { createRoomItem, dataUrlToBlob, uploadBlobToOss } from '../utils/api';
import { ManualCutoutEditor } from './ManualCutoutEditor';

type CutoutMode = 'ai' | 'manual' | 'none';

interface StickerStudioModalProps {
  open: boolean;
  roomId: string;
  defaultLoveTarget: LoveTarget;
  hasDesk?: boolean;
  onClose: () => void;
  onItemCreated: (item: RoomItem) => void;
}

const STYLE_OPTIONS: { id: StickerStyle; name: string; desc: string }[] = [
  { id: 'diecut', name: '白边贴纸', desc: '抠图 · 白边' },
  { id: 'acrylic', name: '亚克力立牌', desc: '抠图 · 透明底座' },
  { id: 'polaroid', name: '原图', desc: '不抠图 · 保留原图' },
];

/** Returns true for meaningless auto-generated camera/WeChat/numeric filenames so we never pollute "物件名称" */
function isNoisyAutoFilename(rawName: string): boolean {
  const s = rawName.trim();
  if (!s) return true;
  if (/^[\d_\-\s().]+$/.test(s)) return true;
  if (/^(img|dsc|pxl|mvimg|mmexport|wx_camera|screenshot|screen|photo|image|pic|media|wechat|file|snap|capture|temp|tmp)[_\-\s\d]*$/i.test(s)) {
    return true;
  }
  if (/^[0-9a-f]{8,}$/i.test(s)) return true;
  return false;
}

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
  hasDesk = true,
  onClose,
  onItemCreated,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiCutoutBlobRef = useRef<Blob | null>(null);
  const manualCutoutBlobRef = useRef<Blob | null>(null);
  const manualVersionRef = useRef(0);
  const resultCacheRef = useRef<Map<string, StickerizeResult>>(new Map());
  const liveTimerRef = useRef<number | null>(null);
  const runIdRef = useRef(0);
  const dragDepthRef = useRef(0);

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') return false;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? true;
    return finePointer && window.innerWidth >= 640;
  });
  const [isDragging, setIsDragging] = useState(false);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string>('');
  const [style, setStyle] = useState<StickerStyle | null>(null);
  const [cutoutMode, setCutoutMode] = useState<CutoutMode>('ai');
  const [manualEditing, setManualEditing] = useState(false);
  const [borderSize, setBorderSize] = useState(48);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [progressText, setProgressText] = useState('');
  const [progressRatio, setProgressRatio] = useState(0);
  const [result, setResult] = useState<StickerizeResult | null>(null);

  // Metadata fields (object inherits room's loveTarget automatically; date defaults to empty; placement happens visually in 3D room)
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [story, setStory] = useState('');

  // Gate placing: require user to pick a style first, and block accidental submission while AI cutout failed/running
  const cutoutRequired = style !== null && cutoutMode === 'ai' && style !== 'polaroid';
  const cutoutBlocked = result !== null && cutoutRequired && !result.cutoutApplied;
  const canPlace =
    style !== null && result !== null && !isProcessing && !isUploading && !cutoutBlocked && !manualEditing;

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
      setUploadError('');
      setIsDragging(false);
      dragDepthRef.current = 0;
    }
  }, [open, defaultLoveTarget]);

  useEffect(() => {
    return () => {
      if (rawPreviewUrl) URL.revokeObjectURL(rawPreviewUrl);
    };
  }, [rawPreviewUrl]);

  const resetAll = () => {
    runIdRef.current += 1;
    setSourceFile(null);
    setRawPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    aiCutoutBlobRef.current = null;
    manualCutoutBlobRef.current = null;
    manualVersionRef.current = 0;
    resultCacheRef.current.clear();
    setManualEditing(false);
    setStyle(null);
    setCutoutMode('ai');
    setResult(null);
    setTitle('');
    setDate('');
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
    nextMode: CutoutMode,
    nextBorder: number,
  ) =>
    `${nextStyle}|${nextMode}:${nextMode === 'manual' ? manualVersionRef.current : 0}|${nextBorder}`;

  const runPipeline = async (
    file: File,
    nextStyle: StickerStyle,
    nextMode: CutoutMode,
    nextBorder: number,
    forceBypassCache = false,
    silentRefresh = false,
  ) => {
    const cacheKey = makeCacheKey(nextStyle, nextMode, nextBorder);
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
    const precomputed =
      nextMode === 'manual'
        ? manualCutoutBlobRef.current
        : nextMode === 'ai' && !forceBypassCache
          ? aiCutoutBlobRef.current
          : null;
    const canSilent =
      silentRefresh && (nextMode !== 'ai' || nextStyle === 'polaroid' || Boolean(precomputed));
    if (!canSilent) {
      setIsProcessing(true);
      setProgressRatio(0.05);
      setProgressText('准备处理照片...');
    }
    setUploadError('');
    try {
      const useCutout = nextMode !== 'none' && nextStyle !== 'polaroid';
      const res = await processPhotoToSticker(file, {
        style: nextStyle,
        autoCutout: useCutout && (nextMode === 'ai' || Boolean(precomputed)),
        precomputedCutoutBlob: precomputed,
        warmth: 0,
        borderSize: nextBorder,
        onProgress: (stage, ratio) => {
          if (runIdRef.current !== thisRun || canSilent) return;
          setProgressText(stage);
          setProgressRatio(ratio);
        },
      });
      if (runIdRef.current !== thisRun) return;
      if (nextMode === 'ai' && res.cutoutBlob) {
        aiCutoutBlobRef.current = res.cutoutBlob;
      }
      if (nextMode !== 'ai' || nextStyle === 'polaroid' || res.cutoutApplied) {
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

  const scheduleLivePreview = (nextBorder: number) => {
    if (!sourceFile || !style || isProcessing) return;
    if (liveTimerRef.current) window.clearTimeout(liveTimerRef.current);
    liveTimerRef.current = window.setTimeout(() => {
      liveTimerRef.current = null;
      void runPipeline(sourceFile, style, cutoutMode, nextBorder, false, true);
    }, 55);
  };

  useEffect(() => {
    return () => {
      if (liveTimerRef.current) window.clearTimeout(liveTimerRef.current);
    };
  }, []);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('请选择或拖入图片格式文件（JPG / PNG / WebP 等）');
      return;
    }
    runIdRef.current += 1;
    aiCutoutBlobRef.current = null;
    manualCutoutBlobRef.current = null;
    manualVersionRef.current = 0;
    resultCacheRef.current.clear();
    setManualEditing(false);
    setIsProcessing(false);
    setUploadError('');
    setResult(null);
    // Show raw original photo immediately and wait for user to pick a processing style (no forced auto-cutout!)
    setStyle(null);
    setCutoutMode('ai');
    setSourceFile(file);
    const nextRawUrl = URL.createObjectURL(file);
    setRawPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextRawUrl;
    });
    const baseName = file.name.replace(/\.[^/.]+$/, '').slice(0, 14);
    if (!title && !isNoisyAutoFilename(baseName)) {
      setTitle(baseName);
    }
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
  }, [open, isDesktop, title]);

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

  const handleRetryCutout = () => {
    if (!sourceFile || !style) return;
    aiCutoutBlobRef.current = null;
    resultCacheRef.current.clear();
    setCutoutMode('ai');
    void runPipeline(sourceFile, style, 'ai', borderSize, true);
  };

  const handleSwitchCutoutMode = (nextMode: CutoutMode) => {
    setCutoutMode(nextMode);
    if (!sourceFile || !style || style === 'polaroid') return;
    if (nextMode === 'manual') {
      if (manualCutoutBlobRef.current) {
        setManualEditing(false);
        void runPipeline(sourceFile, style, 'manual', borderSize);
      } else {
        setManualEditing(true);
      }
      return;
    }
    setManualEditing(false);
    void runPipeline(sourceFile, style, nextMode, borderSize);
  };

  const handleApplyManualCutout = (blob: Blob) => {
    manualCutoutBlobRef.current = blob;
    manualVersionRef.current += 1;
    setCutoutMode('manual');
    setManualEditing(false);
    if (sourceFile && style) {
      void runPipeline(sourceFile, style, 'manual', borderSize);
    }
  };

  const handleSubmit = async () => {
    if (!style || !result || isProcessing || isUploading) return;
    if (cutoutRequired && !result.cutoutApplied) {
      setUploadError('自动抠图还没成功，已暂缓放入：请点上方「重试抠图」，或关闭「本地 AI 自动抠图」改用原图贴纸。');
      return;
    }
    setIsUploading(true);
    setUploadError('');
    try {
      const blob = await dataUrlToBlob(result.dataUrl);
      const { objectKey } = await uploadBlobToOss(blob, 'sticker');
      const initialZone: SurfaceZone =
        style === 'polaroid' ? 'back-wall' : hasDesk ? 'desk' : 'floor';
      const created = await createRoomItem(roomId, {
        title: title.trim() || '我的珍藏物件',
        loveTarget: defaultLoveTarget,
        date: date.trim(),
        story: story.trim(),
        imageKey: objectKey,
        aspectRatio: result.aspectRatio,
        stickerStyle: style,
        zone: initialZone,
        position: defaultPosForZone(initialZone),
        scale: style === 'polaroid' ? 0.9 : 0.85,
        rotation: initialZone === 'back-wall' ? (Math.random() - 0.5) * 0.1 : 0.2,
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#231914]/50 px-0 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#E7D8C5] shadow-paper sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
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
                    实拍小物做成贴纸、立牌或拍立得摆进房间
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

                {manualEditing && sourceFile ? (
                  <ManualCutoutEditor
                    sourceFile={sourceFile}
                    initialCutoutBlob={manualCutoutBlobRef.current || aiCutoutBlobRef.current}
                    aiCutoutBlob={aiCutoutBlobRef.current}
                    onApply={handleApplyManualCutout}
                    onCancel={() => {
                      setManualEditing(false);
                      if (!manualCutoutBlobRef.current && cutoutMode === 'manual') {
                        setCutoutMode('ai');
                      }
                    }}
                  />
                ) : (
                  <div
                    onClick={() => !isProcessing && !isUploading && fileInputRef.current?.click()}
                    className={`relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 transition ${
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
                          {style && style !== 'polaroid' && sourceFile && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCutoutMode('manual');
                                setManualEditing(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#D97B66]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#C85D48] transition hover:bg-[#D97B66] hover:text-white"
                            >
                              <Paintbrush className="h-3 w-3" />
                              <span>{manualCutoutBlobRef.current ? '继续手动修补' : '手动修补'}</span>
                            </button>
                          )}
                          {cutoutMode === 'ai' && style && style !== 'polaroid' && !result.cutoutApplied && (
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
                                <span
                                  className="max-w-[260px] truncate text-[10px] text-rose-500"
                                  title={result.cutoutError}
                                >
                                  原因：{result.cutoutError}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    ) : rawPreviewUrl ? (
                      <>
                        <img
                          src={rawPreviewUrl}
                          alt="原图预览"
                          className="max-h-52 max-w-full rounded-lg object-contain"
                        />
                        <span className="mt-2.5 rounded-full bg-[#D97B66]/15 px-3 py-1 text-[11px] font-semibold text-[#C85D48]">
                          请选择下方处理方式
                        </span>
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
                )}

                {/* Style Selector (unselected by default after picking a photo so user explicitly chooses processing mode) */}
                <div className="grid grid-cols-3 gap-2">
                  {STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setStyle(opt.id);
                        if (opt.id === 'polaroid') setManualEditing(false);
                        if (sourceFile) {
                          void runPipeline(sourceFile, opt.id, cutoutMode, borderSize);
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

                {/* Cutout Mode & Live Border Controls (only shown when a cutout style is selected; warmth slider removed!) */}
                {(sourceFile || (style && style !== 'polaroid')) && (
                  <div className="space-y-2.5 rounded-2xl border border-[#EADBC8] bg-white/70 p-3">
                    {style && style !== 'polaroid' && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-xs font-medium text-[#3A2E28]">
                            <Sparkles className="h-3.5 w-3.5 text-[#D97B66]" />
                            抠图方式
                          </span>
                          {cutoutMode === 'manual' && sourceFile && !manualEditing && (
                            <button
                              type="button"
                              onClick={() => setManualEditing(true)}
                              className="text-[11px] font-semibold text-[#D97B66] hover:underline"
                            >
                              打开修补画布
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EFE3D1]/70 p-0.5">
                          {(
                            [
                              { id: 'ai', label: 'AI 自动' },
                              { id: 'manual', label: '手动抠图' },
                              { id: 'none', label: '原图不抠' },
                            ] as { id: CutoutMode; label: string }[]
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSwitchCutoutMode(m.id)}
                              className={`whitespace-nowrap rounded-lg py-1.5 text-[11px] font-semibold transition ${
                                cutoutMode === m.id
                                  ? 'bg-[#D97B66] text-white shadow-sm'
                                  : 'text-[#6C584C] hover:bg-white/60'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {style && style !== 'polaroid' && (
                      <div>
                        <div className="flex justify-between text-[11px] text-[#7E6C60]">
                          <span>贴纸白边 / 水晶边厚度</span>
                          <span>{borderSize === 0 ? '无白边' : `${borderSize}%`}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={borderSize}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setBorderSize(next);
                            scheduleLivePreview(next);
                          }}
                          className="mt-1 w-full accent-[#D97B66]"
                        />
                      </div>
                    )}

                    {sourceFile && (
                      <div className="flex items-center justify-between pt-0.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 text-[11px] text-[#7E6C60] hover:text-[#3A2E28]"
                        >
                          <Upload className="h-3 w-3" /> 换一张图
                        </button>
                        {style && style !== 'polaroid' && (
                          <span className="text-[10px] text-[#9A887A]">拖动滑块实时预览</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Clean Memory Details (inherits room category; visual click-to-place after submit!) */}
              <div className="flex flex-col gap-3.5">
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
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                      <span>纪念日期</span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                        选填 · 留空则不显示
                      </span>
                    </label>
                    {date && (
                      <button
                        type="button"
                        onClick={() => setDate('')}
                        className="text-[11px] text-[#8C7A6E] hover:text-[#3A2E28]"
                      >
                        清空日期
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                <div className="flex-1">
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                    <span>物件背后的故事</span>
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                      选填
                    </span>
                  </label>
                  <textarea
                    rows={5}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    placeholder="记录下得到它的那一天、让你心动的小细节，或者想对TA说的一句话..."
                    className="w-full resize-none rounded-xl border border-[#E2CEB3] bg-white p-3 text-sm leading-relaxed text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                <div className="rounded-xl border border-[#EADBC8] bg-[#FAF4EB]/70 px-3 py-2 text-[11px] leading-relaxed text-[#7E6C60]">
                  点击「放入爱物集屋」后，按住物体上方的「按住拖动」即可自由摆放到墙面、桌面或地面。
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
                  ? '自动抠图还没成功：可点「重试抠图」、切换到「手动抠图」或直接选「原图」。'
                  : sourceFile && !style
                    ? '已展示原图，请在左侧选择「白边贴纸」「亚克力立牌」或「原图」'
                    : isProcessing
                      ? '后台正在处理照片，可先填写物件信息…'
                      : '放入后按住物体上方的「按住拖动」即可摆放到墙面、桌面或地面'}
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
                      ? '自动抠图未成功：请重试抠图、手动抠图或改选原图'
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
                  ) : sourceFile && !style ? (
                    <span>请选择处理方式</span>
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
