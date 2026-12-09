/**
 * NBA end-of-season bonus: East champion, West champion, NBA champion, and the number of games in
 * the Finals as a tiebreaker. Picks close at the first play-in game; the top 10 of each conference
 * (play-in included) can be picked; the champions come from the Finals noted by the sync.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeagueStandings } from '../../server/espn';
import { leagueKey } from '../../server/league';

vi.mock('../../server/league', async (orig) => {
  const o = await orig<typeof import('../../server/league')>();
  const { LEAGUES } = await import('../../shared/leagues');
  return { ...o, LEAGUE_ID: 'nba', league: LEAGUES.nba, espnLeague: { ...o.espnLeague, months: [10, 11, 12, 1, 2, 3, 4, 5, 6] } };
});
vi.mock('../../server/espn', async (orig) => ({ ...(await orig<typeof import('../../server/espn')>()), fetchStandings: vi.fn(), fetchMonth: vi.fn() }));

const Fastify = (await import('fastify')).default;
const cookie = (await import('@fastify/cookie')).default;
const { routes } = await import('../../server/routes');
const espn = await import('../../server/espn');
const bonus = await import('../../server/bonus');
const sync = await import('../../server/sync');
const { NOW, TEAMS, addGame, db, getMetaValue, pid, resetDb, setMeta } = await import('./helpers');

const DAY = 24 * 3600_000;
const ids = Object.values(TEAMS).map((t) => t.id); // 8 known teams: 4 per conference here
/** ESPN standings: 15 teams per conference; ours first. */
function standings(): LeagueStandings {
  const conf = (abbr: string, mine: string[]) => ({
    abbr,
    divisions: [
      {
        name: 'Div',
        teams: Array.from({ length: 15 }, (_, i) => ({
          teamId: mine[i] ?? `${abbr}${i}`,
          record: '40-30',
          streak: null,
          seed: i + 1,
          diff: null,
          divRecord: null,
          divRank: 1,
          clinch: null
        }))
      }
    ]
  });
  return { conferences: [conf('Est', ids.slice(0, 4)), conf('Ouest', ids.slice(4))] } as never;
}

let app: Awaited<ReturnType<typeof Fastify>>;
beforeEach(async () => {
  resetDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(espn.fetchStandings).mockReset().mockResolvedValue(standings());
  app = Fastify();
  await app.register(cookie);
  await app.register(routes);
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

describe('NBA bonus', () => {
  it('waits for the end of the regular season and the play-in schedule, then freezes the top 10 of each conference', async () => {
    addGame({ week: 24, playoff: false, kickoff: NOW - DAY, status: 'scheduled' });
    setMeta(leagueKey('first_playoff:2026'), String(NOW + 2 * DAY)); // first play-in game
    await bonus.bonusTick();
    expect(bonus.bonusField()).toBeNull(); // a regular-season game is still to come
    db.prepare("UPDATE games SET status = 'final', away_score = 100, home_score = 90, winner = 'away'").run();

    await bonus.bonusTick();
    const field = bonus.bonusField()!;
    expect(field.afc.map((t) => t.seed)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(field.afc[0].teamId).toBe(ids[0]);
    expect(field.nfc[0].teamId).toBe(ids[4]);
    expect(bonus.bonusLockAt()).toBe(NOW + 2 * DAY);
    expect(bonus.bonusPhase()).toBe('open');
  });

  it('picks: champions among the qualified teams, NBA champion among them, 4 to 7 games', async () => {
    setMeta(leagueKey('first_playoff:2026'), String(NOW + DAY));
    setMeta(
      leagueKey('bonus_field:2026'),
      JSON.stringify({ afc: ids.slice(0, 4).map((teamId, i) => ({ teamId, seed: i + 1 })), nfc: ids.slice(4).map((teamId, i) => ({ teamId, seed: i + 1 })) })
    );
    const res = await app.inject({ method: 'POST', url: '/api/login', payload: { playerId: pid('Bea'), pin: '1234' }, headers: { 'cf-connecting-ip': '10.9.9.9' } });
    const c = res.cookies.find((x: { name: string }) => x.name === 'prono_session')!;
    const put = (body: object) => app.inject({ method: 'PUT', url: '/api/bonus', payload: body, headers: { cookie: `${c.name}=${c.value}` } });
    const [east, west] = [Object.keys(TEAMS)[0], Object.keys(TEAMS)[4]];

    expect((await put({ afc: west, nfc: west, sb: west, sbTotal: 6 })).json().error).toBe('Choisis un champion de l’Est parmi les qualifiés.');
    expect((await put({ afc: east, nfc: west, sb: east, sbTotal: 3 })).json().error).toBe('Donne un nombre de matchs entre 4 et 7.');
    expect((await put({ afc: east, nfc: west, sb: east, sbTotal: 6 })).statusCode).toBe(200);
  });

  it('results from the Finals: both teams are the conference champions, the winner and the number of games', async () => {
    setMeta(
      leagueKey('bonus_field:2026'),
      JSON.stringify({ afc: ids.slice(0, 4).map((teamId, i) => ({ teamId, seed: i + 1 })), nfc: ids.slice(4).map((teamId, i) => ({ teamId, seed: i + 1 })) })
    );
    vi.mocked(espn.fetchMonth).mockResolvedValue([]);
    const finals = (n: number, o: object = {}) => ({
      id: `f${n}`,
      week: 0,
      kickoff: NOW + n * DAY,
      status: 'final' as const,
      detail: null,
      awayId: ids[1],
      homeId: ids[5],
      awayScore: 100,
      homeScore: 90,
      winner: 'away' as const,
      period: 4,
      playoff: true,
      title: true,
      ...o
    });
    setMeta(leagueKey('first_day:2026'), '2026-10-20');
    // Game 1 to 4 seen by an earlier sync, game 5 (series won) by a later one that only reads June.
    vi.mocked(espn.fetchMonth).mockResolvedValue([finals(1), finals(2), finals(3), finals(4)]);
    await sync.syncDays(['202605'], { select: false, now: NOW });
    await bonus.bonusTick();
    expect(bonus.bonusResult()).toEqual({ afc: ids[1], nfc: ids[5], sb: null, sbTotal: null });
    expect(bonus.superBowlKickoff()).toBe(NOW + DAY);

    vi.mocked(espn.fetchMonth).mockResolvedValue([finals(5, { titleDecided: true })]);
    await sync.syncDays(['202606'], { select: false, now: NOW });
    await bonus.bonusTick();
    expect(bonus.bonusResult()).toEqual({ afc: ids[1], nfc: ids[5], sb: ids[1], sbTotal: 5 });
    expect(getMetaValue(leagueKey('season_over:2026'))).toBe('1');
  });
});
