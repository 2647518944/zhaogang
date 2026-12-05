import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { Camera, Film, ImageIcon, X } from 'lucide-react';
import * as Tabs from '@radix-ui/react-tabs';
import { useQuery } from '@tanstack/react-query';
import ClientImmersiveViewer from '@client/src/components/ClientImmersiveViewer';
import ClientJustifiedGrid from '@client/src/components/ClientJustifiedGrid';
import ClientVideoGrid from '@client/src/components/ClientVideoGrid';
import type { LightboxImage } from '@client/src/components/ImageLightbox';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import { getArtworks } from '@client/src/api/portfolio';
import { publicAsset } from '@client/src/lib/public-asset';

interface ClientGalleryOverlayProps {
  open: boolean;
  onClose: () => void;
}

const GALLERY_TABS = [
  { value: 'image', label: '图片作品', icon: ImageIcon },
  { value: 'video', label: '视频作品', icon: Film },
] as const;

type GalleryMediaType = (typeof GALLERY_TABS)[number]['value'];

/** 与首页一致的示例影像：没有已发布作品时用于演示浏览体验。 */
const PREVIEW_ITEMS: LightboxImage[] = [
  {
    src: publicAsset('/images/hero-cinematic.svg'),
    alt: '山雾晨曦',
    caption: '示例影像 · 上传作品后自动替换',
  },
  {
    src: publicAsset('/images/hero-noir.svg'),
    alt: '静默山脊',
    caption: '示例影像 · 上传作品后自动替换',
  },
  {
    src: publicAsset('/images/artist-default.svg'),
    alt: '光影肖像',
    caption: '示例影像 · 上传作品后自动替换',
  },
];

const ClientGalleryOverlay: React.FC<ClientGalleryOverlayProps> = ({
  open,
  onClose,
}) => {
  const [mediaType, setMediaType] = useState<GalleryMediaType>('image');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const selectedButton = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['artworks', 'client-gallery', mediaType],
    queryFn: () => getArtworks({ limit: 60, mediaType }),
    enabled: open,
    staleTime: 30 * 1000,
  });

  const isPreview = mediaType === 'image' && data?.items.length === 0;
  const works = useMemo<LightboxImage[]>(() => {
    if (isPreview) return PREVIEW_ITEMS;
    return (data?.items ?? []).map((artwork) => ({
      src: artwork.imageUrl,
      alt: artwork.title,
      caption: artwork.description,
      artwork,
    }));
  }, [data, isPreview]);
  const isViewing = lightboxIndex !== null && Boolean(works[lightboxIndex]);

  const closeViewer = useCallback(() => setLightboxIndex(null), []);
  const selectWork = (index: number) => {
    selectedButton.current = document.activeElement as HTMLElement | null;
    setLightboxIndex(index);
  };

  useEffect(() => {
    if (isViewing) return;
    selectedButton.current?.focus({ preventScroll: true });
    selectedButton.current = null;
  }, [isViewing]);

  const switchGallery = (value: string) => {
    if (value !== 'image' && value !== 'video') return;
    closeViewer();
    setMediaType(value);
    if (galleryRef.current) galleryRef.current.scrollTop = 0;
  };

  useEffect(() => {
    if (open) setLightboxIndex(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || isViewing) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, isViewing]);

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            ref={galleryRef}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
            className="fixed inset-0 z-[90] overflow-y-auto bg-background text-foreground"
            role="dialog"
            aria-modal="true"
            aria-label="客户作品欣赏"
          >
            <Tabs.Root
              value={mediaType}
              onValueChange={switchGallery}
              activationMode="manual"
              inert={isViewing}
            >
              <div className="sticky top-0 z-20 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
                <div className="mx-auto grid max-w-[110rem] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 md:grid-cols-[1fr_auto_1fr] md:px-10">
                  <h2 className="flex items-center gap-3 font-display text-xl font-medium">
                    <span className="flex size-9 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary" aria-hidden="true">
                      <Camera className="size-4" strokeWidth={1.5} />
                    </span>
                    作品精选
                  </h2>
                  <Tabs.List aria-label="作品类型" className="order-last col-span-2 grid w-full grid-cols-2 gap-2 md:order-none md:col-span-1 md:w-auto">
                    {GALLERY_TABS.map(({ value, label, icon: Icon }) => (
                      <Tabs.Trigger
                        key={value}
                        value={value}
                        className="flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-sm border border-border px-4 text-sm text-muted-foreground hover:border-primary/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary data-[state=active]:border-primary/55 data-[state=active]:bg-primary/10 data-[state=active]:text-primary motion-safe:transition! motion-safe:duration-300! motion-safe:hover:-translate-y-px motion-reduce:transition-none! motion-reduce:duration-0!"
                      >
                        <Icon className="size-4" strokeWidth={1.5} aria-hidden="true" />
                        {label}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex size-11 items-center justify-center justify-self-end rounded-md border border-border text-foreground/80 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none! motion-reduce:duration-0!"
                    aria-label="关闭作品欣赏"
                  >
                    <X className="size-5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              {GALLERY_TABS.map(({ value }) => (
                <Tabs.Content key={value} value={value} className="mx-auto max-w-[110rem] px-4 py-5 md:px-8 md:py-7">
                  {value === mediaType && (
                    <motion.div
                      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
                    >
                      {isLoading ? (
                        <div role="status" aria-label="正在加载作品" className="flex min-h-[45vh] items-center justify-center">
                          <ShutterSpinner size={40} className="motion-safe:animate-spin text-primary" />
                        </div>
                      ) : isError && !data ? (
                        <div role="status" className="grid min-h-[45vh] content-center justify-items-center gap-4 text-sm text-muted-foreground">
                          <p>作品加载失败</p>
                          <button type="button" className="rounded-sm border border-border px-4 py-2 text-foreground hover:border-primary" onClick={() => void refetch()}>
                            重新加载
                          </button>
                        </div>
                      ) : value === 'video' ? (
                        works.length > 0 ? (
                          <ClientVideoGrid videos={works} onSelect={selectWork} />
                        ) : (
                          <p className="grid min-h-[45vh] place-items-center text-sm text-muted-foreground">暂无视频作品</p>
                        )
                      ) : (
                        <>
                          {isPreview && (
                            <p className="mb-4 px-1 text-xs text-muted-foreground">示例影像 · 上传作品后自动替换</p>
                          )}
                          <ClientJustifiedGrid images={works} onSelect={selectWork} />
                        </>
                      )}
                    </motion.div>
                  )}
                </Tabs.Content>
              ))}
            </Tabs.Root>

            <ClientImmersiveViewer
              key={mediaType}
              images={works}
              index={isViewing ? lightboxIndex : null}
              onClose={closeViewer}
              onIndexChange={setLightboxIndex}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
};

export default ClientGalleryOverlay;
