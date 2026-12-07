import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** Left advances, right goes back. Leave page scrolling and native video controls to the browser. */
export function useMediaSwipe(onStep?: (step: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const didSwipe = useRef(false);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      start.current = null;
      didSwipe.current = false;
      if (!onStep || !event.isPrimary || event.pointerType !== 'touch') return;
      const target = event.target;
      if (target instanceof HTMLVideoElement && target.controls &&
          (document.fullscreenElement || event.clientY >= target.getBoundingClientRect().bottom - 56)) return;
      start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    },
    onPointerCancel() {
      start.current = null;
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const origin = start.current;
      start.current = null;
      if (!onStep || !origin || event.pointerId !== origin.id) return;
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
      didSwipe.current = true;
      onStep(dx < 0 ? 1 : -1);
    },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (didSwipe.current && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}
