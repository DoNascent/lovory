import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Mic,
  Move,
  Pause,
  Play,
  Square,
  Trash2,
  X,
  Check,
  Edit3,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { RoomItem, SURFACE_ZONE_META } from '../types/room';
import { OSS_IMG_CORS, uploadBlobToOss } from '../utils/api';
import { ConfirmDialogState } from './ConfirmModal';

interface MemoryCardModalProps {
  item: RoomItem | null;
  isFirstDiscovery?: boolean;
  canEdit: boolean;
  onClose: () => void;
  onUpdateItem: (id: string, patch: Partial<RoomItem>) => Promise<void> | void;
  onDeleteItem: (id: string) => Promise<void> | void;
  onStartAdjust: (item: RoomItem) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

const CARD_OPEN_SPARKLES = [
  { x: -165, y: -185, delay: 0.0, size: 14 },
  { x: 0, y: -215, delay: 0.04, size: 12 },
  { x: 165, y: -180, delay: 0.02, size: 15 },
  { x: 235, y: -60, delay: 0.06, size: 11 },
  { x: 230, y: 75, delay: 0.03, size: 13 },
  { x: 155, y: 205, delay: 0.07, size: 12 },
  { x: -10, y: 220, delay: 0.05, size: 10 },
  { x: -165, y: 200, delay: 0.02, size: 14 },
  { x: -235, y: 70, delay: 0.06, size: 11 },
  { x: -230, y: -65, delay: 0.03, size: 13 },
];

export const MemoryCardModal: React.FC<MemoryCardModalProps> = ({
  item,
  isFirstDiscovery = false,
  canEdit,
  onClose,
  onUpdateItem,
  onDeleteItem,
  onStartAdjust,
  onRequestConfirm,
}) => {
  const [isEditingText, setIsEditingText] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftStory, setDraftStory] = useState('');
  const [audioError, setAudioError] = useState('');

