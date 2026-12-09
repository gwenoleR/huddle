/**
 * The ESPN client on an NHL instance, with real data (December 2026): a shootout, goals read from the
 * plays (the shootout attempts left out), hockey stats and leaders, standings in points.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../server/league', async (orig) => {
  const o = await orig<typeof import('../../server/league')>();
  const { LEAGUES } = await import('../../shared/leagues');
  return { ...o, LEAGUE_ID: 'nhl', league: LEAGUES.nhl, espnLeague: { ...o.espnLeague, path: 'hockey/nhl', logos: 'nhl', season: (s: number) => s + 1 } };
});
const { fetchLive, fetchMonth, fetchStandings, logoUrl } = await import('../../server/espn');

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/espn/${name}.json`, 'utf8'));
let calls: string[] = [];
function serve(body: unknown) {
  calls = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify(body));
  });
}
afterEach(() => vi.unstubAllGlobals());

describe('NHL', () => {
  it('games of a month: overtime and shootout in the status line; the shootout winner wins', async () => {
    serve(fixture('nhl-month'));
    const games = await fetchMonth('202612');
    expect(calls[0]).toContain('/hockey/nhl/scoreboard?dates=202612');
    expect(games.map((g) => [g.detail, g.winner, g.period])).toEqual([
      ['Terminé · t.a.b.', 'home', 5],
      ['Terminé · prol.', 'away', 4],
      ['Terminé', 'away', 3]
    ]);
    expect(games[0]).toMatchObject({ awayScore: 2, homeScore: 3 }); // the shootout counts as one goal
    expect(logoUrl('EDM')).toBe('https://a.espncdn.com/i/teamlogos/nhl/500/scoreboard/edm.png');
  });

  it('match screen: goals from the plays (shootout attempts left out), hockey stats and leaders, no win-probability chart', async () => {
    serve(fixture('nhl-summary'));
    const l = await fetchLive('401892836', false);
    expect(l.winProb).toEqual([]);
    expect(l.scoring).toHaveLength(4);
    expect(l.scoring[0]).toEqual({
      side: 'away',
      period: 1,
      clock: '15:31',
      kind: 'But',
      text: 'Josh Doan (5e), passes : Ryan McLeod, Jason Zucker',
      away: 1,
      home: 0
    });
    expect(l.scoring[2].kind).toBe('But en supériorité');
    expect(l.stats.map((s) => s.label)).toEqual([
      'Tirs',
      'Buts en supériorité',
      'Mises en jeu gagnées',
      'Mises en échec',
      'Tirs bloqués',
      'Récupérations',
      'Pertes de palet',
      'Minutes de pénalité'
    ]);
    expect(l.leaders.map((x) => x.category)).toEqual(['Buts', 'Passes', 'Points']);
    expect(l.leaders[0].home?.line).toMatch(/^\d+ buts?$/);
    expect(l.detail).toBe('Terminé · t.a.b.');
  });

  it('standings: points with the record, divisions in French, season named after its end year', async () => {
    serve(fixture('nhl-standings'));
    const s = await fetchStandings(2026);
    expect(calls[0]).toContain('/hockey/nhl/standings?season=2027');
    expect(s.conferences.map((c) => c.abbr)).toEqual(['Est', 'Ouest']);
    expect(s.conferences.flatMap((c) => c.divisions.map((d) => d.name))).toEqual(['Atlantique', 'Métropolitaine', 'Centrale', 'Pacifique']);
    const first = s.conferences[0].divisions[0].teams[0];
    expect(first.record).toMatch(/^\d+-\d+-\d+ · \d+ pts$/);
    expect(first.divRecord).toMatch(/^\d+-\d+-\d+$/);
    expect(first.diff).toMatch(/^[+-]?\d+$/); // season total, not per game
  });
});
