import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, Smartphone, X } from 'lucide-react';
import {
  GeneratedImageResult,
  isWeChatOrInAppBrowser,
  triggerImageDownload,
} from '../utils/postcard';

interface ImagePreviewModalProps {
  image: (GeneratedImageResult & { title?: string }) | null;
  onClose: () => void;
}

/**
 * Universal image preview & save lightbox for vouchers, QR posters, and 3D postcards.
 * - In WeChat / in-app WebViews where <a download> is blocked: hides the download button and
 *   shows a clear long-press-to-save instruction directly under the real <img>.
 * - In standard desktop / mobile browsers: shows a one-click Download button alongside long-press support.
 */
export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ image, onClose }) => {
  const [downloaded, setDownloaded] = useState(false);
  const inApp = isWeChatOrInAppBrowser();
  const isWeChat =
    typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent || '');

  useEffect(() => {
    setDownloaded(false);
  }, [image?.dataUrl]);

  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [image, onClose]);

  const handleDownload = () => {
    if (!image) return;
    triggerImageDownload(image.dataUrl, image.filename);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2000);
  };

  return (
    <AnimatePresence>
      {image && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col items-center gap-3.5"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header bar */}
            <div className="flex w-full items-center justify-between px-1 text-white">
              <span className="truncate font-serif text-sm font-bold text-[#FFF8EE]">
                {image.title || '预览图片'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                aria-label="关闭图片预览"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Real <img> element so WeChat & iOS Safari native long-press "保存图片 / 发送给朋友" works 100% */}
            <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black/20 p-1 shadow-2xl">
              <img
                src={image.dataUrl}
                alt={image.title || 'Lovory 纪念图片'}
                className="max-h-[68dvh] w-auto max-w-full rounded-xl object-contain shadow-xl"
                style={{
                  WebkitTouchCallout: 'default',
                  userSelect: 'auto',
                }}
              />
            </div>

            {/* Action footer: WeChat/In-App -> long-press instruction ONLY; Standard browser -> Download button */}
            {inApp ? (
              <div className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/15 px-4 py-3 text-center text-xs font-semibold text-[#FFF8EE] backdrop-blur-md">
                <Smartphone className="h-4 w-4 shrink-0 text-[#F4A68E]" />
                <span>
                  {isWeChat
                    ? '微信浏览器请长按上方图片保存，或直接转发给好友'
                    : '请长按上方图片保存到相册，或直接转发给好友'}
                </span>
              </div>
            ) : (
              <div className="flex w-full flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-xs font-bold text-white shadow-lg transition active:scale-[0.98] ${
                    downloaded
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-gradient-to-r from-[#E2856D] to-[#D46755] hover:brightness-105'
                  }`}
                >
                  {downloaded ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>{downloaded ? '已开始下载' : '下载图片'}</span>
                </button>
                <span className="text-[11px] text-white/65">手机端也可直接长按上方图片保存</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
