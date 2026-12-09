/**
 * NFL texts: week and playoff round names, game clock, and texts derived from ESPN data (in English):
 * game status, injuries, plays, stats, standings. Each function receives ESPN's raw data and returns the sentence in the language.
 */

const yards = (n: unknown) => {
  const v = Math.abs(Number(n) || 0);
  return `${v} yard${v > 1 ? 's' : ''}`;
};

/** Quarter: « Q3 », overtime « Prol. ». */
const quarter = (period: number) => (period > 4 ? 'Prol.' : `Q${period}`);

const PLAYOFF_WEEKS: Record<number, { short: string; long: string }> = {
  19: { short: 'Wild Card', long: 'Wild Card' },
  20: { short: 'Div.', long: 'Tour de division' },
  21: { short: 'Conf.', long: 'Finales de conférence' },
  22: { short: 'Super Bowl', long: 'Super Bowl' }
};

export const nfl = {
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Les points marqués',
  /** End-of-season bonus: the league's own words (conferences, title game, first playoff round). */
  bonus: {
    /** « Champion AFC »; `conf` is the conference's name. */
    champion: (conf: string) => `Champion ${conf}`,
    titleWinner: 'Vainqueur du Super Bowl',
    /** Short label of the title pick, in a pick's line: « SB : Chiefs ». */
    titleShort: 'SB',
    titleGame: 'Super Bowl',
    /** Rules: when picks are revealed (at the Super Bowl or the Wild Card), and the tiebreaker. */
    rules: (revealAtTitle: boolean) =>
      `Les choix restent secrets jusqu’au ${revealAtTitle ? 'coup d’envoi du Super Bowl' : 'premier match de Wild Card'}${
        revealAtTitle ? ' (on peut les changer jusqu’à la Wild Card)' : ''
      }. En cas d’égalité au classement final, le plus proche du total de points marqués au Super Bowl passe devant.`,
    waitingText: 'Les choix s’ouvrent à la fin de la saison régulière, dès que les 14 qualifiés sont connus. Tu recevras une notification.',
    totalLabel: 'Total de points au Super Bowl',
    totalHelp: 'Les deux équipes additionnées. Sert seulement à départager les égalités.',
    totalPlaceholder: 'ex. 47',
    /** « Chiefs · 47 pts au total » */
    titleResult: (team: string, total: number | null) => `${team} · ${total} pts au total`,
    /** After the chosen winner: « · 47 pts » */
    pickTotal: (total: number) => ` · ${total} pts`,
    /** Before the reveal; `at` = kickoff day and time if known. */
    lockedText: (at: { day: string; time: string } | null) =>
      `Les choix de la bande seront révélés au coup d’envoi du Super Bowl${at ? `, le ${at.day} à ${at.time}` : ''}. Les points bonus arriveront au classement à ce moment-là.`,
    lockedShort: 'Choix verrouillés · révélés au coup d’envoi du Super Bowl',
    /** Admin: when picks are revealed. */
    revealFirst: 'À la Wild Card',
    revealTitle: 'Au Super Bowl',
    revealed: (at: 'wildcard' | 'superbowl') => `Choix révélés ${at === 'wildcard' ? 'à la Wild Card' : 'au Super Bowl'}`,
    revealFirstHelp: 'Dès la clôture des choix : on suit qui est encore en course pendant les playoffs.',
    revealTitleHelp: 'Au coup d’envoi du Super Bowl : suspense jusqu’au bout, points bonus ajoutés à ce moment-là.',
    /** Refused picks. */
    pickChampion: (conf: string) => `Choisis un champion ${conf} parmi les qualifiés.`,
    pickTitle: 'Le vainqueur du Super Bowl doit être un de tes deux champions.',
    tiebreak: (min: number, max: number) => `Donne un total de points entre ${min} et ${max}.`,
    /** Notification when picks open. */
    openBody: (max: number) => `Champion AFC, champion NFC et vainqueur du Super Bowl : jusqu'à ${max} pts. À choisir avant la Wild Card.`,
    /** « Nostradamus » trophy. gap = distance from the actual Super Bowl total points (0 = spot on). */
    nostradamusRule:
      'Avoir annoncé le vainqueur du Super Bowl dans le bonus de fin de saison, avant même la Wild Card. Si plusieurs l’ont trouvé, le plus proche du total de points du Super Bowl l’emporte.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Les ${team} champions, annoncés avant la Wild Card · ${total} pts au total (${gap ? `écart ${gap}` : 'pile poil !'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp:
    'Par conférence, 7 équipes vont en playoffs : les 4 vainqueurs de division (têtes de série 1 à 4) et les 3 meilleures autres (wild cards). La tête de série 1 est exemptée du premier tour.',

  /** App weeks: 1 to 18 = regular season, then 19 Wild Card, 20 Div., 21 Conf., 22 Super Bowl. */
  weekLabel: (week: number, long = false) => {
    const w = PLAYOFF_WEEKS[week];
    if (w) return long ? w.long : w.short;
    return long ? `Semaine ${week}` : `S${week}`;
  },

  /** Quarter: « Q1 »… then « Prol. ». */
  period: (p: number) => (p > 4 ? 'Prol.' : `Q${p}`),

  /** Status line under the score, stored with the game. */
  detail: {
    final: (overtime: boolean, _shootout = false): string => (overtime ? 'Terminé · prol.' : 'Terminé'),
    postponed: 'Reporté',
    halftime: 'Mi-temps',
    endOfPeriod: (period: number) => `Fin ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },

  /** Body part of an injury (ESPN's text as is if unknown). */
  bodyParts: {
    knee: 'genou', ankle: 'cheville', hamstring: 'ischios', concussion: 'commotion', shoulder: 'épaule', groin: 'aine',
    calf: 'mollet', back: 'dos', foot: 'pied', hip: 'hanche', quadriceps: 'quadriceps', ribs: 'côtes', thumb: 'pouce',
    hand: 'main', wrist: 'poignet', elbow: 'coude', neck: 'cou', chest: 'poitrine', illness: 'malade', toe: 'orteil',
    achilles: 'tendon d’Achille', pectoral: 'pectoral', abdomen: 'abdomen', oblique: 'oblique', 'lower leg': 'jambe',
    'lower back': 'bas du dos', heel: 'talon', finger: 'doigt', head: 'tête', face: 'visage', eye: 'œil', arm: 'bras',
    forearm: 'avant-bras', biceps: 'biceps', triceps: 'triceps', thigh: 'cuisse', shin: 'tibia', personal: 'raisons perso',
    rest: 'repos', 'not injury related': 'hors blessure', jaw: 'mâchoire', nose: 'nez', glute: 'fessier', leg: 'jambe'
  } as Record<string, string>,

  /** Bookmaker when ESPN doesn't name one. */
  defaultProvider: 'Bookmakers',

  /** « 3rd & 7 at GB 35 » → « 3e et 7 · GB 35 » */
  down: (text: string) =>
    text
      .replace(/^1st/, '1re')
      .replace(/^(\d)(nd|rd|th)/, '$1e')
      .replace('& Goal', 'et but')
      .replace('&', 'et')
      .replace(' at ', ' · '),

  /** Last play, based on its ESPN type (the type as is if unknown). */
  play: (type: string, yardage: number): string | null => {
    switch (type) {
      case 'Rush':
        return yardage < 0 ? `Course, perte de ${yards(yardage)}` : `Course de ${yards(yardage)}`;
      case 'Pass Reception':
        return `Passe complétée, ${yards(yardage)}`;
      case 'Pass Incompletion':
        return 'Passe incomplète';
      case 'Sack':
        return `Sack, perte de ${yards(yardage)}`;
      case 'Punt':
        return 'Punt';
      case 'Penalty':
        return 'Pénalité';
      case 'Kickoff':
        return 'Coup d’envoi';
      case 'Timeout':
      case 'Official Timeout':
        return 'Temps mort';
      case 'Passing Touchdown':
        return 'Touchdown sur passe !';
      case 'Rushing Touchdown':
        return 'Touchdown à la course !';
      case 'Field Goal Good':
        return 'Field goal réussi';
      case 'Field Goal Missed':
      case 'Blocked Field Goal':
        return 'Field goal manqué';
      case 'Pass Interception Return':
      case 'Interception Return Touchdown':
        return 'Interception !';
      case 'Fumble Recovery (Opponent)':
      case 'Fumble Return Touchdown':
        return 'Fumble perdu !';
      case 'Fumble Recovery (Own)':
        return 'Fumble, ballon récupéré';
      case 'Two-minute warning':
        return 'Avertissement des 2 minutes';
      case 'End Period':
        return 'Fin du quart-temps';
      case 'End of Half':
        return 'Mi-temps';
      case 'Safety':
        return 'Safety !';
      default:
        return type || null;
    }
  },

  /** « Tucker Kraft 12 Yd pass from Jordan Love (Trey Smack Kick) » → « Passe de Jordan Love pour Tucker Kraft, 12 yards ». */
  scoringPlay: (text: string) => {
    const m = /^(.+?) (\d+) Yd (.+?)\s*(?:\((.*)\))?\s*$/i.exec(text.trim());
    if (!m) return text.trim();
    const [, who, n, how] = m;
    const dist = yards(n);
    const from = /pass from (.+)/i.exec(how);
    if (from) return `Passe de ${from[1]} pour ${who}, ${dist}`;
    if (/^rush/i.test(how)) return `Course de ${who}, ${dist}`;
    if (/field goal/i.test(how)) return `${who}, ${dist}`;
    if (/interception/i.test(how)) return `Retour d’interception de ${who}, ${dist}`;
    if (/fumble/i.test(how)) return `Retour de fumble de ${who}, ${dist}`;
    if (/punt/i.test(how)) return `Retour de punt de ${who}, ${dist}`;
    if (/kickoff/i.test(how)) return `Retour de coup d’envoi de ${who}, ${dist}`;
    return `${who}, ${dist}`;
  },

  /** Type of score (ESPN abbreviation). */
  scoreKinds: { TD: 'Touchdown', FG: 'Field goal', SF: 'Safety', S: 'Safety', XP: 'Transformation', '2PT': '2 points' } as Record<string, string>,

  /** Team stats compared during and after the game. */
  stats: {
    totalYards: 'Yards gagnés',
    netPassingYards: 'À la passe',
    rushingYards: 'À la course',
    firstDowns: 'Premiers downs',
    thirdDownEff: 'Conversions en 3e tentative',
    redZoneAttempts: 'Zone rouge (TD / visites)',
    turnovers: 'Ballons perdus',
    sacksYardsLost: 'Sacks subis',
    totalPenaltiesYards: 'Pénalités',
    possessionTime: 'Possession'
  } as Record<string, string>,
  /** « 8 (65 yds) »: number of penalties and yards lost. */
  penalties: (count: string, yards: string) => `${count} (${yards} yds)`,
  /** « 32:15 » → « 32 min 15 » */
  possession: (clock: string) => clock.replace(':', ' min '),

  /** Game leaders, by category. */
  leaderCategories: { passingYards: 'À la passe', rushingYards: 'À la course', receivingYards: 'À la réception' } as Record<string, string>,
  /** « 18/25, 245 YDS » → « 18/25, 245 yds »; « 12 CAR » → « 12 courses »; « 6 REC » → « 6 réc. » */
  leaderLine: (line: string, _category?: string) =>
    line
      .replace(/(\d+) YDS/g, '$1 yds')
      .replace(/(\d+) CAR\b/g, '$1 courses')
      .replace(/(\d+) REC\b/g, '$1 réc.'),

  /** Divisions : « AFC East » → « AFC Est ». */
  directions: { East: 'Est', North: 'Nord', South: 'Sud', West: 'Ouest' } as Record<string, string>,
  /** Season record in the standings, as ESPN gives it. */
  record: (overall: string) => overall,
  /** Current streak: « W3 » → « 3 V ». */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${n} ${kind === 'W' ? 'V' : kind === 'L' ? 'D' : 'N'}`
};
