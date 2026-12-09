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
  /** Standings: how the playoff field is made. */
  raceHelp: 'In each conference, the top 6 go straight to the playoffs. Seeds 7 to 10 play the play-in for the last 2 spots.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Week ${week}` : `W${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean): string => (overtime ? 'Final/OT' : 'Final'),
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
  /** Current streak: "W3". */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${kind}${n}`
} satisfies LeagueMessages;
