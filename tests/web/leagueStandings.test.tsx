// @vitest-environment jsdom
/**
 * The standings screen follows the instance's league, loaded after the code: an NBA instance draws
 * the playoff line under the 6th, then the play-in line under the 10th (NFL: under the 7th only).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LeagueStandingsDto } from '../../web/src/lib/api';
import { applyConfig, DEFAULT_CONFIG } from '../../web/src/lib/i18n';
import { keys } from '../../web/src/lib/queries';
import { LeagueStandings } from '../../web/src/screens/LeagueStandings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (seed: number) => ({
  teamId: String(seed),
  team: { abbr: `T${seed}`, name: `Team ${seed}`, fullName: `Team ${seed}`, color: '#000', textColor: '#fff', logo: '', logoDark: '' },
  record: '10-10',
  streak: null,
  seed,
  diff: null,
  divRecord: null,
  divRank: 1,
  clinch: null,
  division: 'Atlantique'
});
const data: LeagueStandingsDto = {
  season: 2026,
  conferences: [{ abbr: 'Est', divisions: [], seeds: Array.from({ length: 15 }, (_, i) => row(i + 1)) }]
} as never;

let el: HTMLDivElement;
let root: Root;
beforeEach(() => {
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  applyConfig(DEFAULT_CONFIG);
});

function render() {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  qc.setQueryData(keys.leagueStandings, data);
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <LeagueStandings theme="dark" tabs={null} />
      </QueryClientProvider>
    )
  );
}
/** Rank of the row each cut line sits on (0-based), and its text. */
const cuts = () => [...el.querySelectorAll('.lg-list li')].flatMap((li, i) => [...li.querySelectorAll('.lg-cut')].map((c) => [i, c.textContent]));

describe('league standings, race view', () => {
  it('NBA (league known after the code loaded): playoffs to the 6th, play-in to the 10th', () => {
    applyConfig({ ...DEFAULT_CONFIG, league: 'nba' });
    render();
    expect(cuts()).toEqual([
      [6, 'Ligne des playoffs'],
      [10, 'Ligne du play-in']
    ]);
    expect(el.querySelectorAll('.lg-playin')).toHaveLength(4);
    expect(el.querySelector('.lg-playin .muted')!.textContent).toBe('Play-in · Atlantique');
  });

  it('NHL points sit on their own line under the record', () => {
    applyConfig({ ...DEFAULT_CONFIG, league: 'nhl' });
    data.conferences[0].seeds[0].record = '21-9-3 · 45 pts';
    render();
    const rec = el.querySelector('.lg-rec')!;
    expect(rec.firstChild!.textContent).toBe('21-9-3');
    expect(rec.querySelector('.lg-pts')!.textContent).toBe('45 pts');
    expect(el.querySelectorAll('.lg-rec')[1].querySelector('.lg-pts')).toBeNull(); // plain record: one line
    data.conferences[0].seeds[0].record = '10-10';
  });

  it('NFL: one line, under the 7th', () => {
    render();
    expect(cuts()).toEqual([[7, 'Ligne des playoffs']]);
    expect(el.querySelectorAll('.lg-playin')).toHaveLength(0);
  });
});
