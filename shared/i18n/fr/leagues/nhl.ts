/**
 * NHL texts: weeks, game clock, and texts derived from ESPN data (in English): game status, goals,
 * stats, leaders, standings. Same keys as the NFL ones (LeagueMessages); football-only ones
 * (downs, plays) are kept neutral, the NHL screens don't show them.
 */
import type { LeagueMessages } from '../../index';
import { nfl } from './nfl';

/** Period: « 1re pér. », « 2e pér. », « 3e pér. », then « Prol. » (« Prol. 2 »… in the playoffs). */
const quarter = (p: number) => (p <= 3 ? `${p === 1 ? '1re' : `${p}e`} pér.` : p === 4 ? 'Prol.' : `Prol. ${p - 3}`);

export const nhl = {
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Les buts',
  /** End-of-season bonus: conference champions and Stanley Cup winner; tiebreaker = number of games in the Final. */
  bonus: {
    /** « Champion de l’Est »; `conf` is the conference's name (Est, Ouest). */
    champion: (conf: string) => `Champion de l’${conf}`,
    titleWinner: 'Vainqueur de la Coupe Stanley',
    titleShort: 'Coupe',
    titleGame: 'Finale de la Coupe Stanley',
    rules: (revealAtTitle: boolean) =>
      `Les choix restent secrets jusqu’au ${revealAtTitle ? 'premier match de la finale de la Coupe Stanley' : 'premier match des playoffs'}${
        revealAtTitle ? ' (on peut les changer jusqu’aux playoffs)' : ''
      }. En cas d’égalité au classement final, le plus proche du nombre de matchs de la finale passe devant.`,
    waitingText: 'Les choix s’ouvrent à la fin de la saison régulière, dès que les 16 qualifiés sont connus. Tu recevras une notification.',
    totalLabel: 'Nombre de matchs de la finale',
    totalHelp: 'De 4 (victoire 4-0) à 7. Sert seulement à départager les égalités.',
    totalPlaceholder: 'ex. 6',
    /** « Hurricanes en 6 matchs » */
    titleResult: (team: string, total: number | null) => (total ? `${team} en ${total} matchs` : team),
    pickTotal: (total: number) => ` · en ${total}`,
    lockedText: (at: { day: string; time: string } | null) =>
      `Les choix de la bande seront révélés au premier match de la finale de la Coupe Stanley${at ? `, le ${at.day} à ${at.time}` : ''}. Les points bonus arriveront au classement à ce moment-là.`,
    lockedShort: 'Choix verrouillés · révélés au premier match de la finale',
    revealFirst: 'Aux playoffs',
    revealTitle: 'À la finale',
    revealed: (at: 'wildcard' | 'superbowl') => `Choix révélés ${at === 'wildcard' ? 'aux playoffs' : 'à la finale'}`,
    revealFirstHelp: 'Dès la clôture des choix : on suit qui est encore en course pendant les playoffs.',
    revealTitleHelp: 'Au premier match de la finale de la Coupe Stanley : suspense jusqu’au bout, points bonus ajoutés à ce moment-là.',
    pickChampion: (conf: string) => `Choisis un champion de l’${conf} parmi les qualifiés.`,
    pickTitle: 'Le vainqueur de la Coupe Stanley doit être un de tes deux champions de conférence.',
    tiebreak: (min: number, max: number) => `Donne un nombre de matchs entre ${min} et ${max}.`,
    openBody: (max: number) => `Champion de l’Est, de l’Ouest et vainqueur de la Coupe Stanley : jusqu'à ${max} pts. À choisir avant les playoffs.`,
    nostradamusRule:
      'Avoir annoncé le vainqueur de la Coupe Stanley dans le bonus de fin de saison, avant même les playoffs. Si plusieurs l’ont trouvé, le plus proche du nombre de matchs de la finale l’emporte.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Les ${team} vainqueurs de la Coupe, annoncés avant les playoffs · en ${total} matchs (${gap ? `écart ${gap}` : 'pile poil !'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp:
    'Par conférence, 8 équipes vont en playoffs : les 3 premières de chaque division et les 2 meilleures autres (wild cards). Une victoire vaut 2 points, une défaite en prolongation ou aux tirs au but 1 point.',
  /** Weeks run from Monday to Sunday (US dates), from the week of the first game of the season. */
  weekLabel: (week: number, long = false) => (long ? `Semaine ${week}` : `S${week}`),
  period: quarter,

  detail: {
    final: (overtime: boolean, shootout = false): string => (shootout ? 'Terminé · t.a.b.' : overtime ? 'Terminé · prol.' : 'Terminé'),
    postponed: 'Reporté',
    halftime: 'Pause',
    endOfPeriod: (period: number) => `Fin ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },
  bodyParts: nfl.bodyParts,
  defaultProvider: 'Bookmakers',
  down: (text: string) => text,
  play: (type: string): string | null => type || null,
  /** « Josh Doan Goal (5) Snap Shot, assists: Ryan McLeod (5), Jason Zucker (2) » → « Josh Doan (5e), passes : Ryan McLeod, Jason Zucker » */
  scoringPlay: (text: string) => {
    const m = /^(.+?) Goal(?: \((\d+)\))?[^,]*(?:, assists: (.+))?$/.exec(text.trim());
    if (!m) return text.trim();
    const [, who, n, assists] = m;
    const helpers = (assists ?? '').split(',').map((a) => a.replace(/\s*\(\d+\)/, '').trim()).filter(Boolean);
    return `${who}${n ? ` (${n}e)` : ''}${helpers.length ? `, passes : ${helpers.join(', ')}` : ''}`;
  },
  /** Kind of goal (ESPN strength). */
  scoreKinds: { 'even-strength': 'But', 'power-play': 'But en supériorité', 'short-handed': 'But en infériorité', 'empty-net': 'But dans le filet vide' } as Record<string, string>,
  /** Team stats compared during and after the game. */
  stats: {
    shotsTotal: 'Tirs',
    powerPlayGoals: 'Buts en supériorité',
    faceoffPercent: 'Mises en jeu gagnées',
    hits: 'Mises en échec',
    blockedShots: 'Tirs bloqués',
    takeaways: 'Récupérations',
    giveaways: 'Pertes de palet',
    penaltyMinutes: 'Minutes de pénalité'
  } as Record<string, string>,
  penalties: (count: string) => count,
  possession: (clock: string) => clock,

  /** Game leaders, by category. */
  leaderCategories: { goals: 'Buts', assists: 'Passes', points: 'Points' } as Record<string, string>,
  /** « 2 » → « 2 buts », « 1 passe », « 3 pts » */
  leaderLine: (line: string, category?: string) => {
    const n = Number(line);
    return category === 'goals' ? `${line} but${n > 1 ? 's' : ''}` : category === 'assists' ? `${line} passe${n > 1 ? 's' : ''}` : category === 'points' ? `${line} pt${n > 1 ? 's' : ''}` : line;
  },
  /** Conferences and divisions. */
  directions: {
    East: 'Est',
    West: 'Ouest',
    'Atlantic Division': 'Atlantique',
    'Metropolitan Division': 'Métropolitaine',
    'Central Division': 'Centrale',
    'Pacific Division': 'Pacifique'
  } as Record<string, string>,
  /** « 21-9-3, 45 PTS » → « 21-9-3 · 45 pts » (wins, losses, overtime losses; points). */
  record: (overall: string) => overall.replace(/, (\d+) PTS$/, ' · $1 pts'),
  /** Current streak: « W3 » → « 3 V ». */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${n} ${kind === 'W' ? 'V' : 'D'}`
} satisfies LeagueMessages;
