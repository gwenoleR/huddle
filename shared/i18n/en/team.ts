/** Team page and league standings. */
import type { Messages } from '../index';
import { common } from './common';

export const team = {
  /** "1st AFC East · 3rd seed", "3rd NFC North · out of the playoffs (11th)", "4th AFC East · eliminated". */
  standing: (divRank: number, division: string, seed: number | null, eliminated: boolean, playoffTeams: number, playInTeams = 0) => {
    const div = `${common.ordinal(divRank)} ${division}`;
    if (eliminated) return `${div} · eliminated`;
    if (!seed) return div;
    if (seed > playoffTeams && seed <= playoffTeams + playInTeams) return `${div} · play-in (${common.ordinal(seed)})`;
    return seed <= playoffTeams ? `${div} · ${common.ordinalFem(seed)} seed` : `${div} · out of the playoffs (${common.ordinal(seed)})`;
  },

  /** Team page. */
  bandTitle: (team: string) => `The crew and the ${team}`,
  noBandPicks: 'Nobody has a finished pick on one of their games yet.',
  withThem: (n: number) => `With them ${n}×`,
  against: (n: number) => `Against ${n}×`,
  good: (n: number) => `${n} correct`,
  schedule: 'Schedule',
  bye: 'Bye week',
  /** Before the opponent: at home "vs", away "@". */
  vs: 'vs',
  at: '@',
  live: (score: string | null) => (score ? `Live ${score}` : 'Live'),
  close: 'Close',

  /** League standings. */
  standingsEyebrow: (season: number | string, league: string) => `${season} season · ${league}`,
  standingsTitle: 'Standings',
  race: 'Playoff race',
  divisions: 'Divisions',
  playoffLine: 'Playoff line',
  /** NBA: below it, no play-in either. */
  playInLine: 'Play-in line',
  playIn: 'Play-in',
  divisionWinner: (division: string) => `${common.ordinal(1)} ${division}`,
  wildCard: 'Wild card',
  clinched: 'clinched',
  eliminated: 'eliminated',
  colRecord: 'Record',
  colStreak: 'Streak',
  colDiff: 'Diff.',
  /** Under the name, divisions view: "Seed 3" if in the playoffs, otherwise "11th AFC". */
  seed: (seed: number | null, conference: string, zone: 'playoffs' | 'playIn' | 'out') =>
    zone === 'playoffs' ? `Seed ${seed}` : zone === 'playIn' ? `Play-in · ${seed ? common.ordinal(seed) : '–'}` : `${seed ? common.ordinal(seed) : '–'} ${conference}`,
  divisionsHelp: 'Streak: consecutive wins (W) or losses (L). Diff.: points scored minus points allowed.'
} satisfies Messages['team'];
