import { useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@client/src/components/ui/dialog';

interface VideoPreviewModalProps {
  video: {
    id: string;
    src: string;
    poster?: string;
    title: string;
    subtitle?: string;
  } | null;
  onClose: () => void;
}

export default function VideoPreviewModal({ video, onClose }: VideoPreviewModalProps) {
  const trigger = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={video !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="video-preview-dialog max-w-[92rem] gap-3 bg-background p-4 pt-14 sm:p-6 sm:pt-14"
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          trigger.current = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        {video && (
          <>
            <video
              key={video.id}
              src={video.src}
              poster={video.poster}
              autoPlay
              controls
              playsInline
              className="max-h-[65dvh] w-full bg-background object-contain sm:max-h-[72dvh]"
            />
            <DialogTitle className="break-words font-display text-xl leading-snug md:text-2xl">
              {video.title}
            </DialogTitle>
            {video.subtitle && (
              <p className="break-words text-sm text-muted-foreground">{video.subtitle}</p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
