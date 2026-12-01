'use client';

import { useEffect, useRef, useState } from 'react';

interface TipState {
  text: string;
  x: number;
  y: number;
  placement: 'top' | 'bottom';
  arrowX: number;
}

/**
 * Global zero-clipping luxury tooltip overlay for TYM Screen Studio.
 * Listens via event delegation to any element carrying `data-tip="..."`.
 * - Smooth instant reveal (140ms hover delay or keyboard focus)
 * - Auto-flips top/bottom & clamps horizontally inside viewport edges
 * - Suppresses automatically on touch taps so mobile users never get stuck tooltips
 */
export function StudioTooltipLayer() {
  const [tip, setTip] = useState<TipState | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const isTouchRef = useRef(false);

  useEffect(() => {
    function clearPending() {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }

    function hide() {
      clearPending();
      activeElRef.current = null;
      setTip(null);
    }

    function showFor(el: HTMLElement) {
      const text = el.getAttribute('data-tip')?.trim();
      if (!text) return;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const vw = window.innerWidth;
      const estimatedWidth = Math.min(272, Math.max(150, text.length * 6.4 + 28));
      const placement: 'top' | 'bottom' = rect.top < 88 ? 'bottom' : 'top';
      const centerX = rect.left + rect.width / 2;
      const clampedX = Math.max(
        estimatedWidth / 2 + 12,
        Math.min(vw - estimatedWidth / 2 - 12, centerX)
      );
      const arrowOffset = Math.max(
        -estimatedWidth / 2 + 16,
        Math.min(estimatedWidth / 2 - 16, centerX - clampedX)
      );

      setTip({
        text,
        x: clampedX,
        y: placement === 'top' ? rect.top - 10 : rect.bottom + 10,
        placement,
        arrowX: arrowOffset,
      });
    }

    function handlePointerDown(e: PointerEvent) {
      isTouchRef.current = e.pointerType === 'touch';
      hide();
    }

    function handlePointerMove(e: PointerEvent) {
      if (e.pointerType === 'mouse') {
        isTouchRef.current = false;
      }
    }

    function handleMouseOver(e: MouseEvent) {
      if (isTouchRef.current) return;
      const target = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (!target) return;
      if (activeElRef.current === target) return;

      clearPending();
      activeElRef.current = target;
      timerRef.current = window.setTimeout(() => {
        if (activeElRef.current === target && document.contains(target)) {
          showFor(target);
        }
      }, 140);
    }

    function handleMouseOut(e: MouseEvent) {
      if (!activeElRef.current) return;
      const related = e.relatedTarget as HTMLElement | null;
      if (related && activeElRef.current.contains(related)) return;
      const nextTarget = related?.closest?.('[data-tip]') as HTMLElement | null;
      if (nextTarget === activeElRef.current) return;
      hide();
    }

    function handleFocusIn(e: FocusEvent) {
      if (isTouchRef.current) return;
      const target = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (!target) return;
      clearPending();
      activeElRef.current = target;
      showFor(target);
    }

    function handleFocusOut() {
      hide();
    }

    document.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseover', handleMouseOver, { passive: true });
    document.addEventListener('mouseout', handleMouseOut, { passive: true });
    document.addEventListener('focusin', handleFocusIn, { passive: true });
    document.addEventListener('focusout', handleFocusOut, { passive: true });
    window.addEventListener('scroll', hide, { passive: true, capture: true });
    window.addEventListener('resize', hide, { passive: true });

    return () => {
      clearPending();
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, []);

  if (!tip) return null;

  return (
    <div
      role="tooltip"
      style={{
        left: `${tip.x}px`,
        top: `${tip.y}px`,
        transform:
          tip.placement === 'top'
            ? 'translate(-50%, -100%)'
            : 'translate(-50%, 0%)',
      }}
      className="tym-tooltip-bubble pointer-events-none fixed z-[90] max-w-[272px] rounded-xl border border-[#D4A853]/50 bg-[#141923]/96 px-3 py-2 text-center text-[11px] font-medium leading-snug text-zinc-100 shadow-[0_14px_34px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <span>{tip.text}</span>
      <span
        aria-hidden="true"
        style={{
          left: `calc(50% + ${tip.arrowX}px)`,
          transform: 'translateX(-50%) rotate(45deg)',
        }}
        className={`tym-tooltip-arrow absolute h-2 w-2 border-[#D4A853]/50 bg-[#141923] ${
          tip.placement === 'top'
            ? '-bottom-1 border-b border-r'
            : '-top-1 border-l border-t'
        }`}
      />
    </div>
  );
}
