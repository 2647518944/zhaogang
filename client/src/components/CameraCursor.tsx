import { useEffect, useRef } from 'react';

const CLICKABLE_SELECTOR = 'a, button, [role="button"], [role="menuitem"], input, textarea, select, .cursor-pointer, img';
const INPUT_SELECTOR = 'input, textarea, select';

const CURSOR_SIZE = 40;
const DOT_SIZE = 6;
const CORNER_LENGTH = 10;
const CORNER_STROKE = 1.5;
const FOLLOW_LERP = 0.25;
const GHOST_COUNT = 3;
const GHOST_FADE_START = 0.2;

const CameraCursor = () => {
  const iconRef = useRef<HTMLDivElement | null>(null);
  const ghostsRef = useRef<(HTMLDivElement | null)[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const iconEl = iconRef.current;
    if (!iconEl) return;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let hovering = false;
    let pressed = false;
    let isInput = false;
    let supported = true;

    const ghostPositions: { x: number; y: number }[] = [];
    for (let i = 0; i < GHOST_COUNT; i += 1) {
      ghostPositions.push({ x: -100, y: -100 });
    }

    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const checkSupport = () => {
      supported = finePointer.matches && !reducedMotion.matches;
      document.body.style.cursor = supported ? 'none' : '';
      if (iconEl) {
        iconEl.style.opacity = supported && visible ? '1' : '0';
      }
      ghostsRef.current.forEach((el) => {
        if (el) el.style.opacity = '0';
      });
    };

    checkSupport();
    finePointer.addEventListener('change', checkSupport);
    reducedMotion.addEventListener('change', checkSupport);

    const handleMouseMove = (e: MouseEvent) => {
      if (!supported) return;
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;
    };

    const handleMouseEnter = () => {
      visible = true;
    };

    const handleMouseLeave = () => {
      visible = false;
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(INPUT_SELECTOR)) {
        isInput = true;
        hovering = false;
        if (iconEl) {
          iconEl.classList.remove('focus-cursor--hover');
          iconEl.classList.add('focus-cursor--input');
        }
        document.body.style.cursor = 'text';
      } else if (target.closest(CLICKABLE_SELECTOR)) {
        isInput = false;
        hovering = true;
        if (iconEl) {
          iconEl.classList.add('focus-cursor--hover');
          iconEl.classList.remove('focus-cursor--input');
        }
        document.body.style.cursor = 'none';
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(INPUT_SELECTOR)) {
        isInput = false;
        if (iconEl) iconEl.classList.remove('focus-cursor--input');
        document.body.style.cursor = 'none';
      } else if (target.closest(CLICKABLE_SELECTOR)) {
        hovering = false;
        if (iconEl) iconEl.classList.remove('focus-cursor--hover');
      }
    };

    const handleMouseDown = () => {
      pressed = true;
      if (iconEl) iconEl.classList.add('focus-cursor--pressed');
    };

    const handleMouseUp = () => {
      pressed = false;
      if (iconEl) iconEl.classList.remove('focus-cursor--pressed');
    };

    const render = () => {
      rafRef.current = requestAnimationFrame(render);

      if (!supported || !visible) return;

      currentX += (targetX - currentX) * FOLLOW_LERP;
      currentY += (targetY - currentY) * FOLLOW_LERP;

      for (let i = GHOST_COUNT - 1; i > 0; i -= 1) {
        ghostPositions[i].x = ghostPositions[i - 1].x;
        ghostPositions[i].y = ghostPositions[i - 1].y;
      }
      ghostPositions[0].x = currentX;
      ghostPositions[0].y = currentY;

      if (iconEl) {
        iconEl.style.transform = `translate(${currentX - CURSOR_SIZE / 2}px, ${currentY - CURSOR_SIZE / 2}px)`;
        iconEl.style.opacity = '1';
      }

      for (let i = 0; i < GHOST_COUNT; i += 1) {
        const el = ghostsRef.current[i];
        if (!el) continue;
        const t = (i + 1) / GHOST_COUNT;
        const alpha = Math.max(0, GHOST_FADE_START - t * GHOST_FADE_START);
        el.style.transform = `translate(${ghostPositions[i].x - CURSOR_SIZE / 2}px, ${ghostPositions[i].y - CURSOR_SIZE / 2}px)`;
        el.style.opacity = alpha.toString();
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseenter', handleMouseEnter);
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

    rafRef.current = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseenter', handleMouseEnter);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      finePointer.removeEventListener('change', checkSupport);
      reducedMotion.removeEventListener('change', checkSupport);
      document.body.style.cursor = '';
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const c = (CURSOR_SIZE / 2 - CORNER_LENGTH) / 2;

  const CornerSvg = ({ ghost = false }: { ghost?: boolean }) => (
    <svg width={CURSOR_SIZE} height={CURSOR_SIZE} viewBox={`0 0 ${CURSOR_SIZE} ${CURSOR_SIZE}`}>
      <path
        className={`focus-cursor__corner focus-cursor__corner--tl`}
        d={`M ${c + CORNER_LENGTH} ${c} L ${c} ${c} L ${c} ${c + CORNER_LENGTH}`}
      />
      <path
        className={`focus-cursor__corner focus-cursor__corner--tr`}
        d={`M ${CURSOR_SIZE - c - CORNER_LENGTH} ${c} L ${CURSOR_SIZE - c} ${c} L ${CURSOR_SIZE - c} ${c + CORNER_LENGTH}`}
      />
      <path
        className={`focus-cursor__corner focus-cursor__corner--bl`}
        d={`M ${c} ${CURSOR_SIZE - c - CORNER_LENGTH} L ${c} ${CURSOR_SIZE - c} L ${c + CORNER_LENGTH} ${CURSOR_SIZE - c}`}
      />
      <path
        className={`focus-cursor__corner focus-cursor__corner--br`}
        d={`M ${CURSOR_SIZE - c - CORNER_LENGTH} ${CURSOR_SIZE - c} L ${CURSOR_SIZE - c} ${CURSOR_SIZE - c} L ${CURSOR_SIZE - c} ${CURSOR_SIZE - c - CORNER_LENGTH}`}
      />
      <circle
        className="focus-cursor__dot"
        cx={CURSOR_SIZE / 2}
        cy={CURSOR_SIZE / 2}
        r={DOT_SIZE / 2}
      />
    </svg>
  );

  return (
    <>
      <style>{`
        .focus-cursor-icon {
          position: fixed;
          top: 0;
          left: 0;
          pointer-events: none;
          z-index: 9999;
          opacity: 0;
          transition: transform 0.08s ease-out, opacity 0.25s ease-out, filter 0.3s ease-out;
          will-change: transform, opacity;
        }
        .focus-cursor-icon svg {
          display: block;
        }
        .focus-cursor-icon .focus-cursor__corner {
          stroke: hsl(42, 75%, 58%);
          stroke-width: ${CORNER_STROKE};
          stroke-linejoin: miter;
          stroke-linecap: butt;
          fill: none;
          transition: transform 0.35s cubic-bezier(.34,1.56,.64,1);
          transform-box: fill-box;
        }
        .focus-cursor-icon .focus-cursor__dot {
          fill: hsl(42, 75%, 58%);
          transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), opacity 0.25s ease-out, fill 0.3s ease-out, filter 0.3s ease-out;
          transform-origin: center;
        }
        .focus-cursor-icon.focus-cursor--hover {
          filter: drop-shadow(0 0 8px hsla(42, 75%, 58%, 0.35));
        }
        .focus-cursor-icon.focus-cursor--hover .focus-cursor__corner--tl {
          transform: translate(3px, 3px);
          transform-origin: top left;
        }
        .focus-cursor-icon.focus-cursor--hover .focus-cursor__corner--tr {
          transform: translate(-3px, 3px);
          transform-origin: top right;
        }
        .focus-cursor-icon.focus-cursor--hover .focus-cursor__corner--bl {
          transform: translate(3px, -3px);
          transform-origin: bottom left;
        }
        .focus-cursor-icon.focus-cursor--hover .focus-cursor__corner--br {
          transform: translate(-3px, -3px);
          transform-origin: bottom right;
        }
        .focus-cursor-icon.focus-cursor--hover .focus-cursor__dot {
          transform: scale(0.75);
          opacity: 1;
          fill: hsl(152, 45%, 55%);
          filter: drop-shadow(0 0 6px hsla(152, 55%, 60%, 0.65));
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__corner {
          transition: transform 0.12s cubic-bezier(.2,.7,.2,1);
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__corner--tl {
          transform: translate(5px, 5px);
          transform-origin: top left;
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__corner--tr {
          transform: translate(-5px, 5px);
          transform-origin: top right;
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__corner--bl {
          transform: translate(5px, -5px);
          transform-origin: bottom left;
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__corner--br {
          transform: translate(-5px, -5px);
          transform-origin: bottom right;
        }
        .focus-cursor-icon.focus-cursor--pressed .focus-cursor__dot {
          transform: scale(0.6);
          opacity: 0.95;
          fill: hsl(152, 50%, 58%);
          filter: drop-shadow(0 0 8px hsla(152, 60%, 65%, 0.75));
          transition: transform 0.12s cubic-bezier(.2,.7,.2,1), fill 0.12s ease-out, filter 0.12s ease-out;
        }
        .focus-cursor-icon.focus-cursor--input {
          opacity: 0.3;
        }
        .focus-cursor-ghost {
          position: fixed;
          top: 0;
          left: 0;
          pointer-events: none;
          z-index: 9998;
          opacity: 0;
          filter: blur(0.5px);
          will-change: transform, opacity;
        }
        .focus-cursor-ghost svg {
          display: block;
          opacity: 0.5;
        }
        .focus-cursor-ghost .focus-cursor__corner {
          stroke: hsl(42, 75%, 58%);
          stroke-width: ${CORNER_STROKE};
          stroke-linejoin: miter;
          stroke-linecap: butt;
          fill: none;
        }
        .focus-cursor-ghost .focus-cursor__dot {
          fill: hsl(42, 75%, 58%);
          opacity: 0.7;
        }
        @media (hover: none) and (pointer: coarse) {
          .focus-cursor-icon,
          .focus-cursor-ghost {
            display: none !important;
          }
        }
      `}</style>
      {Array.from({ length: GHOST_COUNT }, (_, i) => (
        <div
          key={`ghost-${i}`}
          ref={(el) => {
            ghostsRef.current[i] = el;
          }}
          className="focus-cursor-ghost"
          aria-hidden="true"
        >
          <CornerSvg ghost />
        </div>
      ))}
      <div
        ref={iconRef}
        className="focus-cursor-icon"
        aria-hidden="true"
      >
        <CornerSvg />
      </div>
    </>
  );
};

export default CameraCursor;
