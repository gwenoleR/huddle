/**
 * The leagues an instance runs, and how ESPN names them. The league rules shared with the app are in
 * shared/leagues.ts.
 *
 * Each request and each sync pass works on one league at a time: the league in use travels with the
 * call (AsyncLocalStorage), and `league`, `espnLeague`, `t` and the SQL helpers below all follow it.
 * Outside of any league context (startup, migrations), it is the instance's default league (LEAGUE).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { LEAGUES, isLeagueId, type League, type LeagueId } from '../shared/leagues';

export interface EspnLeague {
  /** Sport and league in ESPN's URLs (« football/nfl »). */
  path: string;
  /** Folder of the team logos on ESPN's CDN. */
  logos: string;
  /** ESPN's season parameter for one of our seasons (named after the year they start). */
  season: (season: number) => number;
  /** ESPN scoreboard query for one of our weeks (calendar « weeks »). */
  weekQuery: (season: number, week: number) => string;
  /**
   * Calendar « days »: the months (1 = January) of a season, in order from its start; ESPN gives
   * a whole month in one call (dates=YYYYMM), date ranges being refused.
   */
  months?: number[];
}

/** ESPN: regular season = type 2, weeks 1–18; playoffs = type 3, weeks 1, 2, 3 and 5 (4 is the Pro Bowl). */
const NFL_POSTSEASON: Record<number, number> = { 1: 19, 2: 20, 3: 21, 5: 22 };

export function nflToAppWeek(seasonType: number, week: number): number | null {
  if (seasonType === 2 && week >= 1 && week <= 18) return week;
  if (seasonType === 3) return NFL_POSTSEASON[week] ?? null;
  return null;
}

export function nflFromAppWeek(week: number): { seasonType: number; week: number } {
  if (week <= 18) return { seasonType: 2, week };
  const espnWeek = Number(Object.entries(NFL_POSTSEASON).find(([, v]) => v === week)?.[0]);
  return { seasonType: 3, week: espnWeek };
}

const ESPN: Record<LeagueId, EspnLeague> = {
  nfl: {
    path: 'football/nfl',
    logos: 'nfl',
    season: (s) => s,
    weekQuery: (season, week) => {
      const e = nflFromAppWeek(week);
      return `seasontype=${e.seasonType}&week=${e.week}&dates=${season}`;
    }
  },
  nba: {
    path: 'basketball/nba',
    logos: 'nba',
    // ESPN names NBA seasons after the year they end (2026-27 = 2027).
    season: (s) => s + 1,
    weekQuery: () => {
      throw new Error('NBA weeks are counted by dates: read months (fetchMonth)');
    },
    months: [10, 11, 12, 1, 2, 3, 4, 5, 6]
  },
  nhl: {
    path: 'hockey/nhl',
    logos: 'nhl',
    // ESPN names NHL seasons after the year they end (2026-27 = 2027).
    season: (s) => s + 1,
    weekQuery: () => {
      throw new Error('NHL weeks are counted by dates: read months (fetchMonth)');
    },
    months: [10, 11, 12, 1, 2, 3, 4, 5, 6]
  }
};

export function pickLeague(raw: string | undefined): LeagueId {
  const id = (raw ?? '').trim().toLowerCase() || 'nfl';
  if (!isLeagueId(id)) throw new Error(`Unknown LEAGUE "${raw}". Supported: ${Object.keys(LEAGUES).join(', ')}.`);
  return id;
}

/** The instance's default league (LEAGUE, « nfl » by default): the one its existing data belongs to. */
export const LEAGUE_ID: LeagueId = pickLeague(process.env.LEAGUE);

const current = new AsyncLocalStorage<LeagueId>();

/** Runs fn (and everything it awaits) for a league. */
export function withLeague<T>(id: LeagueId, fn: () => T): T {
  return current.run(id, fn);
}

/** The rest of the current request works on this league (Fastify hook). */
export function enterLeague(id: LeagueId) {
  current.enterWith(id);
}

/**
 * An object that reads through to the current league's version of it: `league.calendar` is the
 * calendar of the league in use, wherever it is read. Never keep a copy of its fields at module load.
 */
export function perLeague<T extends object>(get: () => T): T {
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(get(), key),
    has: (_, key) => Reflect.has(get(), key),
    ownKeys: () => Reflect.ownKeys(get()),
    getOwnPropertyDescriptor: (_, key) => {
      const d = Reflect.getOwnPropertyDescriptor(get(), key);
      return d && { ...d, configurable: true };
    }
  });
}

export const league: League = perLeague(() => LEAGUES[leagueId()]);
export const espnLeague: EspnLeague = perLeague(() => ESPN[leagueId()]);

/**
 * The league the current request or sync works on. Rows of games, teams, bonus picks and season
 * points carry their league, and so do the meta keys that belong to one: everything that reads or
 * writes them goes through these helpers.
 */
export const leagueId = (): LeagueId => current.getStore() ?? LEAGUE_ID;

/** SQL condition on a league column. The id comes from LEAGUES (checked above), never from a request. */
export const inLeague = (column = 'league') => `${column} = '${leagueId()}'`;

/** Meta key of the current league (« nba:season_over:2026 »). */
export const leagueKey = (key: string) => `${leagueId()}:${key}`;

/** Meta keys that belong to a league, prefixed by leagueKey (the others are shared by the instance). */
export const LEAGUE_META_KEYS = [
  'bonus_field:',
  'bonus_result:',
  'bonus_settings',
  'first_day:',
  'first_playoff:',
  'history_import:',
  'season_over:',
  'selection:',
  'start_week:',
  'sync_status',
  'title_series:'
];

/** Keys of notifications already sent that belong to a league (game reminders and flips use game ids). */
export const LEAGUE_NOTIFICATION_KEYS = ['week:', 'bonus-open:', 'bonus-remind:'];
