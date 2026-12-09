/**
 * Sync of a league played every night (calendar « days », as the NBA and NHL will be): ESPN read
 * month by month, Monday–Sunday weeks, headline games chosen about a week ahead and then frozen.
 * The league is simulated here (only the NFL exists in shared/leagues.ts for now).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EspnGame } from '../../server/espn';
import { leagueKey } from '../../server/league';

vi.mock('../../server/league', async (orig) => {
  const o = await orig<typeof import('../../server/league')>();
  return { ...o, league: { ...o.league, calendar: 'days' }, espnLeague: { ...o.espnLeague, months: [10, 11, 12, 1, 2, 3, 4, 5, 6] } };
});
vi.mock('../../server/espn', async (orig) => ({ ...(await orig<typeof import('../../server/espn')>()), fetchMonth: vi.fn() }));
process.env.GAMES_PER_WEEK = '3';

const espn = await import('../../server/espn');
const sync = await import('../../server/sync');
const { TEAMS, db, getMetaValue: getMeta, resetDb } = await import('./helpers');
const fetchMonth = vi.mocked(espn.fetchMonth);

const DAY = 24 * 3600_000;
/** 1 am UTC: the evening before in New York. */
const night = (day: string) => Date.parse(`${day}T01:00:00Z`) + DAY;
const ids = Object.values(TEAMS).map((t) => t.id);
let seq = 0;
const game = (day: string, a: number, h: number, o: Partial<EspnGame> = {}): EspnGame => ({
  id: `n${++seq}`,
  week: 0,
  kickoff: night(day),
  status: 'scheduled',
  detail: null,
  awayId: ids[a],
  homeId: ids[h],
  awayScore: null,
  homeScore: null,
  winner: null,
  period: null,
  playoff: false,
  awayRecord: '5-5',
  homeRecord: '5-5',
  nationalTv: false,
  ...o
});
const stored = () => db.prepare('SELECT id, week FROM games ORDER BY kickoff, id').all() as { id: string; week: number }[];

beforeEach(() => {
  resetDb();
  fetchMonth.mockReset();
});

describe('league played every night', () => {
  it('the months of a season, and those around today for live scores', () => {
    expect(sync.seasonMonths(2026)).toEqual(['202610', '202611', '202612', '202701', '202702', '202703', '202704', '202705', '202706']);
    expect(sync.monthsAround(Date.parse('2026-12-01T15:00:00Z'), 2026)).toEqual(['202611', '202612']);
    expect(sync.monthsAround(Date.parse('2026-12-15T15:00:00Z'), 2026)).toEqual(['202612']);
    expect(sync.monthsAround(Date.parse('2026-08-15T15:00:00Z'), 2026)).toEqual([]);
  });

  it('weeks from the first regular-season game; a week gets its headline games about a week ahead, then they are frozen', async () => {
    const opener = game('2026-10-20', 0, 1); // Tuesday: week 1
    const week2 = [
      game('2026-10-26', 2, 3, { awayRecord: '4-0', homeRecord: '4-0', nationalTv: true }),
      game('2026-10-26', 4, 5, { awayRecord: '0-4', homeRecord: '1-3' }),
      game('2026-10-27', 6, 7, { awayRecord: '3-1', homeRecord: '3-1' }),
      game('2026-10-28', 0, 2, { awayRecord: '3-1', homeRecord: '4-0' }),
      game('2026-10-29', 1, 3)
    ];
    const far = game('2026-11-20', 4, 6); // week 6: too far ahead
    fetchMonth.mockImplementation(async (m) => (m === '202610' ? [opener, ...week2] : m === '202611' ? [far] : []));

    const now = Date.parse('2026-10-18T12:00:00Z'); // two days before the opener, week 2 in 8 days
    await sync.syncDays(sync.seasonMonths(2026), { select: true, now });
    expect(getMeta(leagueKey('first_day:2026'))).toBe('2026-10-20');
    expect(stored()).toEqual([{ id: opener.id, week: 1 }]); // week 2 starts in 8 days: not chosen yet

    const later = Date.parse('2026-10-19T12:00:00Z'); // week 2 starts in 7 days
    await sync.syncDays(sync.seasonMonths(2026), { select: true, now: later });
    const w2 = stored().filter((g) => g.week === 2).map((g) => g.id);
    expect(w2).toHaveLength(3); // GAMES_PER_WEEK
    expect(w2).toContain(week2[0].id); // unbeaten teams on national TV
    expect(w2).not.toContain(week2[1].id); // the worst game of the week
    expect(stored().some((g) => g.id === far.id)).toBe(false);

    // Records change: the selection doesn't (picks may already be made).
    week2[1].awayRecord = week2[1].homeRecord = '9-0';
    await sync.syncDays(sync.seasonMonths(2026), { select: true, now: later + DAY });
    expect(stored().filter((g) => g.week === 2).map((g) => g.id)).toEqual(w2);
  });

  it('live syncs update the chosen games and choose nothing; a moved game follows', async () => {
    const a = game('2026-10-20', 0, 1);
    const b = game('2026-10-21', 2, 3);
    fetchMonth.mockResolvedValue([a, b]);
    await sync.syncDays(['202610'], { select: true, now: Date.parse('2026-10-19T12:00:00Z') });
    expect(stored().map((g) => g.id)).toEqual([a.id, b.id]);

    const c = game('2026-10-22', 4, 5); // not chosen
    fetchMonth.mockResolvedValue([{ ...a, status: 'final', awayScore: 101, homeScore: 99, winner: 'away' }, { ...b, kickoff: night('2026-10-27') }, c]);
    await sync.syncDays(['202610'], { select: false, now: Date.parse('2026-10-21T12:00:00Z') });
    expect(db.prepare('SELECT status, winner FROM games WHERE id = ?').get(a.id)).toEqual({ status: 'final', winner: 'away' });
    expect(stored().find((g) => g.id === b.id)!.week).toBe(2); // postponed to the next week
    expect(stored().some((g) => g.id === c.id)).toBe(false);
  });

  it('playoff games keep their flag; a week already under way only offers games not started', async () => {
    const started = game('2026-10-20', 0, 1, { status: 'final', awayScore: 1, homeScore: 0, winner: 'away' });
    const tonight = game('2026-10-22', 2, 3, { playoff: true });
    fetchMonth.mockResolvedValue([started, tonight]);
    await sync.syncDays(['202610'], { select: true, now: Date.parse('2026-10-22T12:00:00Z') });
    expect(stored()).toEqual([{ id: tonight.id, week: 1 }]);
    expect(db.prepare('SELECT playoff FROM games WHERE id = ?').get(tonight.id)).toEqual({ playoff: 1 });
  });
});

