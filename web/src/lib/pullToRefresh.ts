/**
 * Pull to refresh: at the top of a screen, pulling down past a threshold reloads what the
 * screen shows (its active queries). Touch only; the mouse and the keyboard never trigger it.
 */
import { useEffect, useRef, useState } from 'react';

/** Distance (px) the indicator must travel to trigger a refresh. */
export const PULL_THRESHOLD = 64;
const PULL_MAX = 96;
/** The spinner stays at least this long, so a fast refresh is still visible. */
const MIN_SPIN = 500;

/** Finger movement → indicator travel: follows at half speed, then caps. */
export function pullDistance(dy: number): number {
  return dy <= 0 ? 0 : Math.min(PULL_MAX, dy * 0.5);
}

export type PullState = { pull: number; refreshing: boolean };

/**
 * `el` is the scrolling area. Pass it through a callback ref (useState setter): it appears after
 * the splash screen and is recreated on each navigation, and the listeners must follow it.
 */
export function usePullToRefresh(el: HTMLElement | null, onRefresh: () => Promise<unknown>): PullState {
  const [state, setState] = useState<PullState>({ pull: 0, refreshing: false });
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    if (!el) return;
    let startY: number | null = null;
    let pull = 0;
    let busy = false;

    const onStart = (e: TouchEvent) => {
      startY = !busy && el.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
      pull = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (startY == null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || el.scrollTop > 0) {
        // Scrolling up, or the screen moved: a normal scroll, not a pull.
        if (pull) setState({ pull: 0, refreshing: false });
        startY = dy <= 0 ? startY : null;
        pull = 0;
        return;
      }
      e.preventDefault(); // no native bounce/reload while we pull
      pull = pullDistance(dy);
      setState({ pull, refreshing: false });
    };
    const onEnd = async () => {
      if (startY == null) return;
      startY = null;
      if (pull < PULL_THRESHOLD) {
        if (pull) setState({ pull: 0, refreshing: false });
        pull = 0;
        return;
      }
      pull = 0;
      busy = true;
      setState({ pull: PULL_THRESHOLD, refreshing: true });
      const started = Date.now();
      await refresh.current().catch(() => {});
      await new Promise((r) => setTimeout(r, Math.max(0, MIN_SPIN - (Date.now() - started))));
      busy = false;
      setState({ pull: 0, refreshing: false });
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [el]);

  return state;
}
