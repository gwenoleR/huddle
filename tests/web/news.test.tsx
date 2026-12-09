// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Phone storage, in memory (Node's experimental localStorage shadows jsdom's). */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null
  };
}

let el: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', memoryStorage());
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

/** Starts the app's news logic as main.tsx does, then shows the sheet for a player. */
async function open(isAdmin: boolean, leagues: ('nfl' | 'nba' | 'nhl')[] = ['nfl', 'nba']) {
  const i18n = await import('../../web/src/lib/i18n');
  i18n.applyConfig({ ...i18n.DEFAULT_CONFIG, leagues });
  const news = await import('../../web/src/lib/news');
  news.noteReturningPhone();
  const { WhatsNew } = await import('../../web/src/screens/WhatsNew');
  act(() => root.render(<WhatsNew me={{ id: 1, name: 'Léa', isAdmin }} />));
}
const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text);

describe("what's new", () => {
  it('a player coming back: shown once, then never again on this phone', async () => {
    localStorage.setItem('prono-cache-owner', '1');
    await open(false);
    expect(el.textContent).toContain('Nouveau : NBA et NHL');
    expect(el.textContent).toContain('Ta bande joue maintenant : NFL et NBA.');
    expect(button('Choisir les ligues')).toBeUndefined();
    act(() => button('C’est parti')!.click());
    expect(el.querySelector('dialog')).toBeNull();
    expect(localStorage.getItem('prono-news')).toBe('leagues');

    act(() => root.unmount());
    root = createRoot(el);
    await open(false);
    expect(el.querySelector('dialog')).toBeNull();
  });

  it('the admin: a button to choose the leagues', async () => {
    localStorage.setItem('prono-cache-owner', '1');
    await open(true);
    act(() => button('Choisir les ligues')!.click());
    expect(location.hash).toBe('#/admin');
    expect(localStorage.getItem('prono-news')).toBe('leagues');
  });

  it('a member whose group plays one league: not yet; shown once the admin adds a league', async () => {
    localStorage.setItem('prono-cache-owner', '1');
    await open(false, ['nfl']);
    expect(el.querySelector('dialog')).toBeNull();
    expect(localStorage.getItem('prono-news')).toBeNull();
    act(() => root.unmount());
    root = createRoot(el);
    await open(false, ['nfl', 'nhl']);
    expect(el.textContent).toContain('Ta bande joue maintenant : NFL et NHL.');
  });

  it('the admin of a group playing one league: right away', async () => {
    localStorage.setItem('prono-cache-owner', '1');
    await open(true, ['nfl']);
    expect(el.textContent).toContain('Nouveau : NBA et NHL');
  });

  it('a phone new to the app (group just created, first login): nothing, and nothing later', async () => {
    await open(true, ['nfl']);
    expect(el.querySelector('dialog')).toBeNull();
    expect(localStorage.getItem('prono-news')).toBe('leagues');
  });

  it('a new member of a group playing one league: kept for when it plays several', async () => {
    await open(false, ['nfl']);
    expect(el.querySelector('dialog')).toBeNull();
    expect(localStorage.getItem('prono-news')).toBeNull();
  });
});
