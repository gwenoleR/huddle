/** Team page and league standings. */
import { common } from './common';

export const team = {
  /** « 1er AFC Est · 3e tête de série », « 3e NFC Nord · hors playoffs (11e) », « 4e AFC Est · éliminé ». */
  standing: (divRank: number, division: string, seed: number | null, eliminated: boolean, playoffTeams: number, playInTeams = 0) => {
    const div = `${common.ordinal(divRank)} ${division}`;
    if (eliminated) return `${div} · éliminé`;
    if (!seed) return div;
    if (seed > playoffTeams && seed <= playoffTeams + playInTeams) return `${div} · play-in (${seed}e)`;
    return seed <= playoffTeams ? `${div} · ${common.ordinalFem(seed)} tête de série` : `${div} · hors playoffs (${seed}e)`;
  },

  /** Team page. */
  bandTitle: (team: string) => `La bande et les ${team}`,
  noBandPicks: 'Personne n’a encore eu de prono terminé sur un de leurs matchs.',
  withThem: (n: number) => `Avec eux ${n}×`,
  against: (n: number) => `Contre ${n}×`,
  good: (n: number) => `${n} bon${n > 1 ? 's' : ''}`,
  schedule: 'Calendrier',
  bye: 'Semaine de repos',
  /** Before the opponent: at home « vs », away « @ ». */
  vs: 'vs',
  at: '@',
  live: (score: string | null) => (score ? `En direct ${score}` : 'En direct'),
  close: 'Fermer',

  /** League standings. */
  standingsEyebrow: (season: number | string, league: string) => `Saison ${season} · ${league}`,
  standingsTitle: 'Classement',
  race: 'Course aux playoffs',
  divisions: 'Divisions',
  playoffLine: 'Ligne des playoffs',
  /** NBA: below it, no play-in either. */
  playInLine: 'Ligne du play-in',
  playIn: 'Play-in',
  divisionWinner: (division: string) => `${common.ordinal(1)} ${division}`,
  wildCard: 'Wild card',
  clinched: 'qualifié',
  eliminated: 'éliminé',
  colRecord: 'Bilan',
  colStreak: 'Série',
  colDiff: 'Diff.',
  /** Under the name, divisions view: « Tête de série 3 » if in the playoffs, otherwise « 11e AFC ». */
  seed: (seed: number | null, conference: string, zone: 'playoffs' | 'playIn' | 'out') =>
    zone === 'playoffs' ? `Tête de série ${seed}` : zone === 'playIn' ? `Play-in · ${seed}e` : `${seed ?? '–'}e ${conference}`,
  divisionsHelp: 'Série : victoires (V) ou défaites (D) d’affilée. Diff. : points marqués moins points encaissés.'
};
