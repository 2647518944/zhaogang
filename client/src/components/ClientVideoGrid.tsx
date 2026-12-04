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
      className="group overflow-hidden rounded-sm border border-border bg-card text-left hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:transition! motion-safe:duration-300! motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none! motion-reduce:duration-0!"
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
        {duration && (
          <span className="tnum absolute bottom-2 right-2 rounded-sm bg-background/80 px-2 py-1 text-xs text-foreground">
            {duration}
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
      </span>
      <span className="block truncate px-4 py-3 text-sm text-foreground" title={video.alt}>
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
