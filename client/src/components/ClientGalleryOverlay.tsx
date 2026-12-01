import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import ClientImmersiveViewer from '@client/src/components/ClientImmersiveViewer';
import ClientJustifiedGrid from '@client/src/components/ClientJustifiedGrid';
import type { LightboxImage } from '@client/src/components/ImageLightbox';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import { getArtworks } from '@client/src/api/portfolio';
import { publicAsset } from '@client/src/lib/public-asset';

interface ClientGalleryOverlayProps {
  open: boolean;
  onClose: () => void;
}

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
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['client-gallery', 'artworks'],
    queryFn: () => getArtworks({ limit: 60 }),
    enabled: open,
    staleTime: 30 * 1000,
  });

  const images = useMemo<LightboxImage[]>(() => {
    const items = data?.items ?? [];
    if (items.length === 0) return PREVIEW_ITEMS;
    return items.map((artwork) => ({
      src: artwork.imageUrl,
      alt: artwork.title,
      caption: artwork.description,
      artwork,
    }));
  }, [data]);

  const isPreview = (data?.items.length ?? 0) === 0;

  useEffect(() => {
    if (open) setLightboxIndex(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      // 沉浸查看器打开时，ESC 只退出查看器，不关闭整个作品页。
      if (event.key === 'Escape' && lightboxIndex === null) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, lightboxIndex]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="fixed inset-0 z-[90] overflow-y-auto bg-[#0c0d10] text-foreground"
          role="dialog"
          aria-modal="true"
          aria-label="客户作品欣赏"
        >
          {/* 顶栏 */}
          <div className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/5 bg-[#0c0d10]/95 px-5 backdrop-blur-md md:px-10">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                <Camera className="size-4" />
              </span>
              <div>
                <p className="font-display text-base tracking-[0.12em]">
                  作品精选
                </p>
                <p className="font-mono text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
                  Client Gallery
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex size-10 items-center justify-center rounded-full border border-white/15 text-foreground/80 transition-colors hover:border-primary hover:text-primary"
              aria-label="关闭作品欣赏"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* 作品墙：每行等高、按作品比例拼接 */}
          <div className="px-3 py-4 md:px-5 md:py-6">
            {isLoading ? (
              <div className="flex min-h-[50vh] items-center justify-center">
                <ShutterSpinner
                  size={40}
                  className="animate-spin text-primary"
                />
              </div>
            ) : (
              <>
                {isPreview && (
                  <p className="mb-4 px-1 text-xs tracking-[0.12em] text-muted-foreground">
                    示例影像 · 上传作品后自动替换
                  </p>
                )}
                <ClientJustifiedGrid
                  images={images}
                  onSelect={setLightboxIndex}
                />
                <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground/60">
                  点击作品进入沉浸式观看 · ESC 返回
                </p>
              </>
            )}
          </div>

          <ClientImmersiveViewer
            images={images}
            index={lightboxIndex}
            onClose={() => setLightboxIndex(null)}
            onIndexChange={setLightboxIndex}
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default ClientGalleryOverlay;
