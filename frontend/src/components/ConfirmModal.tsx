import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void | Promise<void>;
}

interface ConfirmModalProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

/**
 * Unified secondary confirmation dialog for all destructive or irreversible actions
 * (logout, delete room, delete asset, remove item, reset layout).
 */
export const ConfirmModal: React.FC<ConfirmModalProps> = ({ dialog, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  useEffect(() => {
    setConfirmError('');
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, busy, onClose]);

  const isDanger = (dialog?.tone ?? 'danger') === 'danger';

  const handleConfirm = async () => {
    if (!dialog || busy) return;
    setBusy(true);
    setConfirmError('');
    try {
      await dialog.onConfirm();
      onClose();
    } catch (err) {
      setConfirmError((err as Error).message || '操作失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && onClose()}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="relative w-full max-w-sm rounded-3xl border border-[#E7D8C5] bg-[#FFFDF9] p-6 text-[#3A2E28] shadow-2xl"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 8 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#8C7A6E] transition hover:bg-black/5 hover:text-[#3A2E28]"
              aria-label="关闭确认弹窗"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  isDanger ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 pr-4">
                <h3
                  id="confirm-modal-title"
                  className="font-serif text-base font-bold leading-snug text-[#3A2E28]"
                >
                  {dialog.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#736257]">
                  {dialog.description}
                </p>
                {confirmError && (
                  <p className="mt-2 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-600">
                    {confirmError}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl border border-[#E2CEB3] bg-white px-4 py-2 text-xs font-semibold text-[#6C584C] transition hover:bg-[#FAF2E8] disabled:opacity-50"
              >
                {dialog.cancelLabel || '取消'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-60 ${
                  isDanger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{dialog.confirmLabel || '确认'}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
