import { useRef } from 'react';
import { useMediaSwipe } from '@client/src/hooks/useMediaSwipe';
import { cn } from '@client/src/lib/utils';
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
  onStep?: (step: -1 | 1) => void;
}

export default function VideoPreviewModal({ video, onClose, onStep }: VideoPreviewModalProps) {
  const trigger = useRef<HTMLElement | null>(null);
  const swipe = useMediaSwipe(onStep);

  return (
    <Dialog open={video !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn('video-preview-dialog max-w-[92rem] gap-3 p-4 pt-14 sm:p-6 sm:pt-14', onStep && 'media-swipe')}
        {...swipe}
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
              key={video.src}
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
