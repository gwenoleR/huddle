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
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Les points marqués',
  /** End-of-season bonus: conference champions and NBA champion; tiebreaker = number of games in the Finals. */
  bonus: {
    /** « Champion de l’Est »; `conf` is the conference's name (Est, Ouest). */
    champion: (conf: string) => `Champion de l’${conf}`,
    titleWinner: 'Champion NBA',
    titleShort: 'NBA',
    titleGame: 'Finales NBA',
    rules: (revealAtTitle: boolean) =>
      `Les choix restent secrets jusqu’au ${revealAtTitle ? 'premier match des Finales NBA' : 'premier match du play-in'}${
        revealAtTitle ? ' (on peut les changer jusqu’au play-in)' : ''
      }. En cas d’égalité au classement final, le plus proche du nombre de matchs des Finales passe devant.`,
    waitingText:
      'Les choix s’ouvrent à la fin de la saison régulière : les 10 premiers de chaque conférence, play-in compris. Tu recevras une notification.',
    totalLabel: 'Nombre de matchs des Finales',
    totalHelp: 'De 4 (victoire 4-0) à 7. Sert seulement à départager les égalités.',
    totalPlaceholder: 'ex. 6',
    /** « Knicks en 5 matchs » */
    titleResult: (team: string, total: number | null) => (total ? `${team} en ${total} matchs` : team),
    /** After the chosen winner: « · en 6 » */
    pickTotal: (total: number) => ` · en ${total}`,
    lockedText: (at: { day: string; time: string } | null) =>
      `Les choix de la bande seront révélés au premier match des Finales NBA${at ? `, le ${at.day} à ${at.time}` : ''}. Les points bonus arriveront au classement à ce moment-là.`,
    lockedShort: 'Choix verrouillés · révélés au premier match des Finales',
    revealFirst: 'Au play-in',
    revealTitle: 'Aux Finales',
    revealed: (at: 'wildcard' | 'superbowl') => `Choix révélés ${at === 'wildcard' ? 'au play-in' : 'aux Finales'}`,
    revealFirstHelp: 'Dès la clôture des choix : on suit qui est encore en course pendant les playoffs.',
    revealTitleHelp: 'Au premier match des Finales NBA : suspense jusqu’au bout, points bonus ajoutés à ce moment-là.',
    pickChampion: (conf: string) => `Choisis un champion de l’${conf} parmi les qualifiés.`,
    pickTitle: 'Le champion NBA doit être un de tes deux champions de conférence.',
    tiebreak: (min: number, max: number) => `Donne un nombre de matchs entre ${min} et ${max}.`,
    openBody: (max: number) => `Champion de l’Est, de l’Ouest et champion NBA : jusqu'à ${max} pts. À choisir avant le play-in.`,
    nostradamusRule:
      'Avoir annoncé le champion NBA dans le bonus de fin de saison, avant même le play-in. Si plusieurs l’ont trouvé, le plus proche du nombre de matchs des Finales l’emporte.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Les ${team} champions, annoncés avant le play-in · en ${total} matchs (${gap ? `écart ${gap}` : 'pile poil !'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp:
    'Par conférence, les 6 premiers vont directement en playoffs. Du 7e au 10e, ils passent par le play-in, qui donne les 2 dernières places.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Semaine ${week}` : `S${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean, _shootout = false): string => (overtime ? 'Terminé · prol.' : 'Terminé'),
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
  /** Season record in the standings, as ESPN gives it. */
  record: (overall: string) => overall,
  /** Current streak: « W3 » → « 3 V ». */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${n} ${kind === 'W' ? 'V' : 'D'}`
} satisfies LeagueMessages;
