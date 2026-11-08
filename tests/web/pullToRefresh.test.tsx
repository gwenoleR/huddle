// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PULL_THRESHOLD, pullDistance, usePullToRefresh, type PullState } from '../../web/src/lib/pullToRefresh';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLDivElement;
let root: Root;
let state: PullState;
let onRefresh: ReturnType<typeof vi.fn>;

/** Like App: the scrolling area is recreated (new key) on each navigation. */
function Screen({ page = 'a' }: { page?: string }) {
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  state = usePullToRefresh(screen, onRefresh);
  return <div key={page} ref={setScreen} data-testid="screen" />;
}

const screen = () => el.querySelector('[data-testid="screen"]') as HTMLDivElement;
/** jsdom has no Touch constructor: a plain event carrying the touches is enough. */
function touch(type: string, y?: number) {
  const e = new Event(type, { cancelable: true });
  Object.defineProperty(e, 'touches', { value: y == null ? [] : [{ clientY: y }] });
  act(() => void screen().dispatchEvent(e));
  return e;
}

beforeEach(() => {
  vi.useFakeTimers();
  onRefresh = vi.fn(() => Promise.resolve());
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  act(() => root.render(<Screen />));
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
});

describe('pull to refresh', () => {
  it('the indicator follows the finger at half speed, then caps', () => {
    expect(pullDistance(-20)).toBe(0);
    expect(pullDistance(100)).toBe(50);
    expect(pullDistance(1000)).toBe(96);
  });

  it('pulling past the threshold at the top refreshes, then the indicator goes away', async () => {
    touch('touchstart', 100);
    const move = touch('touchmove', 100 + PULL_THRESHOLD * 2 + 10);
    expect(move.defaultPrevented).toBe(true); // no native bounce while pulling
    expect(state.pull).toBeGreaterThanOrEqual(PULL_THRESHOLD);
    touch('touchend');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(state.refreshing).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(state).toEqual({ pull: 0, refreshing: false });
  });

  it('still works after navigating (the scrolling area is a new element)', () => {
    act(() => root.render(<Screen page="b" />));
    touch('touchstart', 100);
    touch('touchmove', 300);
    touch('touchend');
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('a short pull does nothing', () => {
    touch('touchstart', 100);
    touch('touchmove', 140);
    touch('touchend');
    expect(onRefresh).not.toHaveBeenCalled();
    expect(state.pull).toBe(0);
  });

  it('not when the screen is scrolled down: that is a normal scroll', () => {
    screen().scrollTop = 200;
    touch('touchstart', 100);
    const move = touch('touchmove', 400);
    touch('touchend');
    expect(move.defaultPrevented).toBe(false);
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
