/**
 * The league this instance runs for (LEAGUE, « nfl » by default), and how ESPN names it.
 * The league rules shared with the app are in shared/leagues.ts.
 */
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

export const LEAGUE_ID: LeagueId = pickLeague(process.env.LEAGUE);
export const league: League = LEAGUES[LEAGUE_ID];
export const espnLeague: EspnLeague = ESPN[LEAGUE_ID];

/**
 * The league the current request or sync works on. Rows of games, teams, bonus picks and season
 * points carry their league, and so do the meta keys that belong to one: everything that reads or
 * writes them goes through these helpers.
 */
export const leagueId = (): LeagueId => LEAGUE_ID;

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
