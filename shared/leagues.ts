/**
 * What the app knows about the league it runs for: calendar, playoff rounds, game clock.
 * One instance runs one league (LEAGUE, NFL by default). Shared by the server and the app,
 * so nothing here talks to ESPN: the ESPN side lives in server/league.ts.
 *
 * The app counts in weeks. NFL (calendar « weeks »): ESPN's own weeks, regular season 1 to
 * lastRegularWeek, then one week per playoff round up to finalWeek (the title game). Leagues that
 * play every night (calendar « days »: NBA, NHL) get Monday–Sunday weeks numbered from the first
 * regular-season game, and only a selection of headline games in each (server/selection.ts).
 */
export type LeagueId = 'nfl' | 'nba' | 'nhl';

export interface League {
  id: LeagueId;
  /** Short name shown in the app (« NFL »). */
  name: string;
  calendar: 'weeks' | 'days';
  lastRegularWeek: number;
  firstPlayoffWeek: number;
  /** Week of the conference finals (the title game's two teams are decided there). */
  semiFinalWeek: number;
  /** Week of the title game (Super Bowl). */
  finalWeek: number;
  /** Game clock: number of periods, their length, and overtime length (seconds). */
  clock: { periods: number; periodLength: number; overtime: { regular: number; playoffs: number } };
  /** A game is over at the latest this long after kickoff (ms): used to know when to watch scores. */
  maxGameLength: number;
  /** Month (0 = January) when the next season takes over the app. */
  seasonSwitchMonth: number;
  /**
   * Playoff field per conference: how many teams qualify directly, how many of them are the division
   * winners (seeded first), and how many more play the play-in for the last spots (NBA: 7th to 10th).
   */
  playoffs: { teamsPerConference: number; divisionWinners: number; playIn: number };
  /**
   * The two conferences (ESPN abbreviations), whose champions meet in the title game: the
   * end-of-season bonus asks for both champions, the title winner and a tiebreaker number in
   * titleTotal: the title game's total points (NFL), the number of games in the Finals (NBA).
   */
  conferences: [string, string];
  titleTotal: { min: number; max: number };
  /** The end-of-season bonus exists. */
  bonus: boolean;
}

const HOUR = 3600_000;

export const LEAGUES: Record<LeagueId, League> = {
  nfl: {
    id: 'nfl',
    name: 'NFL',
    calendar: 'weeks',
    lastRegularWeek: 18,
    firstPlayoffWeek: 19,
    semiFinalWeek: 21,
    finalWeek: 22,
    clock: { periods: 4, periodLength: 900, overtime: { regular: 600, playoffs: 900 } },
    maxGameLength: 8 * HOUR,
    // From September to the Super Bowl in February; the season stays shown until the end of May
    // (final standings, recap), then the next one takes over on June 1st, once its schedule is out.
    seasonSwitchMonth: 5,
    playoffs: { teamsPerConference: 7, divisionWinners: 4, playIn: 0 },
    conferences: ['AFC', 'NFC'],
    titleTotal: { min: 0, max: 200 },
    bonus: true
  },
  nba: {
    id: 'nba',
    name: 'NBA',
    calendar: 'days',
    // Weeks are counted by dates (see server/selection.ts): no fixed playoff weeks. These only matter
    // for the NFL's ESPN weeks and bonus; kept out of reach.
    lastRegularWeek: 99,
    firstPlayoffWeek: 99,
    semiFinalWeek: 99,
    finalWeek: 99,
    clock: { periods: 4, periodLength: 720, overtime: { regular: 300, playoffs: 300 } },
    maxGameLength: 4 * HOUR,
    // From late October to the Finals in June; the next season takes over on August 1st.
    seasonSwitchMonth: 7,
    // 6 teams per conference go straight to the playoffs; 7 to 10 play the play-in. Division winners get no seed.
    playoffs: { teamsPerConference: 6, divisionWinners: 0, playIn: 4 },
    conferences: ['East', 'West'],
    titleTotal: { min: 4, max: 7 },
    bonus: true
  },
  nhl: {
    id: 'nhl',
    name: 'NHL',
    calendar: 'days',
    lastRegularWeek: 99,
    firstPlayoffWeek: 99,
    semiFinalWeek: 99,
    finalWeek: 99,
    // Three 20-min periods; regular season: 5-min overtime then a shootout (« period » 5); playoffs: 20-min overtimes.
    clock: { periods: 3, periodLength: 1200, overtime: { regular: 300, playoffs: 1200 } },
    maxGameLength: 5 * HOUR,
    // From October to the Stanley Cup Final in June; the next season takes over on August 1st.
    seasonSwitchMonth: 7,
    // 8 teams per conference (top 3 of each division and 2 wild cards); no play-in.
    playoffs: { teamsPerConference: 8, divisionWinners: 0, playIn: 0 },
    conferences: ['East', 'West'],
    // Tiebreaker: number of games in the Stanley Cup Final.
    titleTotal: { min: 4, max: 7 },
    bonus: true
  }
};

/** A conference's name in the texts' language (« Est » for ESPN's « East »; AFC/NFC as they are). */
export function conferenceName(league: League, directions: Record<string, string>, i: 0 | 1): string {
  const abbr = league.conferences[i];
  return directions[abbr] ?? abbr;
}

export const isLeagueId = (v: unknown): v is LeagueId => typeof v === 'string' && v in LEAGUES;

export const isPlayoffWeek = (league: League, week: number) => week >= league.firstPlayoffWeek;

/** Every week of a season, in order. */
export function seasonWeeks(league: League): number[] {
  return Array.from({ length: league.finalWeek }, (_, i) => i + 1);
}

/** Season shown at a given date (seasons are named after the year they start). */
export function seasonAt(league: League, t: number): number {
  const d = new Date(t);
  return d.getUTCMonth() < league.seasonSwitchMonth ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
}

/** Length of a game on the clock (seconds), with its overtime periods. */
export function gameLength(league: League, periods: number, playoffs: boolean): number {
  const { periods: n, periodLength, overtime } = league.clock;
  return n * periodLength + Math.max(0, periods - n) * (playoffs ? overtime.playoffs : overtime.regular);
}

/** Time elapsed on the clock (seconds) at a moment of the game: period number and time left in it. */
export function elapsedAt(league: League, period: number, secondsLeft: number, playoffs: boolean): number {
  const { periods: n, periodLength, overtime } = league.clock;
  const ot = playoffs ? overtime.playoffs : overtime.regular;
  return period <= n ? (period - 1) * periodLength + (periodLength - secondsLeft) : n * periodLength + (period - n - 1) * ot + (ot - secondsLeft);
}

/** End of each period but the last (seconds), to draw the period lines of a game of this length. */
export function periodEnds(league: League, length: number, playoffs: boolean): number[] {
  const ends: number[] = [];
  for (let p = 1; ; p++) {
    const end = elapsedAt(league, p, 0, playoffs);
    if (end >= length) return ends;
    ends.push(end);
  }
}
