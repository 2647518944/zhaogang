import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { Play } from 'lucide-react';
import type { LightboxImage } from '@client/src/components/ImageLightbox';
import { formatDuration } from '@client/src/utils/media-metadata';

interface ClientVideoGridProps {
  videos: LightboxImage[];
  onSelect: (index: number) => void;
}

function VideoCard({
  video,
  onSelect,
}: {
  video: LightboxImage;
  onSelect: () => void;
}) {
  const previewRef = useRef<HTMLSpanElement>(null);
  const loadPreview = useInView(previewRef, { once: true, margin: '150px' });
  const duration = formatDuration(video.artwork?.durationSeconds);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`播放视频：${video.alt}`}
      className="hover-frame-off group overflow-hidden rounded-sm border border-border bg-card text-left motion-safe:transition! motion-safe:duration-300! motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none! motion-reduce:duration-0!"
    >
      <span ref={previewRef} className="relative block aspect-video overflow-hidden bg-muted">
        {loadPreview && (
          <video
            src={video.src}
            preload="metadata"
            muted
            playsInline
            aria-hidden="true"
            className="pointer-events-none h-full w-full object-cover opacity-90 transition-[opacity,transform] duration-500 group-hover:opacity-100 motion-safe:group-hover:scale-[1.02] motion-reduce:transition-none"
          />
        )}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="flex size-11 items-center justify-center rounded-md border border-foreground/30 bg-background/70 text-foreground transition-colors group-hover:border-primary group-hover:text-primary motion-reduce:transition-none">
            <Play className="size-5" strokeWidth={1.5} />
          </span>
        </span>

        {/* 对角金色 UI 线条：与图片作品一致，鼠标悬浮与键盘聚焦时的唯一提示边框 */}
        <span className="pointer-events-none absolute left-3 top-3 size-7 border-l-2 border-t-2 border-primary opacity-0 transition-all duration-300 group-hover:left-2 group-hover:top-2 group-hover:opacity-100 group-focus-visible:opacity-100" />
        <span className="pointer-events-none absolute bottom-3 right-3 size-7 border-b-2 border-r-2 border-primary opacity-0 transition-all duration-300 group-hover:bottom-2 group-hover:right-2 group-hover:opacity-100 group-focus-visible:opacity-100" />

        {duration && (
          <span className="tnum absolute bottom-2 right-2 rounded-sm bg-background/80 px-2 py-1 text-xs text-foreground transition-all duration-300 group-hover:bottom-10 group-hover:right-10 group-focus-visible:bottom-10 group-focus-visible:right-10 motion-reduce:transition-none motion-reduce:duration-0!">
            {duration}
          </span>
        )}
      </span>
      <span className="block truncate px-4 py-3 text-sm text-foreground">
        {video.alt}
      </span>
    </button>
  );
}

export default function ClientVideoGrid({
  videos,
  onSelect,
}: ClientVideoGridProps) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {videos.map((video, index) => (
        <VideoCard
          key={video.artwork?.id ?? video.src}
          video={video}
          onSelect={() => onSelect(index)}
        />
      ))}
    </div>
  );
}
