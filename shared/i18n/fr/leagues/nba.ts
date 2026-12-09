/**
 * NBA texts: weeks, game clock, and texts derived from ESPN data (in English): game status,
 * stats, leaders, standings. Same keys as the NFL ones (LeagueMessages); football-only ones
 * (downs, plays, scoring plays) are kept neutral, the NBA screens don't show them.
 */
import type { LeagueMessages } from '../../index';
import { nfl } from './nfl';

/** Quarter: « Q3 », overtimes « Prol. », « Prol. 2 »… */
const quarter = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'Prol.' : `Prol. ${p - 4}`);

export const nba = {
  /** Standings: how the playoff field is made. */
  raceHelp:
    'Par conférence, les 6 premiers vont directement en playoffs. Du 7e au 10e, ils passent par le play-in, qui donne les 2 dernières places.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Semaine ${week}` : `S${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean): string => (overtime ? 'Terminé · prol.' : 'Terminé'),
    postponed: 'Reporté',
    halftime: 'Mi-temps',
    endOfPeriod: (period: number) => `Fin ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },

  bodyParts: nfl.bodyParts,
  defaultProvider: 'Bookmakers',
  down: (text: string) => text,
  play: (type: string): string | null => type || null,
  scoringPlay: (text: string) => text.trim(),
  scoreKinds: {} as Record<string, string>,

  /** Team stats compared during and after the game. */
  stats: {
    fieldGoalPct: 'Réussite aux tirs',
    threePointFieldGoalPct: 'À 3 points',
    freeThrowPct: 'Lancers francs',
    totalRebounds: 'Rebonds',
    assists: 'Passes décisives',
    turnovers: 'Balles perdues',
    steals: 'Interceptions',
    blocks: 'Contres',
    pointsInPaint: 'Points dans la raquette',
    fastBreakPoints: 'Points en contre-attaque',
    largestLead: 'Plus gros écart'
  } as Record<string, string>,
  penalties: (count: string) => count,
  possession: (clock: string) => clock,

  /** Game leaders, by category. */
  leaderCategories: { points: 'Points', rebounds: 'Rebonds', assists: 'Passes' } as Record<string, string>,
  /** « 26 » → « 26 pts », « 12 reb. », « 9 passes » */
  leaderLine: (line: string, category?: string) =>
    category === 'points' ? `${line} pts` : category === 'rebounds' ? `${line} reb.` : category === 'assists' ? `${line} passes` : line,

  /** Conferences and divisions. */
  directions: {
    East: 'Est',
    West: 'Ouest',
    Atlantic: 'Atlantique',
    Central: 'Centrale',
    Southeast: 'Sud-Est',
    Northwest: 'Nord-Ouest',
    Pacific: 'Pacifique',
    Southwest: 'Sud-Ouest'
  } as Record<string, string>,
  /** Current streak: « W3 » → « 3 V ». */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${n} ${kind === 'W' ? 'V' : 'D'}`
} satisfies LeagueMessages;
