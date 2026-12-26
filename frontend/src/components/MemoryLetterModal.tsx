import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, ImageDown, RotateCcw, Sparkles, X } from 'lucide-react';
import { LOVE_TARGET_META, RoomData } from '../types/room';

export interface DwellReceipt {
  itemTitle: string;
  seconds: number;
}

interface MemoryLetterModalProps {
  open: boolean;
  room: RoomData;
  hasLiked: boolean;
  receipt: DwellReceipt | null;
  onClose: () => void;
  onLike: () => void;
  onSavePostcard: () => void;
  onReExplore: () => void;
}

export const MemoryLetterModal: React.FC<MemoryLetterModalProps> = ({
  open,
  room,
  hasLiked,
  receipt,
  onClose,
  onLike,
  onSavePostcard,
  onReExplore,
}) => {
  const meta = LOVE_TARGET_META[room.loveTarget] || LOVE_TARGET_META.partner;
  const closingText =
    room.closingNote?.trim() ||
    room.subtitle?.trim() ||
    '谢谢你认真看完了这间屋子里的每一件珍藏。';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1612]/58 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="paper-card relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E5D3BC] bg-[#FFFDF8] p-7 text-center shadow-paper"
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-[#EFE3D1]/70 hover:text-[#3A2E28]"
              aria-label="关闭回忆信笺"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Warm wax-seal emblem */}
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#E2856D] to-[#C85A48] text-white shadow-[0_8px_20px_-4px_rgba(200,90,72,0.45)]">
              <Sparkles className="h-5 w-5" />
            </div>

            <div className="text-[11px] font-semibold tracking-[0.22em] text-[#C66B57]">
              ALL MEMORIES LIT · {room.items.length} 件珍藏已点亮
            </div>

            <h2 className="mt-1.5 font-serif text-2xl font-bold text-[#3A2E28]">{room.name}</h2>

            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#EADBC8] bg-[#FAF3E8] px-3 py-0.5 text-[11px] font-medium text-[#7E6C60]">
              <span>{meta.emoji}</span>
              <span>{meta.label}</span>
              <span>·</span>
              <span>屋主 {room.ownerNickname || '官方'}</span>
            </div>

            {/* Owner's Closing Note (Option A: custom note or default warm letter) */}
            <div className="my-5 rounded-2xl border border-[#EFE2D0] bg-[#FAF4EA]/75 px-5 py-5">
              <p className="font-serif text-base leading-8 text-[#3A2E28]">「{closingText}」</p>
              {!room.closingNote?.trim() && (
                <p className="mt-2 text-xs text-[#8C7A6E]">
                  谢谢你认真看完了这间屋子里的每一件珍藏。
                </p>
              )}
            </div>

            {/* Real dwell-time visitor receipt */}
            {receipt && (
              <p className="mb-5 text-xs text-[#8C7A6E]">
                回执：你来过这间屋子，在「
                <span className="font-semibold text-[#5A4A40]">{receipt.itemTitle}</span>」前停留了{' '}
                <span className="font-mono font-semibold text-[#C66B57]">{receipt.seconds}</span> 秒。
              </p>
            )}

            {/* Warm actions */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {room.isPublic && (
                <button
                  onClick={onLike}
                  className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold shadow-sm transition ${
                    hasLiked
                      ? 'bg-rose-100 text-rose-600'
                      : 'bg-gradient-to-r from-[#E2856D] to-[#D46755] text-white hover:brightness-105'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${hasLiked ? 'fill-current' : ''}`} />
                  <span>{hasLiked ? '已送出心意' : '送出一颗心意'}</span>
                </button>
              )}

              <button
                onClick={onSavePostcard}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E2CEB3] bg-white px-4 py-2.5 text-xs font-semibold text-[#3A2E28] transition hover:bg-[#FAF2E8]"
              >
                <ImageDown className="h-3.5 w-3.5 text-[#D97B66]" />
                <span>保存明信片</span>
              </button>

              <button
                onClick={onReExplore}
                className="inline-flex items-center gap-1 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-[#7E6C60] transition hover:bg-[#EFE3D1]/70 hover:text-[#3A2E28]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>再逛一遍</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
