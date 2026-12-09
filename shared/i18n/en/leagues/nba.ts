/**
 * NBA texts: weeks, game clock, and texts derived from ESPN data (in English): game status,
 * stats, leaders, standings. Same keys as the NFL ones (LeagueMessages); football-only ones
 * (downs, plays, scoring plays) are kept neutral, the NBA screens don't show them.
 */
import type { LeagueMessages } from '../../index';
import { nfl } from './nfl';

/** Quarter: "Q3", overtimes "OT", "2OT"… */
const quarter = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'OT' : `${p - 4}OT`);

export const nba = {
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Scoring summary',
  /** End-of-season bonus: conference champions and NBA champion; tiebreaker = number of games in the Finals. */
  bonus: {
    /** "East champion"; `conf` is the conference's name. */
    champion: (conf: string) => `${conf} champion`,
    titleWinner: 'NBA champion',
    titleShort: 'NBA',
    titleGame: 'NBA Finals',
    rules: (revealAtTitle: boolean) =>
      `Picks stay secret until ${revealAtTitle ? 'Game 1 of the NBA Finals' : 'the first play-in game'}${
        revealAtTitle ? ' (you can change them until the play-in)' : ''
      }. If there's a tie in the final standings, whoever is closest to the number of games in the Finals wins it.`,
    waitingText: "Picks open at the end of the regular season: the top 10 of each conference, play-in included. You'll get a notification.",
    totalLabel: 'Games in the Finals',
    totalHelp: 'From 4 (a sweep) to 7. Only used to break ties.',
    totalPlaceholder: 'e.g. 6',
    /** "Knicks in 5" */
    titleResult: (team: string, total: number | null) => (total ? `${team} in ${total}` : team),
    /** After the chosen winner: " · in 6" */
    pickTotal: (total: number) => ` · in ${total}`,
    lockedText: (at: { day: string; time: string } | null) =>
      `The crew's picks will be revealed at Game 1 of the NBA Finals${at ? `, ${at.day} at ${at.time}` : ''}. Bonus points will hit the standings at that moment.`,
    lockedShort: 'Picks locked · revealed at Game 1 of the Finals',
    revealFirst: 'At the play-in',
    revealTitle: 'At the Finals',
    revealed: (at: 'wildcard' | 'superbowl') => `Picks revealed ${at === 'wildcard' ? 'at the play-in' : 'at the Finals'}`,
    revealFirstHelp: "As soon as picks lock: everyone can follow who's still alive during the playoffs.",
    revealTitleHelp: 'At Game 1 of the NBA Finals: suspense until the very end, bonus points added at that moment.',
    pickChampion: (conf: string) => `Pick an ${conf} champion from the playoff teams.`,
    pickTitle: 'Your NBA champion must be one of your two conference champions.',
    tiebreak: (min: number, max: number) => `Enter a number of games between ${min} and ${max}.`,
    openBody: (max: number) => `East champion, West champion and NBA champion: up to ${max} pts. Pick before the play-in.`,
    nostradamusRule:
      'Called the NBA champion in the end-of-season bonus, before the play-in even started. If several got it, whoever is closest to the number of games in the Finals wins.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Called the ${team} as champs before the play-in · in ${total} games (${gap ? `off by ${gap}` : 'spot on!'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp: 'In each conference, the top 6 go straight to the playoffs. Seeds 7 to 10 play the play-in for the last 2 spots.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Week ${week}` : `W${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean, _shootout = false): string => (overtime ? 'Final/OT' : 'Final'),
    postponed: 'Postponed',
    halftime: 'Halftime',
    endOfPeriod: (period: number) => `End of ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },

  bodyParts: nfl.bodyParts,
  defaultProvider: 'Sportsbooks',
  down: (text: string) => text,
  play: (type: string): string | null => type || null,
  scoringPlay: (text: string) => text.trim(),
  scoreKinds: {} as Record<string, string>,

  /** Team stats compared during and after the game. */
  stats: {
    fieldGoalPct: 'Field goals',
    threePointFieldGoalPct: '3-pointers',
    freeThrowPct: 'Free throws',
    totalRebounds: 'Rebounds',
    assists: 'Assists',
    turnovers: 'Turnovers',
    steals: 'Steals',
    blocks: 'Blocks',
    pointsInPaint: 'Points in the paint',
    fastBreakPoints: 'Fast-break points',
    largestLead: 'Largest lead'
  } as Record<string, string>,
  penalties: (count: string) => count,
  possession: (clock: string) => clock,

  /** Game leaders, by category. */
  leaderCategories: { points: 'Points', rebounds: 'Rebounds', assists: 'Assists' } as Record<string, string>,
  /** "26" → "26 PTS", "12 REB", "9 AST" */
  leaderLine: (line: string, category?: string) =>
    category === 'points' ? `${line} PTS` : category === 'rebounds' ? `${line} REB` : category === 'assists' ? `${line} AST` : line,

  /** Conferences and divisions. */
  directions: { East: 'East', West: 'West' } as Record<string, string>,
  /** Season record in the standings, as ESPN gives it. */
  record: (overall: string) => overall,
  /** Current streak: "W3". */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${kind}${n}`
} satisfies LeagueMessages;
