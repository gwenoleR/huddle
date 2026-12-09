// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Admin } from '../../web/src/screens/Admin';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Fake server: just what the admin page reads on load. */
let leagues = ['nfl'];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url === '/api/admin/leagues') {
    if (init?.method === 'PUT') leagues = JSON.parse(init.body as string).leagues;
    return new Response(JSON.stringify({ leagues }));
  }
  if (url === '/api/admin/players')
    return new Response(
      JSON.stringify([
        { id: 1, name: 'Léa', startPoints: 0, isAdmin: true, hasPin: true },
        { id: 2, name: 'Tom', startPoints: 5, isAdmin: false, hasPin: false }
      ])
    );
  if (url === '/api/admin/bonus') return new Response(JSON.stringify({ enabled: false, points: { afc: 3, nfc: 3, sb: 5 }, reveal: 'wildcard' }));
  if (url === '/api/admin/sync') return new Response(JSON.stringify({ at: null, ok: true, message: '', games: 272 }));
  throw new Error(`unexpected call ${url}`);
});

let el: HTMLDivElement;
let root: Root;
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

async function render(isAdmin: boolean) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Admin me={{ id: 1, name: 'Léa', isAdmin }} notify={() => {}} />
      </QueryClientProvider>
    )
  );
  await act(async () => {});
}

describe('Admin page', () => {
  it('four sections: leagues, players, season, data', async () => {
    await render(true);
    const titles = [...el.querySelectorAll('.section-title')].map((h) => h.textContent);
    expect(titles).toEqual(['Ligues jouées', 'Joueurs · 2', 'Saison', 'Données']);
    expect(el.textContent).toContain('pas encore connecté · 5 pts de départ');
    expect(el.textContent).toContain('Importer l’historique');
  });

  it('leagues played: ticked ones come from the server; saving appears once something changed', async () => {
    leagues = ['nfl'];
    await render(true);
    const options = () => [...el.querySelectorAll<HTMLButtonElement>('.league-option')];
    expect(options().map((b) => [b.querySelector('.league-option-name')!.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['NFL', 'true'],
      ['NBA', 'false'],
      ['NHL', 'false']
    ]);
    const save = () => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Enregistrer');
    expect(save()).toBeUndefined();
    await act(async () => options()[1].click());
    await act(async () => save()!.click());
    const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/admin/leagues' && init?.method === 'PUT')!;
    expect(JSON.parse(put[1]!.body as string)).toEqual({ leagues: ['nfl', 'nba'] });
    expect(save()).toBeUndefined();
  });

  it('not admin: nothing to see, no call to the admin API', async () => {
    await render(false);
    expect(el.textContent).toContain('Réservé aux admins');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
