import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  Loader2,
  Paintbrush,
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

type ProcessMode = 'ai' | 'manual' | 'raw';
type CutoutStyle = 'diecut' | 'acrylic';

interface StickerStudioModalProps {
  open: boolean;
  roomId: string;
  defaultLoveTarget: LoveTarget;
  hasDesk?: boolean;
  onClose: () => void;
  onItemCreated: (item: RoomItem) => void;
}

const PROCESS_OPTIONS: {
  id: ProcessMode;
  name: string;
  desc: string;
  recommended?: boolean;
}[] = [
  { id: 'ai', name: 'AI 抠图', desc: '自动去背景', recommended: true },
  { id: 'manual', name: '手动抠图', desc: '擦除 · 恢复 · 魔棒' },
  { id: 'raw', name: '原图', desc: '保留完整背景' },
];

/** Returns true for meaningless auto-generated camera/WeChat/numeric filenames so we never pollute "物件名称" */
function isNoisyAutoFilename(rawName: string): boolean {
  const s = rawName.trim();
  if (!s) return true;
  if (/^[\d_\-\s().]+$/.test(s)) return true;
  if (
    /^(img|dsc|pxl|mvimg|mmexport|wx_camera|screenshot|screen|photo|image|pic|media|wechat|file|snap|capture|temp|tmp)[_\-\s\d]*$/i.test(
      s,
    )
  ) {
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
  const [processMode, setProcessMode] = useState<ProcessMode | null>(null);
  const [cutoutStyle, setCutoutStyle] = useState<CutoutStyle>('diecut');
  const [manualEditing, setManualEditing] = useState(false);
  const [borderSize, setBorderSize] = useState(48);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [progressText, setProgressText] = useState('');
  const [progressRatio, setProgressRatio] = useState(0);
  const [result, setResult] = useState<StickerizeResult | null>(null);

  const [title, setTitle] = useState('');
  const [showTitleOnImage, setShowTitleOnImage] = useState(true);
  const [date, setDate] = useState('');
  const [story, setStory] = useState('');

  const effectiveStyle: StickerStyle | null =
    processMode === null ? null : processMode === 'raw' ? 'polaroid' : cutoutStyle;
  const cutoutBlocked =
    result !== null && processMode === 'ai' && !result.cutoutApplied;
  const canPlace =
    processMode !== null &&
    result !== null &&
    !isProcessing &&
    !isUploading &&
    !cutoutBlocked &&
    !manualEditing;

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

  useEffect(() => {
    return () => {
      if (liveTimerRef.current) window.clearTimeout(liveTimerRef.current);
    };
  }, []);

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
    setProcessMode(null);
    setCutoutStyle('diecut');
    setResult(null);
    setTitle('');
    setShowTitleOnImage(true);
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
    nextMode: ProcessMode,
    nextStyle: CutoutStyle,
    nextBorder: number,
    caption: string,
  ) =>
    `${nextMode}:${nextMode === 'manual' ? manualVersionRef.current : 0}|${nextMode === 'raw' ? 'raw' : `${nextStyle}|${nextBorder}`}|${caption}`;

  const runPipeline = async (
    file: File,
    nextMode: ProcessMode,
    nextStyle: CutoutStyle,
    nextBorder: number,
    caption: string,
    forceBypassCache = false,
    silentRefresh = false,
  ) => {
    const cleanCaption = caption.trim();
    const cacheKey = makeCacheKey(nextMode, nextStyle, nextBorder, cleanCaption);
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
      silentRefresh && (nextMode !== 'ai' || Boolean(precomputed));
    if (!canSilent) {
      setIsProcessing(true);
      setProgressRatio(0.05);
      setProgressText('准备处理照片...');
    }
    setUploadError('');
    try {
      const apiStyle: StickerStyle = nextMode === 'raw' ? 'polaroid' : nextStyle;
      const res = await processPhotoToSticker(file, {
        style: apiStyle,
        autoCutout: nextMode === 'ai' || (nextMode === 'manual' && Boolean(precomputed)),
        precomputedCutoutBlob: precomputed,
        warmth: 0,
        borderSize: nextBorder,
        captionText: cleanCaption,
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
      if (nextMode !== 'ai' || res.cutoutApplied) {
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

  const scheduleLiveRefresh = (nextBorder: number, nextCaption: string) => {
    if (!sourceFile || !processMode || isProcessing) return;
    if (liveTimerRef.current) window.clearTimeout(liveTimerRef.current);
    liveTimerRef.current = window.setTimeout(() => {
      liveTimerRef.current = null;
      void runPipeline(sourceFile, processMode, cutoutStyle, nextBorder, nextCaption, false, true);
    }, 75);
  };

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
    // Show raw original photo immediately and wait for user to pick AI / Manual / Raw
    setProcessMode(null);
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

  const currentCaption = showTitleOnImage ? title : '';

  const handleSelectProcessMode = (nextMode: ProcessMode) => {
    setProcessMode(nextMode);
    if (!sourceFile) return;
    if (nextMode === 'manual') {
      if (manualCutoutBlobRef.current) {
        setManualEditing(false);
        void runPipeline(sourceFile, 'manual', cutoutStyle, borderSize, currentCaption);
      } else {
        setManualEditing(true);
      }
      return;
    }
    setManualEditing(false);
    void runPipeline(sourceFile, nextMode, cutoutStyle, borderSize, currentCaption);
  };

  const handleSelectCutoutStyle = (nextStyle: CutoutStyle) => {
    setCutoutStyle(nextStyle);
    if (!sourceFile || !processMode || processMode === 'raw') return;
    void runPipeline(sourceFile, processMode, nextStyle, borderSize, currentCaption, false, true);
  };

  const handleRetryCutout = () => {
    if (!sourceFile) return;
    aiCutoutBlobRef.current = null;
    resultCacheRef.current.clear();
    setProcessMode('ai');
    setManualEditing(false);
    void runPipeline(sourceFile, 'ai', cutoutStyle, borderSize, currentCaption, true);
  };

  const handleApplyManualCutout = (blob: Blob) => {
    manualCutoutBlobRef.current = blob;
    manualVersionRef.current += 1;
    setProcessMode('manual');
    setManualEditing(false);
    if (sourceFile) {
      void runPipeline(sourceFile, 'manual', cutoutStyle, borderSize, currentCaption);
    }
  };

  const handleSubmit = async () => {
    if (!effectiveStyle || !result || isProcessing || isUploading) return;
    if (processMode === 'ai' && !result.cutoutApplied) {
      setUploadError('AI 抠图还没成功：可点「重试抠图」、切到「手动抠图」或直接选「原图」。');
      return;
    }
    setIsUploading(true);
    setUploadError('');
    try {
      const blob = await dataUrlToBlob(result.dataUrl);
      const { objectKey } = await uploadBlobToOss(blob, 'sticker');
      const initialZone: SurfaceZone =
        effectiveStyle === 'polaroid' ? 'back-wall' : hasDesk ? 'desk' : 'floor';
      const created = await createRoomItem(roomId, {
        title: title.trim() || '我的珍藏物件',
        loveTarget: defaultLoveTarget,
        date: date.trim(),
        story: story.trim(),
        imageKey: objectKey,
        aspectRatio: result.aspectRatio,
        stickerStyle: effectiveStyle,
        zone: initialZone,
        position: defaultPosForZone(initialZone),
        scale: effectiveStyle === 'polaroid' ? 0.9 : 0.85,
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
            {/* Clean Header (Zero subtitle fluff!) */}
            <div className="flex items-center justify-between border-b border-[#EFE3D1] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97B66]/15 text-[#D97B66]">
                  <Wand2 className="h-4 w-4" />
                </span>
                <h2 className="font-serif text-base font-bold text-[#3A2E28]">上传物件</h2>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#7E6C60] hover:bg-[#EFE3D1]/70"
                aria-label="关闭上传物件"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="lovory-scroll grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-2">
              {/* Left Column: Photo Upload, Preview & Processing Options */}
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
                      if (!manualCutoutBlobRef.current && processMode === 'manual') {
                        setProcessMode(aiCutoutBlobRef.current ? 'ai' : null);
                      }
                    }}
                  />
                ) : (
                  <div
                    onClick={() => !isProcessing && !isUploading && fileInputRef.current?.click()}
                    className={`relative flex min-h-[216px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 transition ${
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
                          alt="物件预览"
                          className="max-h-52 max-w-full object-contain"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                          <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-medium text-[#6C584C] shadow-sm">
                            {formatFileSize(result.originalBytes)} → {formatFileSize(result.outputBytes)} (WebP)
                          </span>
                          {(processMode === 'ai' || processMode === 'manual') && sourceFile && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProcessMode('manual');
                                setManualEditing(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#D97B66]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#C85D48] transition hover:bg-[#D97B66] hover:text-white"
                            >
                              <Paintbrush className="h-3 w-3" />
                              <span>{manualCutoutBlobRef.current ? '继续修补' : '手动修补'}</span>
                            </button>
                          )}
                          {processMode === 'ai' && !result.cutoutApplied && (
                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRetryCutout();
                                }}
                                className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100"
                              >
                                AI 抠图未生效 · 点此重试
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
                          请选择处理方式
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
                      </div>
                    )}
                  </div>
                )}

                {/* Primary 3-Way Processing Mode Selector: AI 抠图（推荐） | 手动抠图 | 原图 */}
                <div className="grid grid-cols-3 gap-2">
                  {PROCESS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectProcessMode(opt.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        processMode === opt.id
                          ? 'border-[#D97B66] bg-[#FDF1EC] shadow-sm'
                          : 'border-[#E7D8C5] bg-white/80 hover:border-[#D9B69E]'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-[#3A2E28]">{opt.name}</span>
                        {opt.recommended && (
                          <span className="rounded bg-[#D97B66]/15 px-1 py-0.5 text-[9px] font-semibold leading-none text-[#C85D48]">
                            推荐
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10px] leading-tight text-[#8C7A6E]">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Secondary Cutout Style & Live Border Controls (ONLY shown for AI 抠图 / 手动抠图) */}
                {(sourceFile || processMode === 'ai' || processMode === 'manual') && (
                  <div className="space-y-2.5 rounded-2xl border border-[#EADBC8] bg-white/70 p-3">
                    {(processMode === 'ai' || processMode === 'manual') && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#3A2E28]">呈现样式</span>
                          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EFE3D1]/70 p-0.5">
                            {(
                              [
                                { id: 'diecut', label: '白边贴纸' },
                                { id: 'acrylic', label: '亚克力立牌' },
                              ] as { id: CutoutStyle; label: string }[]
                            ).map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => handleSelectCutoutStyle(s.id)}
                                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  cutoutStyle === s.id
                                    ? 'bg-[#D97B66] text-white shadow-sm'
                                    : 'text-[#6C584C] hover:bg-white/60'
                                }`}
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-[#7E6C60]">
                            <span>白边 / 水晶边厚度</span>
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
                              scheduleLiveRefresh(next, currentCaption);
                            }}
                            className="mt-1 w-full accent-[#D97B66]"
                          />
                        </div>
                      </>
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
                        {processMode === 'manual' && !manualEditing && (
                          <button
                            type="button"
                            onClick={() => setManualEditing(true)}
                            className="text-[11px] font-semibold text-[#D97B66] hover:underline"
                          >
                            打开修补画布
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Clean Memory Details (Zero premature drag-tutorial walls of text!) */}
              <div className="flex flex-col gap-3.5">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                      <span>物件名称</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                        必填
                      </span>
                    </label>
                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-[#EFE3D1]/80 p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowTitleOnImage(true);
                          scheduleLiveRefresh(borderSize, title);
                        }}
                        className={`rounded-md px-2 py-0.5 font-semibold transition ${
                          showTitleOnImage
                            ? 'bg-[#D97B66] text-white shadow-sm'
                            : 'text-[#6C584C] hover:bg-white/60'
                        }`}
                      >
                        显示名称
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowTitleOnImage(false);
                          scheduleLiveRefresh(borderSize, '');
                        }}
                        className={`rounded-md px-2 py-0.5 font-semibold transition ${
                          !showTitleOnImage
                            ? 'bg-[#D97B66] text-white shadow-sm'
                            : 'text-[#6C584C] hover:bg-white/60'
                        }`}
                      >
                        不显示
                      </button>
                    </div>
                  </div>
                  <input
                    value={title}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTitle(next);
                      if (showTitleOnImage) {
                        scheduleLiveRefresh(borderSize, next);
                      }
                    }}
                    placeholder="给这件小物起个名字"
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-sm text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#6C584C]">
                      <span>纪念日期</span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                        选填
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
                    placeholder="写下关于它的一段回忆，或想说的一句话..."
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

            {/* Clean Footer (Only shows status feedback when needed — zero unnecessary instruction clutter) */}
            <div className="flex items-center justify-between gap-3 border-t border-[#EFE3D1] bg-[#FAF4EB]/90 px-4 py-3 sm:px-5">
              <span className="hidden min-w-0 flex-1 text-[11px] leading-relaxed text-[#8C7A6E] sm:block">
                {cutoutBlocked
                  ? 'AI 抠图未成功：可点「重试」、切到「手动抠图」或直接选「原图」。'
                  : isProcessing
                    ? '后台正在处理照片，可先填写物件信息…'
                    : ''}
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
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D97B66] px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-[#C66A56] disabled:cursor-not-allowed disabled:opacity-45 sm:px-5"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> 上传中...
                    </>
                  ) : isProcessing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> 处理中...
                    </>
                  ) : sourceFile && !processMode ? (
                    <span>请选择处理方式</span>
                  ) : cutoutBlocked ? (
                    <span>AI 抠图未成功</span>
                  ) : (
                    <>
                      <Check className="h-4 w-4" /> 放入房间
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
