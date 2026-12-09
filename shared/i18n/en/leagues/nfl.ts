/**
 * NFL texts: week and playoff round names, game clock, and texts derived from ESPN data (in English):
 * game status, injuries, plays, stats, standings. Each function receives ESPN's raw data and returns the sentence in the language.
 */
import type { LeagueMessages } from '../../index';

const yards = (n: unknown) => {
  const v = Math.abs(Number(n) || 0);
  return `${v} yard${v === 1 ? '' : 's'}`;
};

/** Quarter: "Q3", overtime "OT". */
const quarter = (period: number) => (period > 4 ? 'OT' : `Q${period}`);

const PLAYOFF_WEEKS: Record<number, { short: string; long: string }> = {
  19: { short: 'Wild Card', long: 'Wild Card' },
  20: { short: 'Div.', long: 'Divisional Round' },
  21: { short: 'Conf.', long: 'Conference Championships' },
  22: { short: 'Super Bowl', long: 'Super Bowl' }
};

export const nfl = {
  /** Match screen: title of the list of scores (touchdowns, goals…). */
  scoringTitle: 'Scoring summary',
  /** End-of-season bonus: the league's own words (conferences, title game, first playoff round). */
  bonus: {
    /** "AFC champion"; `conf` is the conference's name. */
    champion: (conf: string) => `${conf} champion`,
    titleWinner: 'Super Bowl winner',
    /** Short label of the title pick, in a pick's line: "SB: Chiefs". */
    titleShort: 'SB',
    titleGame: 'Super Bowl',
    /** Rules: when picks are revealed (at the Super Bowl or the Wild Card), and the tiebreaker. */
    rules: (revealAtTitle: boolean) =>
      `Picks stay secret until ${revealAtTitle ? 'Super Bowl kickoff' : 'the first Wild Card game'}${
        revealAtTitle ? ' (you can change them until the Wild Card)' : ''
      }. If there's a tie in the final standings, whoever is closest to the total points scored in the Super Bowl wins it.`,
    waitingText: "Picks open at the end of the regular season, once all 14 playoff teams are set. You'll get a notification.",
    totalLabel: 'Super Bowl total points',
    totalHelp: 'Both teams combined. Only used to break ties.',
    totalPlaceholder: 'e.g. 47',
    /** "Chiefs · 47 total pts" */
    titleResult: (team: string, total: number | null) => `${team} · ${total} total pts`,
    /** After the chosen winner: " · 47 pts" */
    pickTotal: (total: number) => ` · ${total} pts`,
    /** Before the reveal; `at` = kickoff day and time if known. */
    lockedText: (at: { day: string; time: string } | null) =>
      `The crew's picks will be revealed at Super Bowl kickoff${at ? `, ${at.day} at ${at.time}` : ''}. Bonus points will hit the standings at that moment.`,
    lockedShort: 'Picks locked · revealed at Super Bowl kickoff',
    /** Admin: when picks are revealed. */
    revealFirst: 'At the Wild Card',
    revealTitle: 'At the Super Bowl',
    revealed: (at: 'wildcard' | 'superbowl') => `Picks revealed ${at === 'wildcard' ? 'at the Wild Card' : 'at the Super Bowl'}`,
    revealFirstHelp: "As soon as picks lock: everyone can follow who's still alive during the playoffs.",
    revealTitleHelp: 'At Super Bowl kickoff: suspense until the very end, bonus points added at that moment.',
    /** Refused picks. */
    pickChampion: (conf: string) => `Pick an ${conf} champion from the playoff teams.`,
    pickTitle: 'Your Super Bowl winner must be one of your two champions.',
    tiebreak: (min: number, max: number) => `Enter a point total between ${min} and ${max}.`,
    /** Notification when picks open. */
    openBody: (max: number) => `AFC champion, NFC champion and Super Bowl winner: up to ${max} pts. Pick before the Wild Card.`,
    /** "Nostradamus" trophy. gap = distance from the actual Super Bowl total points (0 = spot on). */
    nostradamusRule:
      'Called the Super Bowl winner in the end-of-season bonus, before the Wild Card even started. If several got it, whoever is closest to the Super Bowl total points wins.',
    nostradamusDetail: (team: string, total: number, gap: number) =>
      `Called the ${team} as champs before the Wild Card · ${total} total pts (${gap ? `off by ${gap}` : 'spot on!'})`
  },
  /** Standings: how the playoff field is made. */
  raceHelp:
    'In each conference, 7 teams make the playoffs: the 4 division winners (seeds 1 to 4) and the 3 best of the rest (wild cards). The 1 seed gets a first-round bye.',

  /** App weeks: 1 to 18 = regular season, then 19 Wild Card, 20 Div., 21 Conf., 22 Super Bowl. */
  weekLabel: (week: number, long = false) => {
    const w = PLAYOFF_WEEKS[week];
    if (w) return long ? w.long : w.short;
    return long ? `Week ${week}` : `W${week}`;
  },

  /** Quarter: "Q1"… then "OT". */
  period: (p: number) => (p > 4 ? 'OT' : `Q${p}`),

  /** Status line under the score, stored with the game. */
  detail: {
    final: (overtime: boolean, _shootout = false): string => (overtime ? 'Final/OT' : 'Final'),
    postponed: 'Postponed',
    halftime: 'Halftime',
    endOfPeriod: (period: number) => `End of ${quarter(period)}`,
    running: (period: number, clock: string | null) => (clock ? `${quarter(period)} · ${clock}` : quarter(period))
  },

  /** Body part of an injury (ESPN's text as is if unknown). */
  bodyParts: {
    knee: 'knee', ankle: 'ankle', hamstring: 'hamstring', concussion: 'concussion', shoulder: 'shoulder', groin: 'groin',
    calf: 'calf', back: 'back', foot: 'foot', hip: 'hip', quadriceps: 'quad', ribs: 'ribs', thumb: 'thumb',
    hand: 'hand', wrist: 'wrist', elbow: 'elbow', neck: 'neck', chest: 'chest', illness: 'illness', toe: 'toe',
    achilles: 'Achilles', pectoral: 'pec', abdomen: 'abdomen', oblique: 'oblique', 'lower leg': 'lower leg',
    'lower back': 'lower back', heel: 'heel', finger: 'finger', head: 'head', face: 'face', eye: 'eye', arm: 'arm',
    forearm: 'forearm', biceps: 'biceps', triceps: 'triceps', thigh: 'thigh', shin: 'shin', personal: 'personal',
    rest: 'rest', 'not injury related': 'not injury related', jaw: 'jaw', nose: 'nose', glute: 'glute', leg: 'leg'
  } as Record<string, string>,

  /** Bookmaker when ESPN doesn't name one. */
  defaultProvider: 'Sportsbooks',

  /** "3rd & 7 at GB 35" → "3rd & 7 · GB 35" */
  down: (text: string) => text.replace(' at ', ' · '),

  /** Last play, based on its ESPN type (the type as is if unknown). */
  play: (type: string, yardage: number): string | null => {
    switch (type) {
      case 'Rush':
        return yardage < 0 ? `Run for a loss of ${yards(yardage)}` : `Run for ${yards(yardage)}`;
      case 'Pass Reception':
        return `Pass complete for ${yards(yardage)}`;
      case 'Pass Incompletion':
        return 'Incomplete pass';
      case 'Sack':
        return `Sacked for a loss of ${yards(yardage)}`;
      case 'Punt':
        return 'Punt';
      case 'Penalty':
        return 'Penalty';
      case 'Kickoff':
        return 'Kickoff';
      case 'Timeout':
      case 'Official Timeout':
        return 'Timeout';
      case 'Passing Touchdown':
        return 'Touchdown pass!';
      case 'Rushing Touchdown':
        return 'Rushing touchdown!';
      case 'Field Goal Good':
        return 'Field goal is good';
      case 'Field Goal Missed':
      case 'Blocked Field Goal':
        return 'Field goal no good';
      case 'Pass Interception Return':
      case 'Interception Return Touchdown':
        return 'Interception!';
      case 'Fumble Recovery (Opponent)':
      case 'Fumble Return Touchdown':
        return 'Fumble, turnover!';
      case 'Fumble Recovery (Own)':
        return 'Fumble, recovered';
      case 'Two-minute warning':
        return 'Two-minute warning';
      case 'End Period':
        return 'End of quarter';
      case 'End of Half':
        return 'Halftime';
      case 'Safety':
        return 'Safety!';
      default:
        return type || null;
    }
  },

  /** "Tucker Kraft 12 Yd pass from Jordan Love (Trey Smack Kick)" → "Jordan Love 12-yard pass to Tucker Kraft". */
  scoringPlay: (text: string) => {
    const m = /^(.+?) (\d+) Yd (.+?)\s*(?:\((.*)\))?\s*$/i.exec(text.trim());
    if (!m) return text.trim();
    const [, who, n, how] = m;
    const dist = `${Math.abs(Number(n) || 0)}-yard`;
    const from = /pass from (.+)/i.exec(how);
    if (from) return `${from[1]} ${dist} pass to ${who}`;
    if (/^rush/i.test(how)) return `${who} ${dist} run`;
    if (/field goal/i.test(how)) return `${who} ${dist} field goal`;
    if (/interception/i.test(how)) return `${who} ${dist} interception return`;
    if (/fumble/i.test(how)) return `${who} ${dist} fumble return`;
    if (/punt/i.test(how)) return `${who} ${dist} punt return`;
    if (/kickoff/i.test(how)) return `${who} ${dist} kickoff return`;
    return `${who}, ${yards(n)}`;
  },

  /** Type of score (ESPN abbreviation). */
  scoreKinds: { TD: 'Touchdown', FG: 'Field goal', SF: 'Safety', S: 'Safety', XP: 'Extra point', '2PT': 'Two-point conversion' } as Record<string, string>,

  /** Team stats compared during and after the game. */
  stats: {
    totalYards: 'Total yards',
    netPassingYards: 'Passing',
    rushingYards: 'Rushing',
    firstDowns: 'First downs',
    thirdDownEff: '3rd down conversions',
    redZoneAttempts: 'Red zone (TDs / trips)',
    turnovers: 'Turnovers',
    sacksYardsLost: 'Sacks taken',
    totalPenaltiesYards: 'Penalties',
    possessionTime: 'Time of possession'
  } as Record<string, string>,
  /** "8 (65 yds)": number of penalties and yards lost. */
  penalties: (count: string, yards: string) => `${count} (${yards} yds)`,
  /** "32:15" stays "32:15" */
  possession: (clock: string) => clock,

  /** Game leaders, by category. */
  leaderCategories: { passingYards: 'Passing', rushingYards: 'Rushing', receivingYards: 'Receiving' } as Record<string, string>,
  /** "18/25, 245 YDS" → "18/25, 245 yds"; "12 CAR" → "12 carries"; "6 REC" → "6 rec" */
  leaderLine: (line: string, _category?: string) =>
    line
      .replace(/(\d+) YDS/g, '$1 yds')
      .replace(/(\d+) CAR\b/g, '$1 carries')
      .replace(/(\d+) REC\b/g, '$1 rec'),

  /** Divisions: "AFC East" stays "AFC East". */
  directions: { East: 'East', North: 'North', South: 'South', West: 'West' } as Record<string, string>,
  /** Season record in the standings, as ESPN gives it. */
  record: (overall: string) => overall,
  /** Current streak: "W3". */
  streak: (kind: 'W' | 'L' | 'T', n: string) => `${kind}${n}`
} satisfies LeagueMessages;
