import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Aperture,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Maximize,
  Minimize,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@lark-apaas/client-toolkit/logger';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import { cn } from '@client/src/lib/utils';
import type { LightboxImage } from '@client/src/components/ImageLightbox';

interface ClientImmersiveViewerProps {
  images: LightboxImage[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 3;
const SCALE_STEP = 0.25;

const fileExtension = (url: string): string => {
  const clean = url.split('?')[0].split('#')[0];
  const match = clean.match(/\.([a-zA-Z0-9]+)$/);
  return match ? match[1].toLowerCase() : 'jpg';
};

const exifText = (image: LightboxImage): string => {
  const artwork = image.artwork;
  if (!artwork) return image.caption || image.alt;
  const iso = artwork.iso
    ? String(artwork.iso).toUpperCase().startsWith('ISO')
      ? String(artwork.iso)
      : `ISO${artwork.iso}`
    : null;
  const parts = [
    artwork.cameraModel,
    artwork.focalLength,
    artwork.aperture,
    artwork.shutterSpeed,
    iso,
    artwork.takenAt,
  ].filter((part) => part !== null && part !== undefined && part !== '');
  return parts.length > 0 ? parts.join(' · ') : image.caption || image.alt;
};

const ClientImmersiveViewer: React.FC<ClientImmersiveViewerProps> = ({
  images,
  index,
  onClose,
  onIndexChange,
}) => {
  const isOpen = index !== null;
  const currentImage = index !== null ? images[index] : null;
  const mediaKey = currentImage ? `${index}:${currentImage.src}` : null;
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [thumbnailAspects, setThumbnailAspects] = useState<
    Record<number, number>
  >({});
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const filmstripRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef({ x: 0, y: 0, posX: 0, posY: 0 });
  const dragMoved = useRef(false);
  const touchStartX = useRef<number | null>(null);

  const isVideo = currentImage?.artwork?.mediaType === 'video';
  const reduceMotion = useReducedMotion();

  const resetZoom = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, []);

  const goPrev = useCallback(() => {
    if (index === null || images.length <= 1) return;
    resetZoom();
    onIndexChange((index - 1 + images.length) % images.length);
  }, [index, images.length, onIndexChange, resetZoom]);

  const goNext = useCallback(() => {
    if (index === null || images.length <= 1) return;
    resetZoom();
    onIndexChange((index + 1) % images.length);
  }, [index, images.length, onIndexChange, resetZoom]);

  useEffect(() => {
    setLoaded(false);
    setLoadFailed(false);
    resetZoom();
  }, [mediaKey, resetZoom]);

  useEffect(() => {
    if (isOpen) containerRef.current?.focus({ preventScroll: true });
    else videoRef.current?.pause();
  }, [isOpen]);

  // 胶片条让当前作品保持可见
  useEffect(() => {
    if (index === null) return;
    filmstripRef.current
      ?.querySelector(`[data-thumb="${index}"]`)
      ?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', inline: 'center', block: 'nearest' });
  }, [index, isOpen, reduceMotion]);

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (isVideo) return;
      const delta = event.deltaY < 0 ? SCALE_STEP : -SCALE_STEP;
      setScale((prev) => {
        const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev + delta));
        if (next === MIN_SCALE) setPosition({ x: 0, y: 0 });
        return next;
      });
    },
    [isVideo],
  );

  const toggleZoom = useCallback(() => {
    if (isVideo) return;
    setScale((prev) => {
      if (prev >= MAX_SCALE) {
        setPosition({ x: 0, y: 0 });
        return MIN_SCALE;
      }
      return Math.min(MAX_SCALE, prev + 1);
    });
  }, [isVideo]);

  // 浏览器全屏状态同步：进入后隐藏 EXIF 与胶片条，专注看图。
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current?.requestFullscreen();
      }
    } catch (err) {
      logger.error('[ClientImmersiveViewer] fullscreen failed:', err);
      toast.error('当前浏览器不支持全屏');
    }
  }, []);

  const handleShare = useCallback(async () => {
    if (!currentImage) return;
    const url = new URL(currentImage.src, window.location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: currentImage.alt, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('作品链接已复制');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        toast.success('作品链接已复制');
      } catch (clipboardErr) {
        logger.error('[ClientImmersiveViewer] share failed:', clipboardErr);
        toast.error('分享失败，请稍后重试');
      }
    }
  }, [currentImage]);

  const handleDownload = useCallback(async () => {
    if (!currentImage || downloading) return;
    setDownloading(true);
    try {
      const fileName = `${currentImage.alt?.trim() || 'artwork'}.${fileExtension(currentImage.src)}`;
      const response = await fetch(currentImage.src, { mode: 'cors' });
      if (!response.ok) throw new Error(`下载失败: ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success('下载成功', { description: fileName });
    } catch (err) {
      logger.error('[ClientImmersiveViewer] download failed:', err);
      toast.error('下载失败，请稍后重试');
    } finally {
      setDownloading(false);
    }
  }, [currentImage, downloading]);

  // 快捷键：← → 切换 / 数字跳图 / F 全屏 / D 下载 / ESC 关闭
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        // 全屏时第一次 ESC 只退出专注模式，保留看图。
        if (isFullscreen) {
          document.exitFullscreen().catch(() => undefined);
          return;
        }
        onClose();
        return;
      }
      if (target?.tagName === 'VIDEO') return;
      if (event.key === 'ArrowLeft') goPrev();
      if (event.key === 'ArrowRight') goNext();
      if (/^[1-9]$/.test(event.key)) {
        const targetIndex = Number(event.key) - 1;
        if (targetIndex < images.length) {
          resetZoom();
          onIndexChange(targetIndex);
        }
      }
      const key = event.key.toLowerCase();
      if (key === 'f') handleFullscreen();
      if (key === 'd') handleDownload();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    onClose,
    goPrev,
    goNext,
    isFullscreen,
    images.length,
    onIndexChange,
    resetZoom,
    handleFullscreen,
    handleDownload,
  ]);

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (scale <= MIN_SCALE || isVideo) return;
      event.preventDefault();
      dragMoved.current = false;
      setIsDragging(true);
      dragStart.current = {
        x: event.clientX,
        y: event.clientY,
        posX: position.x,
        posY: position.y,
      };
    },
    [scale, position, isVideo],
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isDragging) return;
      const dx = event.clientX - dragStart.current.x;
      const dy = event.clientY - dragStart.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved.current = true;
      setPosition({
        x: dragStart.current.posX + dx,
        y: dragStart.current.posY + dy,
      });
    },
    [isDragging],
  );

  const stopDragging = useCallback(() => setIsDragging(false), []);

  // 单击缩放：拖拽平移后的抬手不触发缩放。
  const handleImageClick = useCallback(() => {
    if (dragMoved.current) {
      dragMoved.current = false;
      return;
    }
    toggleZoom();
  }, [toggleZoom]);

  // 触摸滑动切换（未放大时生效）
  const handleTouchStart = useCallback(
    (event: React.TouchEvent<HTMLDivElement>) => {
      touchStartX.current =
        scale <= MIN_SCALE && !isVideo ? event.touches[0].clientX : null;
    },
    [scale, isVideo],
  );

  const handleTouchEnd = useCallback(
    (event: React.TouchEvent<HTMLDivElement>) => {
      if (touchStartX.current === null) return;
      const dx = event.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      if (Math.abs(dx) < 60) return;
      if (dx < 0) goNext();
      else goPrev();
    },
    [goNext, goPrev],
  );

  return createPortal(
    <AnimatePresence>
      {isOpen && currentImage && (
        <motion.div
          ref={containerRef}
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
          className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-background text-foreground outline-none"
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={currentImage.alt}
        >
          {/* 顶栏：序号与操作 */}
          <div className="relative z-30 flex h-16 shrink-0 items-center justify-between bg-black/60 px-5 md:h-20 md:px-8">
            {/* 顶部浏览进度条 */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-white/10"
            >
              <span
                className="block h-full bg-primary transition-[width] duration-300 ease-out"
                style={{
                  width: `${(((index ?? 0) + 1) / Math.max(1, images.length)) * 100}%`,
                }}
              />
            </span>
            <span className="tnum font-mono text-sm tracking-[0.35em] text-foreground/90 md:text-base">
              {String((index ?? 0) + 1).padStart(3, '0')}
              <span className="mx-2 text-foreground/40">/</span>
              {String(images.length).padStart(3, '0')}
            </span>
            <div className="flex items-center gap-2 md:gap-3">
              {[
                {
                  label: isFullscreen ? '退出全屏' : '全屏',
                  icon: isFullscreen ? (
                    <Minimize className="size-4 md:size-[18px]" />
                  ) : (
                    <Maximize className="size-4 md:size-[18px]" />
                  ),
                  onClick: handleFullscreen,
                  active: isFullscreen,
                },
                {
                  label: '分享',
                  icon: <Share2 className="size-4 md:size-[18px]" />,
                  onClick: handleShare,
                },
                {
                  label: downloading ? '下载中' : isVideo ? '下载视频' : '下载原图',
                  icon: <Download className="size-4 md:size-[18px]" />,
                  onClick: handleDownload,
                },
                {
                  label: scale > MIN_SCALE ? '缩小' : '放大',
                  icon:
                    scale > MIN_SCALE ? (
                      <ZoomOut className="size-4 md:size-[18px]" />
                    ) : (
                      <ZoomIn className="size-4 md:size-[18px]" />
                    ),
                  onClick: toggleZoom,
                  hidden: isVideo,
                },
                {
                  label: '关闭',
                  icon: <X className="size-4 md:size-[18px]" />,
                  onClick: onClose,
                },
              ].filter((action) => !action.hidden).map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  disabled={action.label === '下载中'}
                  aria-label={action.label}
                  className={cn(
                    'flex h-9 w-12 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 md:h-10 md:w-14',
                    action.active
                      ? 'border-primary bg-primary/20 text-primary'
                      : 'border-white/20 bg-white/[0.04] text-foreground/85 hover:border-primary hover:bg-primary/10 hover:text-primary',
                  )}
                >
                  {action.icon}
                </button>
              ))}
            </div>
          </div>

          {/* 主图区 */}
          <div className="relative min-h-0 flex-1">
            {!isVideo && (
              <div
                className="pointer-events-none absolute inset-[-6rem] scale-110 bg-cover bg-center opacity-75 blur-[48px] saturate-[0.6] brightness-110"
                style={{ backgroundImage: `url("${currentImage.src}")` }}
                aria-hidden="true"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-black/10" />

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label={isVideo ? '上一个视频' : '上一张'}
                  className="absolute left-3 top-1/2 z-30 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-foreground/85 backdrop-blur-sm transition-colors hover:border-primary hover:text-primary md:left-6 md:size-14"
                >
                  <ChevronLeft className="size-5 md:size-6" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label={isVideo ? '下一个视频' : '下一张'}
                  className="absolute right-3 top-1/2 z-30 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-foreground/85 backdrop-blur-sm transition-colors hover:border-primary hover:text-primary md:right-6 md:size-14"
                >
                  <ChevronRight className="size-5 md:size-6" />
                </button>
              </>
            )}

            <div
              className="relative flex h-full w-full items-center justify-center overflow-hidden px-14 py-4 md:px-24 md:py-6"
              onWheel={handleWheel}
              onMouseMove={handleMouseMove}
              onMouseUp={stopDragging}
              onMouseLeave={stopDragging}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {!loaded && !loadFailed && (
                <div className="absolute inset-0 z-10 flex items-center justify-center">
                  <ShutterSpinner size={40} className="motion-safe:animate-spin text-primary" />
                </div>
              )}
              {loadFailed && (
                <p role="status" className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-sm text-muted-foreground">
                  {isVideo ? '视频无法播放' : '图片无法加载'}
                </p>
              )}
              <div
                className="relative flex h-full w-full items-center justify-center"
                style={{
                  transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
                  transformOrigin: 'center center',
                }}
                onMouseDown={handleMouseDown}
                onClick={handleImageClick}
              >
                {/* 自适应投影：同图虚化副本垫底，亮边出亮投影、暗边出暗投影 */}
                {!isVideo && (
                  <img
                    src={currentImage.src}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 m-auto max-h-full max-w-full scale-[1.06] object-contain opacity-90 blur-xl"
                  />
                )}
                {isVideo ? (
                  <video
                    key={mediaKey}
                    ref={videoRef}
                    src={currentImage.src}
                    aria-label={currentImage.alt}
                    controls
                    autoPlay
                    playsInline
                    className={cn(
                      'h-full w-full object-contain transition-opacity duration-300 motion-reduce:transition-none',
                      loaded ? 'opacity-100' : 'opacity-0',
                    )}
                    onLoadedMetadata={() => setLoaded(true)}
                    onError={() => setLoadFailed(true)}
                  />
                ) : (
                  <motion.img
                    key={mediaKey}
                    src={currentImage.src}
                    alt={currentImage.alt}
                    title=""
                    onLoad={() => setLoaded(true)}
                    onError={() => setLoadFailed(true)}
                    draggable={false}
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.965, y: 10 }}
                    animate={{
                      opacity: loaded ? 1 : 0,
                      scale: 1,
                      y: 0,
                    }}
                    transition={{ duration: reduceMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      'relative max-h-full max-w-full select-none object-contain',
                      scale > MIN_SCALE ? 'cursor-grab' : 'cursor-zoom-in',
                      isDragging && 'cursor-grabbing',
                    )}
                  />
                )}
              </div>
            </div>

            {scale > MIN_SCALE && (
              <span className="tnum pointer-events-none absolute bottom-4 right-5 z-20 text-xs text-foreground/60">
                {Math.round(scale * 100)}%
              </span>
            )}
            {isFullscreen && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-6 pb-6 pt-20 text-center">
                <p className="font-display text-lg tracking-[0.2em] text-foreground md:text-xl">
                  {currentImage.alt}
                </p>
                <p className="tnum mt-2 font-mono text-[11px] tracking-[0.3em] text-foreground/60">
                  {String((index ?? 0) + 1).padStart(3, '0')} /{' '}
                  {String(images.length).padStart(3, '0')}
                </p>
              </div>
            )}
          </div>

          {/* EXIF 行：全屏专注模式隐藏 */}
          {!isFullscreen && (
          <div className="relative z-20 flex h-10 shrink-0 items-center gap-2.5 bg-black/60 px-5 md:h-12 md:px-8">
            {isVideo ? (
              <Film className="size-4 shrink-0 text-primary" strokeWidth={1.5} />
            ) : (
              <Aperture className="size-4 shrink-0 text-primary" strokeWidth={1.5} />
            )}
            <p className="truncate font-mono text-[11px] tracking-[0.14em] text-foreground/75 md:text-xs">
              {isVideo ? currentImage.alt : exifText(currentImage)}
            </p>
          </div>
          )}

          {/* 胶片预览条 + 操作提示：全屏专注模式隐藏 */}
          {!isFullscreen && (
          <>
          <div
            ref={filmstripRef}
            className="relative z-20 flex shrink-0 gap-1 overflow-x-auto bg-black/60 px-4 pb-2 pt-1.5 md:gap-1.5 md:px-4 md:pb-2.5"
          >
            {images.map((image, thumbIndex) => {
              const active = thumbIndex === index;
              const artwork = image.artwork;
              const originalAspect =
                artwork?.width && artwork?.height
                  ? artwork.width / artwork.height
                  : 1.5;
              const aspect = thumbnailAspects[thumbIndex] ?? originalAspect;
              return (
                <motion.button
                  key={`${image.src}-${thumbIndex}`}
                  type="button"
                  data-thumb={thumbIndex}
                  onClick={() => {
                    resetZoom();
                    onIndexChange(thumbIndex);
                  }}
                  aria-label={isVideo ? `播放第 ${thumbIndex + 1} 个视频：${image.alt}` : `查看第 ${thumbIndex + 1} 张：${image.alt}`}
                  aria-current={active}
                  initial={false}
                  animate={{
                    opacity: active ? 1 : 0.45,
                    scale: active ? 1.06 : 1,
                    y: active ? -2 : 0,
                  }}
                  whileHover={{ opacity: 1, y: -3, scale: 1.04 }}
                  whileTap={{ scale: 0.93 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  className={cn('relative h-10 shrink-0 md:h-11', isVideo ? 'w-36' : 'w-auto')}
                  style={isVideo ? undefined : { aspectRatio: aspect }}
                >
                  {isVideo ? (
                    <span className="flex h-full items-center gap-2 rounded-[inherit] bg-muted px-3 text-left text-xs text-foreground">
                      <Film aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{image.alt}</span>
                    </span>
                  ) : (
                    <img
                    src={image.src}
                    alt={image.alt}
                    title=""
                    loading="lazy"
                    onLoad={(event) => {
                      const { naturalWidth, naturalHeight } = event.currentTarget;
                      if (!naturalWidth || !naturalHeight) return;
                      const nextAspect = naturalWidth / naturalHeight;
                      setThumbnailAspects((prev) =>
                        prev[thumbIndex] === nextAspect
                          ? prev
                          : { ...prev, [thumbIndex]: nextAspect },
                      );
                    }}
                    className="h-full w-full rounded-[3px] object-cover"
                    draggable={false}
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="filmstrip-active-frame"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className={cn('pointer-events-none absolute -inset-[3px] border-2 border-primary shadow-[0_0_14px] shadow-primary/35', isVideo ? 'rounded-button' : 'rounded-[5px]')}
                    />
                  )}
                </motion.button>
              );
            })}
          </div>
          <div className="relative z-20 shrink-0 bg-black/60 px-4 py-0.5">
            <p className="text-center font-mono text-[9px] leading-4 tracking-[0.22em] text-foreground/45 md:text-[10px]">
              {isVideo
                ? '← → / 数字切换 · F 全屏 · D 下载 · ESC 关闭'
                : '← → / 滑动切换 · 单击 / 滚轮缩放 · 数字跳图 · F 全屏欣赏 · D 下载 · ESC 关闭'}
            </p>
          </div>
          </>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default ClientImmersiveViewer;
