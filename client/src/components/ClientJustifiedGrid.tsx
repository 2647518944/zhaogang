import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { LightboxImage } from '@client/src/components/ImageLightbox';

interface ClientJustifiedGridProps {
  images: LightboxImage[];
  onSelect: (index: number) => void;
}

interface GridItem {
  index: number;
  aspect: number;
}

interface GridRow {
  items: GridItem[];
  height: number;
}

/**
 * 参考截图的拼接式作品墙：每一行高度一致，宽度按作品原始比例分配，
 * 图片尺寸未知时在加载后自动补算并重排。
 */
const ClientJustifiedGrid: React.FC<ClientJustifiedGridProps> = ({
  images,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loadedAspects, setLoadedAspects] = useState<Record<number, number>>(
    {},
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      setContainerWidth(entries[0].contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const aspectOf = (image: LightboxImage, index: number): number => {
    if (loadedAspects[index]) return loadedAspects[index];
    const { artwork } = image;
    if (artwork?.width && artwork?.height) {
      return artwork.width / artwork.height;
    }
    return 1.5;
  };

  const targetHeight =
    containerWidth >= 1280
      ? 240
      : containerWidth >= 900
        ? 210
        : containerWidth >= 640
          ? 180
          : 140;
  const gap = containerWidth >= 640 ? 10 : 8;

  const rows = useMemo<GridRow[]>(() => {
    if (containerWidth <= 0) return [];
    const result: GridRow[] = [];
    let items: GridItem[] = [];
    let aspectSum = 0;

    const flush = (isLast: boolean) => {
      if (items.length === 0) return;
      const available = containerWidth - gap * (items.length - 1);
      const height = available / aspectSum;
      result.push({
        items,
        height: isLast ? Math.min(height, targetHeight) : height,
      });
      items = [];
      aspectSum = 0;
    };

    images.forEach((image, index) => {
      const aspect = aspectOf(image, index);
      items.push({ index, aspect });
      aspectSum += aspect;
      const available = containerWidth - gap * (items.length - 1);
      const heightWith = available / aspectSum;

      if (heightWith <= targetHeight && items.length > 1) {
        const previousAvailable = containerWidth - gap * (items.length - 2);
        const heightWithout = previousAvailable / (aspectSum - aspect);
        if (
          Math.abs(heightWithout - targetHeight) <
          Math.abs(heightWith - targetHeight)
        ) {
          items.pop();
          aspectSum -= aspect;
          flush(false);
          items.push({ index, aspect });
          aspectSum = aspect;
          return;
        }
      }
      if (heightWith <= targetHeight) flush(false);
    });
    flush(true);
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, loadedAspects, containerWidth, targetHeight, gap]);

  return (
    <div ref={containerRef} className="group/grid w-full">
      <div className="flex flex-col" style={{ gap }}>
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="flex" style={{ gap }}>
            {row.items.map((item) => {
              const image = images[item.index];
              const artwork = image.artwork;
              const exif = [
                artwork?.focalLength,
                artwork?.aperture,
                artwork?.cameraModel,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <motion.button
                  key={`${image.src}-${item.index}`}
                  type="button"
                  layout
                  onClick={() => onSelect(item.index)}
                  aria-label={`沉浸式观看：${image.alt}`}
                  className="group relative shrink-0 overflow-hidden rounded-sm border border-border bg-card hover:z-20 hover:border-primary group-hover/grid:opacity-45 hover:!opacity-100 focus-visible:z-20 focus-visible:!opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:transition! motion-safe:duration-300! motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none! motion-reduce:duration-0!"
                  style={{
                    width: row.height * item.aspect,
                    height: row.height,
                  }}
                >
                  <img
                    src={image.src}
                    alt={image.alt}
                    loading="lazy"
                    draggable={false}
                    onLoad={(event) => {
                      const { naturalWidth, naturalHeight } = event.currentTarget;
                      if (!naturalWidth || !naturalHeight) return;
                      const aspect = naturalWidth / naturalHeight;
                      setLoadedAspects((prev) =>
                        prev[item.index] ? prev : { ...prev, [item.index]: aspect },
                      );
                    }}
                    className="h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:opacity-95 motion-safe:group-hover:scale-[1.02] motion-reduce:transition-none"
                  />
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100" />

                  {/* 参考图的对角金色 UI 线条 */}
                  <span className="pointer-events-none absolute left-3 top-3 size-7 border-l-2 border-t-2 border-primary opacity-0 transition-all duration-300 group-hover:left-2 group-hover:top-2 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <span className="pointer-events-none absolute bottom-3 right-3 size-7 border-b-2 border-r-2 border-primary opacity-0 transition-all duration-300 group-hover:bottom-2 group-hover:right-2 group-hover:opacity-100 group-focus-visible:opacity-100" />

                  <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 px-4 pb-3 text-left opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 md:px-5 md:pb-4">
                    <span className="tnum block text-sm font-light tracking-[0.12em] text-foreground md:text-base">
                      {String(item.index + 1).padStart(3, '0')}
                    </span>
                    <span className="mt-1 block truncate font-mono text-[9px] tracking-[0.04em] text-white/85 md:text-[11px]">
                      {exif || image.caption || image.alt}
                    </span>
                  </span>
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ClientJustifiedGrid;
