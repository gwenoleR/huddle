/**
 * NHL texts: weeks, game clock, and texts derived from ESPN data (in English): game status, goals,
 * stats, leaders, standings. Same keys as the NFL ones (LeagueMessages); football-only ones
 * (downs, plays) are kept neutral, the NHL screens don't show them.
 */
import type { LeagueMessages } from '../../index';
import { nfl } from './nfl';

/** Period: "P1", "P2", "P3", then "OT" ("2OT"… in the playoffs). */
const quarter = (p: number) => (p <= 3 ? `P${p}` : p === 4 ? 'OT' : `${p - 3}OT`);

export const nhl = {
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Goals',
  /** End-of-season bonus: conference champions and Stanley Cup winner; tiebreaker = number of games in the Final. */
  bonus: {
    /** "East champion"; `conf` is the conference's name. */
    champion: (conf: string) => `${conf} champion`,
    titleWinner: 'Stanley Cup winner',
    titleShort: 'Cup',
    titleGame: 'Stanley Cup Final',
    rules: (revealAtTitle: boolean) =>
      `Picks stay secret until ${revealAtTitle ? 'Game 1 of the Stanley Cup Final' : 'the first playoff game'}${
        revealAtTitle ? ' (you can change them until the playoffs)' : ''
      }. If there's a tie in the final standings, whoever is closest to the number of games in the Final wins it.`,
    waitingText: "Picks open at the end of the regular season, once all 16 playoff teams are set. You'll get a notification.",
    totalLabel: 'Games in the Final',
    totalHelp: 'From 4 (a sweep) to 7. Only used to break ties.',
    totalPlaceholder: 'e.g. 6',
    /** "Hurricanes in 6" */
    titleResult: (team: string, total: number | null) => (total ? `${team} in ${total}` : team),
    pickTotal: (total: number) => ` · in ${total}`,
    lockedText: (at: { day: string; time: string } | null) =>
      `The crew's picks will be revealed at Game 1 of the Stanley Cup Final${at ? `, ${at.day} at ${at.time}` : ''}. Bonus points will hit the standings at that moment.`,
    lockedShort: 'Picks locked · revealed at Game 1 of the Final',
    revealFirst: 'At the playoffs',
    revealTitle: 'At the Final',
    revealed: (at: 'wildcard' | 'superbowl') => `Picks revealed ${at === 'wildcard' ? 'at the playoffs' : 'at the Final'}`,
    revealFirstHelp: "As soon as picks lock: everyone can follow who's still alive during the playoffs.",
    revealTitleHelp: 'At Game 1 of the Stanley Cup Final: suspense until the very end, bonus points added at that moment.',
    pickChampion: (conf: string) => `Pick an ${conf} champion from the playoff teams.`,
    pickTitle: 'Your Stanley Cup winner must be one of your two conference champions.',
    tiebreak: (min: number, max: number) => `Enter a number of games between ${min} and ${max}.`,
    openBody: (max: number) => `East champion, West champion and Stanley Cup winner: up to ${max} pts. Pick before the playoffs.`,
    nostradamusRule:
      'Called the Stanley Cup winner in the end-of-season bonus, before the playoffs even started. If several got it, whoever is closest to the number of games in the Final wins.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Called the ${team} as Cup winners before the playoffs · in ${total} games (${gap ? `off by ${gap}` : 'spot on!'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp:
    'In each conference, 8 teams make the playoffs: the top 3 of each division and the 2 best of the rest (wild cards). A win is worth 2 points, an overtime or shootout loss 1 point.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Week ${week}` : `W${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean, shootout = false): string => (shootout ? 'Final/SO' : overtime ? 'Final/OT' : 'Final'),
    postponed: 'Postponed',
    halftime: 'Intermission',
    endOfPeriod: (period: number) => `End of ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },
  bodyParts: nfl.bodyParts,
  defaultProvider: 'Sportsbooks',
  down: (text: string) => text,
  play: (type: string): string | null => type || null,
  /** "Josh Doan Goal (5) Snap Shot, assists: Ryan McLeod (5), Jason Zucker (2)" → "Josh Doan (5), assists: Ryan McLeod, Jason Zucker" */
  scoringPlay: (text: string) => {
    const m = /^(.+?) Goal(?: \((\d+)\))?[^,]*(?:, assists: (.+))?$/.exec(text.trim());
    if (!m) return text.trim();
    const [, who, n, assists] = m;
    const helpers = (assists ?? '').split(',').map((a) => a.replace(/\s*\(\d+\)/, '').trim()).filter(Boolean);
    return `${who}${n ? ` (${n})` : ''}${helpers.length ? `, assists: ${helpers.join(', ')}` : ''}`;
  },
  /** Kind of goal (ESPN strength). */
  scoreKinds: { 'even-strength': 'Goal', 'power-play': 'Power-play goal', 'short-handed': 'Short-handed goal', 'empty-net': 'Empty-net goal' } as Record<string, string>,
  /** Team stats compared during and after the game. */
  stats: {
    shotsTotal: 'Shots',
    powerPlayGoals: 'Power-play goals',
    faceoffPercent: 'Faceoffs won',
    hits: 'Hits',
    blockedShots: 'Blocked shots',
    takeaways: 'Takeaways',
    giveaways: 'Giveaways',
    penaltyMinutes: 'Penalty minutes'
  } as Record<string, string>,
  penalties: (count: string) => count,
  possession: (clock: string) => clock,

  /** Game leaders, by category. */
  leaderCategories: { goals: 'Goals', assists: 'Assists', points: 'Points' } as Record<string, string>,
  /** "2" → "2 G", "1 A", "3 PTS" (as on ESPN) */
  leaderLine: (line: string, category?: string) =>
    category === 'goals' ? `${line} G` : category === 'assists' ? `${line} A` : category === 'points' ? `${line} PTS` : line,
  /** Conferences and divisions. */
  directions: {
    East: 'East',
    West: 'West',
    'Atlantic Division': 'Atlantic',
    'Metropolitan Division': 'Metropolitan',
    'Central Division': 'Central',
    'Pacific Division': 'Pacific'
  } as Record<string, string>,
  /** "21-9-3, 45 PTS" → "21-9-3 · 45 pts" (wins, losses, overtime losses; points). */
  record: (overall: string) => overall.replace(/, (\d+) PTS$/, ' · $1 pts'),
  /** Current streak: "W3". */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${kind}${n}`
} satisfies LeagueMessages;
