/** End-of-season bonus (players' screen). */
import { common } from './common';

export const bonus = {
  /** « Playoffs · jusqu’à 6 pts à gagner » */
  eyebrow: (max: number) => `Playoffs · jusqu’à ${common.points(max)} à gagner`,
  title: 'Bonus de fin de saison',
  off: 'Le bonus est désactivé pour cette saison.',

  points: (n: number) => common.points(n),

  waitingTitle: 'Pas encore ouvert',

  /** « À choisir avant le dim. 11 janv. à 19:00 » */
  lockAt: (day: string, time: string) => `À choisir avant le ${day} à ${time}`,
  alreadySaved: ' · Tes choix sont enregistrés, tu peux encore les changer',
  /** « Tête de série 3 » */
  seed: (seed: number) => `Tête de série ${seed}`,
  /** NBA: a team still to go through the play-in. */
  playIn: (seed: number) => `Play-in · ${seed}e`,
  pickChampionsFirst: 'Choisis d’abord tes deux champions.',
  submit: (update: boolean): string => (update ? 'Mettre à jour mes choix' : 'Valider mes choix'),
  saved: 'Choix enregistrés. Secret jusqu’au coup d’envoi !',

  resultsTitle: 'Les résultats',
  pending: 'à venir',

  lockedTitle: 'Choix verrouillés 🔒',

  playersTitle: 'Les choix de la bande',
  you: 'Toi',
  noPick: 'Pas de choix fait à temps.',
  /** A pick's line: « AFC : Chiefs », « SB : Chiefs » */
  pickLine: (label: string, team: string) => `${label} : ${team}`,
  /** Distance from the actual total: « (écart 5) » */
  pickGap: (gap: number) => ` (écart ${gap})`,

  chose: 'Ont choisi',
  notChosen: (locked: boolean): string => (locked ? 'Pas de choix' : 'Pas encore'),
  nobody: 'Personne'
};