  // Voice memo recording & playback
  const [isRecording, setIsRecording] = useState(false);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (item) {
      setDraftTitle(item.title);
      setDraftDate(item.date);
      setDraftStory(item.story);
      setIsEditingText(false);
      setIsPlaying(false);
      setAudioError('');
    }
    return () => {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore stop errors on teardown
        }
      }
      mediaRecorderRef.current = null;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      setIsRecording(false);
    };
  }, [item?.id]);

  const handleSaveText = async () => {
    if (!item) return;
    await onUpdateItem(item.id, {
      title: draftTitle.trim() || item.title,
      date: draftDate.trim(),
      story: draftStory.trim(),
    });
    setIsEditingText(false);
  };

  const toggleRecording = async () => {
    if (!item || !canEdit) return;
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const recordingItemId = item.id;
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        if (!mountedRef.current) return;
        const rawMime = (recorder.mimeType || 'audio/webm').split(';')[0].trim();
        const blob = new Blob(audioChunksRef.current, { type: rawMime || 'audio/webm' });
        setIsUploadingAudio(true);
        setAudioError('');
        try {
          const { objectKey } = await uploadBlobToOss(blob, 'audio');
          if (!mountedRef.current) return;
          await onUpdateItem(recordingItemId, { audioKey: objectKey });
        } catch (err) {
          if (mountedRef.current) {
            setAudioError((err as Error).message || '语音上传失败，请稍后重试');
          }
        } finally {
          if (mountedRef.current) setIsUploadingAudio(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setAudioError('无法访问麦克风，请检查浏览器录音权限');
    }
  };

  const togglePlayAudio = () => {
    if (!item?.audioUrl) return;
    if (isPlaying && audioElRef.current) {
      audioElRef.current.pause();
      setIsPlaying(false);
      return;
    }
    const audio = new Audio(item.audioUrl);
    audioElRef.current = audio;
    audio.onended = () => setIsPlaying(false);
    audio.play().catch(() => setIsPlaying(false));
    setIsPlaying(true);
  };

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#231914]/45 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <div className="relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            {/* Stage-1 discovery starlight burst radiating around the memory card on open */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
              {CARD_OPEN_SPARKLES.map((sp, idx) => (
                <motion.span
                  key={`${item.id}-sp-${idx}`}
                  initial={{ opacity: 0, x: sp.x * 0.48, y: sp.y * 0.48, scale: 0.2, rotate: -25 }}
                  animate={{
                    opacity: [0, 0.95, 0],
                    x: sp.x,
                    y: sp.y,
                    scale: [0.2, 1.15, 0.4],
                    rotate: 45,
                  }}
                  transition={{ duration: 0.85, delay: sp.delay, ease: 'easeOut' }}
                  style={{ fontSize: sp.size }}
                  className="absolute text-[#FFE099] drop-shadow-[0_0_8px_rgba(255,212,128,0.9)]"
                >
                  ✦
                </motion.span>
              ))}
            </div>

            <motion.div
              className="paper-card relative w-full overflow-hidden rounded-3xl border border-[#E7D8C5] shadow-paper"
              initial={{ opacity: 0, scale: 0.88, y: 22 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            >
              {/* Top decorative washi tape accent */}
              <div className="pointer-events-none absolute -top-2 left-1/2 h-6 w-28 -translate-x-1/2 -rotate-2 rounded-sm bg-[#F2C0AE]/80 shadow-sm" />

              {isFirstDiscovery && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="pointer-events-none absolute left-4 top-4 z-10 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E48B6E] to-[#D46755] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>发现新珍藏</span>
                </motion.div>
              )}

            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#7E6C60] shadow-sm transition hover:bg-white hover:text-[#3A2E28]"
              aria-label="关闭记忆卡片"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Sticker Preview Showcase */}
            <div className="relative flex h-56 items-center justify-center bg-gradient-to-b from-[#F5E9DA]/80 to-[#FDF9F3] p-6">
              <img
                src={item.imageUrl}
                alt={item.title}
                crossOrigin={OSS_IMG_CORS}
                className="max-h-44 max-w-full object-contain drop-shadow-[0_12px_18px_rgba(74,52,38,0.22)]"
              />
              <span className="absolute bottom-3 left-4 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#7E6C60] shadow-sm">
                位置 · {SURFACE_ZONE_META[item.zone].label}
              </span>
            </div>

            {/* Card Story Content */}
            <div className="lovory-scroll max-h-[44dvh] overflow-y-auto px-6 pb-6 pt-4">
              {(item.date || (canEdit && !isEditingText)) && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {item.date && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#8C7A6E]">
                      <Calendar className="h-3.5 w-3.5" />
                      {item.date}
                    </span>
                  )}
                  {canEdit && !isEditingText && (
                    <button
                      onClick={() => setIsEditingText(true)}
                      className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-[#8C7A6E] transition hover:bg-[#EFE3D1]/60 hover:text-[#3A2E28]"
                    >
                      <Edit3 className="h-3 w-3" /> 编辑文字
                    </button>
                  )}
                </div>
              )}

              {isEditingText ? (
                <div className="space-y-3">
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="物件名称"
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-2 text-base font-semibold text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                  <input
                    type="date"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2CEB3] bg-white px-3 py-1.5 text-xs text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                  <textarea
                    rows={4}
                    value={draftStory}
                    onChange={(e) => setDraftStory(e.target.value)}
                    placeholder="写下这件物品背后关于爱的故事..."
                    className="w-full resize-none rounded-xl border border-[#E2CEB3] bg-white p-3 text-sm leading-relaxed text-[#3A2E28] outline-none focus:border-[#D97B66]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setIsEditingText(false)}
                      className="rounded-xl px-3 py-1.5 text-xs text-[#7E6C60] hover:bg-[#EFE3D1]/60"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleSaveText}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#D97B66] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-[#C66B57]"
                    >
                      <Check className="h-3.5 w-3.5" /> 保存回忆
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h3 className="font-serif text-xl font-bold text-[#3A2E28]">{item.title}</h3>
                  <p className="mt-2.5 whitespace-pre-wrap text-sm leading-7 text-[#5A4A40]">
                    {item.story || '这件物品静静地躺在屋里，等待屋主写下它的故事。'}
                  </p>
                </>
              )}

              {/* Voice Memo Bar */}
              {(item.audioUrl || canEdit) && (
                <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#EADBC8] bg-[#F8F1E7]/75 px-3.5 py-2.5">
                  {item.audioUrl ? (
                    <button
                      onClick={togglePlayAudio}
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#3A2E28]"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D97B66] text-white shadow-sm">
                        {isPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5" />
                        )}
                      </span>
                      <span>{isPlaying ? '正在播放语音留言...' : '播放这件物品的语音记忆'}</span>
                    </button>
                  ) : (
                    <span className="text-xs text-[#8C7A6E]">
                      {isUploadingAudio
                        ? '正在保存语音记忆...'
                        : isRecording
                          ? `正在录音 ${recordSeconds}s...`
                          : '留一段语音给未来的TA或自己'}
                    </span>
                  )}

                  {canEdit && (
                    <button
                      disabled={isUploadingAudio}
                      onClick={toggleRecording}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        isRecording
                          ? 'animate-pulse bg-rose-500 text-white'
                          : 'bg-white text-[#6C584C] shadow-sm hover:bg-[#FFF8EE]'
                      }`}
                    >
                      {isUploadingAudio ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isRecording ? (
                        <>
                          <Square className="h-3 w-3 fill-current" /> 停止
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5" /> {item.audioUrl ? '重录' : '录音'}
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {audioError && (
                <div className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs text-rose-600">
                  {audioError}
                </div>
              )}

              {/* Footer Actions (owner only) */}
              {canEdit && (
                <div className="mt-5 flex items-center justify-between border-t border-[#EFE3D1] pt-4">
                  <button
                    onClick={() => {
                      onStartAdjust(item);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EFE3D1]/80 px-3.5 py-2 text-xs font-medium text-[#3A2E28] transition hover:bg-[#E7D4BC]"
                  >
                    <Move className="h-3.5 w-3.5" /> 调整摆放位置
                  </button>

                  <button
                    onClick={() =>
                      onRequestConfirm({
                        title: `确定移出「${item.title}」吗？`,
                        description:
                          '移出后该物件会从这间房间消失，但原贴纸素材仍保留在你的素材库中。',
                        confirmLabel: '确认移出',
                        tone: 'danger',
                        onConfirm: async () => {
                          await onDeleteItem(item.id);
                          onClose();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> 移出房间
                  </button>
                </div>
              )}
            </div>
          </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