describe('end of season', () => {
  it('the title decided at ESPN (NBA Finals won) marks the season over', async () => {
    const regular = game('2026-10-20', 0, 1, { status: 'final', awayScore: 1, homeScore: 0, winner: 'away' });
    const finals = game('2027-06-14', 2, 3, { status: 'final', awayScore: 1, homeScore: 0, winner: 'away', playoff: true });
    fetchMonth.mockResolvedValue([regular, finals]);
    await sync.syncDays(['202610'], { select: true, now: Date.parse('2027-06-15T12:00:00Z') });
    expect(getMeta(leagueKey('season_over:2026'))).toBeUndefined();
    fetchMonth.mockResolvedValue([regular, { ...finals, titleDecided: true }]);
    await sync.syncDays(['202610'], { select: true, now: Date.parse('2027-06-15T12:00:00Z') });
    expect(getMeta(leagueKey('season_over:2026'))).toBe('1');
  });
});

describe('every game of the week (the default)', () => {
  it('without GAMES_PER_WEEK, every game of the season is kept, far weeks included; nothing chosen', async () => {
    delete process.env.GAMES_PER_WEEK;
    try {
      const games = [game('2026-10-20', 0, 1), game('2026-10-21', 2, 3), game('2026-11-20', 4, 5)];
      fetchMonth.mockResolvedValue(games);
      await sync.syncDays(['202610'], { select: true, now: Date.parse('2026-10-19T12:00:00Z') });
      expect(stored()).toEqual([
        { id: games[0].id, week: 1 },
        { id: games[1].id, week: 1 },
        { id: games[2].id, week: 5 }
      ]);
      expect(db.prepare("SELECT COUNT(*) AS n FROM meta WHERE key LIKE '%:selection:%'").get()).toEqual({ n: 0 });
    } finally {
      process.env.GAMES_PER_WEEK = '3';
    }
  });
});

describe("the admin's say on headline games", () => {
  it('adds a game, takes one out; never a started game, nor one already picked', async () => {
    const now = Date.parse('2026-10-19T12:00:00Z');
    const [a, b, c] = [game('2026-10-20', 0, 1), game('2026-10-21', 2, 3), game('2026-10-22', 4, 5)];
    const done = game('2026-10-19', 6, 7, { status: 'final', awayScore: 1, homeScore: 0, winner: 'away', kickoff: now - 3600_000 });
    fetchMonth.mockResolvedValue([a, b, c, done]);
    process.env.GAMES_PER_WEEK = '3';
    await sync.syncDays(['202610'], { select: true, now });
    db.prepare('DELETE FROM meta WHERE key = ?').run(leagueKey('selection:2026:1'));
    db.prepare('DELETE FROM games').run();
    db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(leagueKey('selection:2026:1'), JSON.stringify([a.id]));
    await sync.syncDays(['202610'], { select: false, now });
    expect(stored().map((g) => g.id)).toEqual([a.id]);

    expect((await sync.weekGames(1, now)).map((g) => g.id).sort()).toEqual([a.id, b.id, c.id, done.id].sort());
    expect(await sync.changeSelection(1, c.id, true, now)).toBe('ok');
    expect(stored().map((g) => g.id)).toEqual([a.id, c.id]);
    expect(sync.weekSelection(1)).toEqual([a.id, c.id]);

    expect(await sync.changeSelection(1, done.id, true, now)).toBe('started');
    expect(await sync.changeSelection(1, 'nope', true, now)).toBe('unknown');

    const { pick } = await import('./helpers');
    pick('Gwen', a.id, 'away');
    expect(await sync.changeSelection(1, a.id, false, now)).toBe('picked');
    expect(await sync.changeSelection(1, c.id, false, now)).toBe('ok');
    expect(stored().map((g) => g.id)).toEqual([a.id]);
    expect(sync.weekSelection(1)).toEqual([a.id]);
  });
});
