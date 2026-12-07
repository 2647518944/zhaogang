import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, Film, X } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { toast } from 'sonner';
import Image from '@client/src/components/ui/image';
import { cn } from '@client/src/lib/utils';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import type { Artwork } from '@shared/api.interface';

export interface LightboxProps {
  images: Artwork[];
  index: number;
  open: boolean;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  /** 小屏预览：作品按较小尺寸居中显示，关闭按钮贴在作品右上角。 */
  compact?: boolean;
}

const Lightbox: React.FC<LightboxProps> = ({
  images,
  index,
  open,
  onClose,
  onIndexChange,
  compact = false,
}) => {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const prevOverflow = useRef<string>('');

  const current = images[index];
  const total = images.length;
  const hasPrev = index > 0;
  const hasNext = index < total - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) {
      onIndexChange(index - 1);
      setImgLoaded(false);
    }
  }, [hasPrev, index, onIndexChange]);

  const goNext = useCallback(() => {
    if (hasNext) {
      onIndexChange(index + 1);
      setImgLoaded(false);
    }
  }, [hasNext, index, onIndexChange]);

  // Body scroll lock
  useEffect(() => {
    if (!open) return;
    prevOverflow.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    logger.debug('[Lightbox] opened, body scroll locked');
    return () => {
      document.body.style.overflow = prevOverflow.current;
      logger.debug('[Lightbox] closed, body scroll restored');
    };
  }, [open]);

  // Keyboard nav
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, goPrev, goNext]);

  // Reset load state when index changes
  useEffect(() => {
    setImgLoaded(false);
  }, [index]);

  const getFileExtension = (url: string): string => {
    const clean = url.split('?')[0].split('#')[0];
    const match = clean.match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1].toLowerCase() : '';
  };

  const getDownloadFileName = (artwork: Artwork): string => {
    const baseName = artwork.title?.trim() || 'artwork';
    const ext = getFileExtension(artwork.imageUrl);
    if (ext) return `${baseName}.${ext}`;
    if (artwork.mediaType === 'video') return `${baseName}.mp4`;
    return `${baseName}.jpg`;
  };

  const handleDownload = useCallback(async () => {
    if (!current || downloading) return;
    setDownloading(true);
    try {
      const fileName = getDownloadFileName(current);
      const response = await fetch(current.imageUrl, { mode: 'cors' });
      if (!response.ok) {
        throw new Error(`下载失败: ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
      toast.success('下载成功', { description: fileName });
      logger.debug('[Lightbox] downloaded:', fileName);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '下载失败';
      toast.error('下载失败', { description: msg });
      logger.error('[Lightbox] download failed:', err);
    } finally {
      setDownloading(false);
    }
  }, [current, downloading]);

  if (!current) return null;

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const mediaMaxH = compact ? '62vh' : '85vh';

  const downloadButton = (
    <button
      type="button"
      aria-label={downloading ? '下载中' : '下载原图'}
      onClick={(e) => {
        e.stopPropagation();
        handleDownload();
      }}
      disabled={downloading}
      className={
        compact
          ? 'flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/70 backdrop-blur-sm transition-colors hover:text-white disabled:opacity-50'
          : 'flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 md:h-12 md:w-12'
      }
    >
      {downloading ? (
        <ShutterSpinner size={compact ? 16 : 22} className="animate-spin text-primary-tint" />
      ) : (
        <Download size={compact ? 15 : 22} strokeWidth={1.5} />
      )}
    </button>
  );

  const closeButton = (
    <button
      type="button"
      aria-label="关闭"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className={
        compact
          ? 'flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/80 backdrop-blur-sm transition-colors hover:text-white'
          : 'flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white md:h-12 md:w-12'
      }
    >
      <X size={compact ? 16 : 24} strokeWidth={1.5} />
    </button>
  );

  const arrowClass = compact
    ? 'absolute top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/80 backdrop-blur-sm transition-colors hover:text-white'
    : 'absolute top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full text-white/70 transition-all hover:bg-white/10 hover:text-white md:h-14 md:w-14';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={cn(
            'lightbox-backdrop fixed inset-0 z-[100] flex flex-col items-center justify-center backdrop-blur-sm',
            compact ? 'bg-black/95' : 'bg-black/85',
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onClick={handleBackdropClick}
          role="dialog"
          aria-modal="true"
          aria-label="图片浏览"
        >
          {/* 大图模式：关闭/下载固定在视口右上角 */}
          {!compact && (
            <div className="absolute right-4 top-4 z-30 flex items-center gap-2 md:right-6 md:top-6">
              {downloadButton}
              {closeButton}
            </div>
          )}

          {/* Prev button */}
          {hasPrev && !compact && (
            <button type="button" aria-label="上一张" onClick={(e) => { e.stopPropagation(); goPrev(); }}
              className={`${arrowClass} left-4 md:left-8`}>
              <ChevronLeft size={28} strokeWidth={1.5} />
            </button>
          )}

          {/* Next button */}
          {hasNext && !compact && (
            <button type="button" aria-label="下一张" onClick={(e) => { e.stopPropagation(); goNext(); }}
              className={`${arrowClass} right-4 md:right-8`}>
              <ChevronRight size={28} strokeWidth={1.5} />
            </button>
          )}

          {/* Image container */}
          <div
            className={cn(
              'relative flex items-center justify-center',
              compact
                ? 'w-fit max-w-[min(78vw,64rem)]'
                : 'max-h-[85vh] w-full max-w-[90vw] px-16 md:px-24',
            )}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 小屏预览：按钮贴在作品右上角、箭头贴在作品两侧 */}
            {compact && (
              <>
                <div className="absolute -top-11 right-0 z-30 flex items-center gap-1">
                  {downloadButton}
                  {closeButton}
                </div>
                {hasPrev && (
                  <button type="button" aria-label="上一张" onClick={(e) => { e.stopPropagation(); goPrev(); }}
                    className={`${arrowClass} -left-12`}>
                    <ChevronLeft size={20} strokeWidth={1.5} />
                  </button>
                )}
                {hasNext && (
                  <button type="button" aria-label="下一张" onClick={(e) => { e.stopPropagation(); goNext(); }}
                    className={`${arrowClass} -right-12`}>
                    <ChevronRight size={20} strokeWidth={1.5} />
                  </button>
                )}
              </>
            )}

            <motion.div
              className={cn(
                'relative flex items-center justify-center',
                !compact && 'w-full',
              )}
              initial={{ opacity: 0, scale: 0.92, filter: 'blur(8px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.92, filter: 'blur(8px)' }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {current.mediaType === 'video' ? (
                <video
                  src={current.imageUrl}
                  className={cn(
                    'w-auto max-w-full object-contain',
                    compact && 'rounded-lg shadow-2xl ring-1 ring-white/10',
                  )}
                  style={{ maxHeight: mediaMaxH }}
                  controls
                  autoPlay
                  playsInline
                />
              ) : compact ? (
                <>
                  {/* 小屏预览用原生 img：按图片自身比例显示，不做裁切 */}
                    <img
                      src={current.imageUrl}
                      alt={current.title || '作品'}
                      className={cn(
                        'w-auto max-w-full rounded-lg object-contain shadow-2xl ring-1 ring-white/10',
                        imgLoaded ? 'opacity-100' : 'opacity-0',
                      )}
                      style={{ maxHeight: mediaMaxH, transition: 'opacity 0.5s ease-out' }}
                      onLoad={() => setImgLoaded(true)}
                      onError={() => setImgLoaded(true)}
                    />
                    {!imgLoaded && (
                      <ShutterSpinner size={22} className="absolute animate-spin text-primary/60" />
                    )}
                  </>
                ) : (
                  <Image
                    src={current.imageUrl}
                    alt={current.title || '作品'}
                    className={cn(
                      'max-h-[85vh] w-auto max-w-full object-contain',
                      imgLoaded ? 'opacity-100' : 'opacity-0',
                    )}
                    style={{
                      transition: 'opacity 0.6s ease-out',
                      maxHeight: '85vh',
                    }}
                    onLoad={() => setImgLoaded(true)}
                    priority
                  />
                )}
            </motion.div>
          </div>

          {/* Bottom info */}
          <div className="absolute bottom-6 left-0 right-0 z-30 flex items-center justify-center gap-4 px-6 text-center text-white/80 md:bottom-8">
            {current.title && (
              <span className="flex items-center gap-2 text-sm text-white/90 md:text-base">
                {current.mediaType === 'video' && (
                  <Film size={14} strokeWidth={1.5} className="shrink-0" />
                )}
                {current.title}
              </span>
            )}
            <span className="tnum text-xs text-white/60 md:text-sm">
              {index + 1} / {total}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Lightbox;
