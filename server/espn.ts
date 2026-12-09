/**
 * ESPN API client (unofficial, free, no key).
 * If it ever changes, this is the only file to adapt.
 */
import type { EspnStatsDto, LiveDto, LeagueTeamRow, PreviewDto, PreviewSideDto } from '../shared/api';
import { t } from './config';
import { elapsedAt, gameLength, isPlayoffWeek, type LeagueId } from '../shared/leagues';
import { espnLeague, league } from './league';

export type PreviewSide = PreviewSideDto;
/** The preview as ESPN provides it; the standings position is added by the route. */
export type Preview = Omit<PreviewDto, 'standing'>;
export type LiveInfo = LiveDto;
/** A team in the standings, without its details (added by the route from the database). */
export type StandingTeam = Omit<LeagueTeamRow, 'team'>;
export interface LeagueStandings {
  conferences: { abbr: string; divisions: { name: string; teams: StandingTeam[] }[] }[];
}

/** ESPN's API for the league in use (ESPN_BASE: a fixed address, for tests). */
const base = () => process.env.ESPN_BASE ?? `https://site.api.espn.com/apis/site/v2/sports/${espnLeague.path}`;
const UA = 'huddle/1.0';

// ---------- ESPN calls: counter and pause ----------

/** Timestamp of each call (and of errors) over the last 24 h, for the admin screen. */
const calls: number[] = [];
const failures: number[] = [];
let pausedUntil = 0;
let strikes = 0;
const PAUSE_BASE = 5 * 60_000;
const PAUSE_MAX = 60 * 60_000;

function remember(list: number[], now: number) {
  list.push(now);
  while (list.length && list[0] < now - 24 * 3600_000) list.shift();
}

export function espnStats(now = Date.now()): EspnStatsDto {
  const hour = (list: number[]) => list.filter((at) => at > now - 3600_000).length;
  return {
    lastHour: hour(calls),
    lastDay: calls.filter((at) => at > now - 24 * 3600_000).length,
    errorsLastHour: hour(failures),
    pausedUntil: pausedUntil > now ? pausedUntil : null
  };
}

/** For tests. */
export function resetEspnStats() {
  calls.length = failures.length = 0;
  pausedUntil = strikes = 0;
}

async function getJson(url: string): Promise<any> {
  const now = Date.now();
  if (now < pausedUntil) {
    const min = Math.ceil((pausedUntil - now) / 60_000);
    throw new Error(t.sync.espnPaused(min));
  }
  remember(calls, now);
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15_000) });
  } catch (e: any) {
    remember(failures, now);
    // "fetch failed" alone says nothing: surface the real cause (ENOTFOUND = DNS, ECONNREFUSED, timeout…).
    const cause = e?.cause?.code ?? e?.cause?.message ?? (e?.name === 'TimeoutError' ? t.sync.espnTimeout : e?.message);
    throw new Error(t.sync.espnUnreachable(cause, new URL(url).host));
  }
  if (res.status === 429) {
    // ESPN asks us to slow down: stop for 5 min, then 10, 20… up to 1 h if it keeps happening.
    remember(failures, now);
    pausedUntil = now + Math.min(PAUSE_BASE * 2 ** strikes, PAUSE_MAX);
    strikes++;
    console.warn(`[espn] 429: paused until ${new Date(pausedUntil).toISOString()}`);
    throw new Error(t.sync.espnTooManyCalls);
  }
  if (!res.ok) {
    remember(failures, now);
    throw new Error(t.sync.espnHttpError(res.status, url));
  }
  strikes = 0;
  return res.json();
}

export interface EspnTeam {
  id: string;
  abbr: string;
  name: string;
  displayName: string;
  color: string | null;
  altColor: string | null;
}

export type GameStatus = 'scheduled' | 'live' | 'final' | 'postponed';

export interface EspnGame {
  id: string;
  week: number;
  kickoff: number;
  status: GameStatus;
  detail: string | null;
  awayId: string;
  homeId: string;
  awayScore: number | null;
  homeScore: number | null;
  winner: 'away' | 'home' | 'tie' | null;
  /** Current period of a game in progress or finished (1 to 4, then overtime), null before. */
  period: number | null;
  /** Playoff game (ESPN season type 3, or 5 = NBA play-in; for the NFL, also known from the week). */
  playoff: boolean;
  /** Calendar « days »: a game of the title series (NBA Finals). */
  title?: boolean;
  /** Calendar « days »: the title series is over with this game (NBA Finals won): the season is done. */
  titleDecided?: boolean;
  /** Calendar « days »: what the headline-game selection looks at (records before the game, national TV). */
  awayRecord?: string | null;
  homeRecord?: string | null;
  nationalTv?: boolean;
}

/** A league's own logo (NFL shield…), light or dark background version. */
export function leagueLogoUrl(id: string, dark = false) {
  return `https://a.espncdn.com/i/teamlogos/leagues/500${dark ? '-dark' : ''}/${id}.png`;
}

export function logoUrl(abbr: string, dark = false) {
  return `https://a.espncdn.com/i/teamlogos/${espnLeague.logos}/500${dark ? '-dark' : ''}/scoreboard/${abbr.toLowerCase()}.png`;
}

export async function fetchTeams(): Promise<EspnTeam[]> {
  const d = await getJson(`${base()}/teams`);
  return d.sports[0].leagues[0].teams.map(({ team: t }: any) => ({
    id: String(t.id),
    abbr: t.abbreviation,
    name: t.name ?? t.shortDisplayName,
    displayName: t.displayName,
    color: t.color ?? null,
    altColor: t.alternateColor ?? null
  }));
}


/**
 * Calendar « days »: every regular-season, play-in and playoff game of a month (« 202612 »), week to
 * be set by the caller (0 here). Preseason and exhibition games (All-Star) are left out.
 */
export async function fetchMonth(month: string): Promise<EspnGame[]> {
  const d = await getJson(`${base()}/scoreboard?dates=${month}&limit=1000`);
  return (d.events ?? [])
    .filter((e: any) => [2, 3, 5].includes(Number(e.season?.type)))
    .map((e: any) => {
      const g = parseEvent(e, 0);
      if (!g) return null;
      const c = e.competitions[0];
      const record = (side: string) =>
        (c.competitors.find((x: any) => x.homeAway === side)?.records ?? []).find((r: any) => r.type === 'total' || r.name === 'overall')?.summary ?? null;
      const nationalTv = (c.geoBroadcasts ?? []).some((b: any) => b.market?.type === 'National');
      // The title series (NBA Finals: competition type FINAL) completed with a final game.
      const title = c.type?.abbreviation === 'FINAL';
      const titleDecided = title && g.status === 'final' && c.series?.completed === true;
      return { ...g, awayRecord: record('away'), homeRecord: record('home'), nationalTv, title, titleDecided };
    })
    .filter(Boolean) as EspnGame[];
}

export async function fetchWeek(season: number, appWeek: number): Promise<EspnGame[]> {
  const d = await getJson(`${base()}/scoreboard?${espnLeague.weekQuery(season, appWeek)}`);
  return (d.events ?? []).map((e: any) => parseEvent(e, appWeek)).filter(Boolean) as EspnGame[];
}

/** A game's status line (« Q3 · 4:12 », « Mi-temps », « Terminé »), in the instance's language. */
function gameDetail(status: any, state: GameStatus): string | null {
  const type = status?.type ?? {};
  const period = Number(status?.period ?? 0);
  // « Final/OT », « Final/SO » (NHL shootout).
  if (state === 'final') return t.league.detail.final(period > league.clock.periods || /OT|SO/.test(type.detail ?? ''), /SO/.test(type.detail ?? ''));
  if (state === 'postponed') return t.league.detail.postponed;
  if (state !== 'live') return null;
  if (type.name === 'STATUS_HALFTIME') return t.league.detail.halftime;
  if (type.name === 'STATUS_END_PERIOD') return t.league.detail.endOfPeriod(period);
  return t.league.detail.running(period, status?.displayClock || null);
}

function parseEvent(e: any, week: number): EspnGame | null {
  const c = e.competitions?.[0];
  if (!c) return null;
  const away = c.competitors?.find((x: any) => x.homeAway === 'away');
  const home = c.competitors?.find((x: any) => x.homeAway === 'home');
  if (!away || !home) return null;

  const type = e.status?.type ?? {};
  let status: GameStatus = type.state === 'post' ? 'final' : type.state === 'in' ? 'live' : 'scheduled';
  if (/POSTPONED|CANCELED|SUSPENDED/.test(type.name ?? '')) status = 'postponed';

  const num = (v: unknown) => (v == null || v === '' ? null : Number(v));
  const awayScore = status === 'scheduled' || status === 'postponed' ? null : num(away.score);
  const homeScore = status === 'scheduled' || status === 'postponed' ? null : num(home.score);

  let winner: EspnGame['winner'] = null;
  if (status === 'final') {
    if (away.winner) winner = 'away';
    else if (home.winner) winner = 'home';
    else if (awayScore != null && awayScore === homeScore) winner = 'tie';
  }

  return {
    id: String(e.id),
    week,
    kickoff: Date.parse(e.date),
    status,
    detail: gameDetail(e.status, status),
    awayId: String(away.team.id),
    homeId: String(home.team.id),
    awayScore,
    homeScore,
    winner,
    period: status === 'live' || status === 'final' ? Number(e.status?.period) || null : null,
    playoff: e.season?.type != null ? [3, 5].includes(Number(e.season.type)) : isPlayoffWeek(league, week)
  };
}

// ---------- Preview (match screen) ----------

function injuryPart(type: unknown): string | null {
  if (typeof type !== 'string' || !type) return null;
  const main = type.split(' - ')[0].trim().toLowerCase();
  return t.league.bodyParts[main] ?? type;
}

const STATUS: Record<string, PreviewSide['injuries'][number]['status']> = {
  out: 'out',
  doubtful: 'doubtful',
  questionable: 'questionable',
  // NBA, NHL: day to day = may play or not.
  'day-to-day': 'questionable'
};
const SEVERITY = { out: 0, doubtful: 1, questionable: 2 };
/** Positions that swing a game the most come first, per league. */
const POSITION_ORDER: Record<LeagueId, string[]> = {
  nfl: ['QB', 'RB', 'WR', 'TE', 'OT', 'G', 'C', 'DE', 'DT', 'LB', 'CB', 'S', 'K', 'P'],
  nba: ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C'],
  nhl: ['G', 'C', 'LW', 'RW', 'F', 'D']
};
const posRank = (p: string | null) => {
  const i = POSITION_ORDER[league.id].indexOf(p ?? '');
  return i < 0 ? 99 : i;
};

export async function fetchPreview(gameId: string): Promise<Preview> {
  const d = await getJson(`${base()}/summary?event=${encodeURIComponent(gameId)}`);
  const comp = d.header?.competitions?.[0];
  const competitors: any[] = comp?.competitors ?? [];
  const sideOf = (teamId: unknown) => competitors.find((c) => String(c.id) === String(teamId))?.homeAway as 'away' | 'home' | undefined;

  const side = (homeAway: 'away' | 'home'): PreviewSide => {
    const c = competitors.find((x) => x.homeAway === homeAway);
    const id = String(c?.id ?? '');
    const records: any[] = c?.record ?? [];
    const rec = (type: string) => records.find((r) => r.type === type)?.summary ?? null;

    const last = (d.lastFiveGames ?? []).find((x: any) => String(x.team?.id) === id);
    const form = (last?.events ?? []).map((e: any) => ({
      result: (e.gameResult === 'W' || e.gameResult === 'L' ? e.gameResult : 'T') as 'W' | 'L' | 'T',
      opponent: e.opponent?.abbreviation ?? '?',
      home: e.atVs !== '@',
      score: e.score ?? ''
    }));

    const proj = homeAway === 'home' ? d.predictor?.homeTeam : d.predictor?.awayTeam;
    const winChance = proj?.gameProjection != null && !Number.isNaN(Number(proj.gameProjection)) ? Math.round(Number(proj.gameProjection)) : null;

    const inj = (d.injuries ?? []).find((x: any) => String(x.team?.id) === id)?.injuries ?? [];
    const injuries = inj
      .map((i: any) => ({
        name: i.athlete?.displayName ?? i.athlete?.shortName ?? '?',
        position: i.athlete?.position?.abbreviation ?? null,
        status: STATUS[String(i.status ?? '').toLowerCase()],
        part: injuryPart(i.details?.type)
      }))
      .filter((i: any) => i.status)
      .sort((a: any, b: any) => SEVERITY[a.status as keyof typeof SEVERITY] - SEVERITY[b.status as keyof typeof SEVERITY] || posRank(a.position) - posRank(b.position));
    const injuredReserve = inj.filter((i: any) => /reserve/i.test(String(i.status ?? ''))).length;

    return { record: rec('total'), venueRecord: rec(homeAway === 'home' ? 'home' : 'road'), form, winChance, injuries, injuredReserve };
  };

  let odds: Preview['odds'] = null;
  const pc = d.pickcenter?.[0];
  if (pc) {
    const favId = pc.homeTeamOdds?.favorite ? pc.homeTeamOdds?.teamId : pc.awayTeamOdds?.favorite ? pc.awayTeamOdds?.teamId : null;
    const m = /-(\d+(?:\.\d+)?)/.exec(String(pc.details ?? ''));
    const spread = m ? Number(m[1]) : null;
    odds = { favorite: (favId && sideOf(favId)) || null, spread: spread || null, provider: pc.provider?.name ?? t.league.defaultProvider };
  }

  return { away: side('away'), home: side('home'), odds };
}

// ---------- During the game (match screen) ----------

const toSeconds = (clock: unknown) => {
  const m = /^(\d+):(\d+)/.exec(String(clock ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};

function downText(text: unknown): string | null {
  return typeof text === 'string' && text ? t.league.down(text) : null;
}

function playText(p: any): string | null {
  return t.league.play(String(p?.type?.text ?? ''), Number(p?.statYardage ?? 0));
}

type StatRow = { key: string; lowerIsBetter?: boolean; show?: (v: string) => string; value?: (v: string) => number };

/** Compared stats per league (ESPN boxscore names), in display order; labels are in the league's texts (t.league.stats). */
const STAT_ROWS: Record<LeagueId, StatRow[]> = {
  nfl: [
    { key: 'totalYards' },
    { key: 'netPassingYards' },
    { key: 'rushingYards' },
    { key: 'firstDowns' },
    { key: 'thirdDownEff', show: (v) => v.replace('-', '/'), value: (v) => ratio(v) },
    { key: 'redZoneAttempts', show: (v) => v.replace('-', '/'), value: (v) => ratio(v) },
    { key: 'turnovers', lowerIsBetter: true },
    { key: 'sacksYardsLost', lowerIsBetter: true, show: (v) => v.split('-')[0], value: (v) => Number(v.split('-')[0]) },
    {
      key: 'totalPenaltiesYards',
      lowerIsBetter: true,
      show: (v) => {
        const [n, y] = v.split('-');
        return y ? t.league.penalties(n, y) : n;
      },
      value: (v) => Number(v.split('-')[1] ?? v.split('-')[0])
    },
    { key: 'possessionTime', show: (v) => t.league.possession(v), value: (v) => toSeconds(v) }
  ],
  nba: [
    { key: 'fieldGoalPct', show: (v) => t.match.percent(Number(v)) },
    { key: 'threePointFieldGoalPct', show: (v) => t.match.percent(Number(v)) },
    { key: 'freeThrowPct', show: (v) => t.match.percent(Number(v)) },
    { key: 'totalRebounds' },
    { key: 'assists' },
    { key: 'turnovers', lowerIsBetter: true },
    { key: 'steals' },
    { key: 'blocks' },
    { key: 'pointsInPaint' },
    { key: 'fastBreakPoints' },
    { key: 'largestLead' }
  ],
  nhl: [
    { key: 'shotsTotal' },
    { key: 'powerPlayGoals' },
    { key: 'faceoffPercent', show: (v) => t.match.percent(Math.round(Number(v))) },
    { key: 'hits' },
    { key: 'blockedShots' },
    { key: 'takeaways' },
    { key: 'giveaways', lowerIsBetter: true },
    { key: 'penaltyMinutes', lowerIsBetter: true }
  ]
};

/** Game leaders per league (ESPN categories), in display order; labels in t.league.leaderCategories. */
const LEADER_CATEGORIES: Record<LeagueId, string[]> = {
  nfl: ['passingYards', 'rushingYards', 'receivingYards'],
  nba: ['points', 'rebounds', 'assists'],
  nhl: ['goals', 'assists', 'points']
};
function ratio(v: string) {
  const [a, b] = v.split('-').map(Number);
  return b ? a / b : 0;
}

export async function fetchLive(gameId: string, playoffs: boolean): Promise<LiveInfo> {
  const d = await getJson(`${base()}/summary?event=${encodeURIComponent(gameId)}`);
  const comp = d.header?.competitions?.[0];
  const competitors: any[] = comp?.competitors ?? [];
  const sideOf = (teamId: unknown) => (competitors.find((c) => String(c.id) === String(teamId))?.homeAway as 'away' | 'home' | undefined) ?? null;
  const state = comp?.status?.type?.state;

  // Football plays come by drive; basketball and hockey ones as one list.
  const drives: any[] = [...(d.drives?.previous ?? []), ...(d.drives?.current ? [d.drives.current] : [])];
  const plays: any[] = drives.length ? [] : [...(d.plays ?? [])];
  const seen = new Set<string>();
  for (const dr of drives)
    for (const p of dr.plays ?? [])
      if (!seen.has(String(p.id))) {
        seen.add(String(p.id));
        plays.push(p);
      }
  const byId = new Map(plays.map((p) => [String(p.id), p]));

  let maxPeriod = league.clock.periods;
  const winProb: LiveInfo['winProb'] = [];
  for (const w of d.winprobability ?? []) {
    const p = byId.get(String(w.playId));
    // Timeouts and period ends sometimes carry an outlier value: skip them.
    if (!p || w.homeWinPercentage == null || /timeout|end period|end of half|end of game/i.test(p.type?.text ?? '')) continue;
    const period = Number(p.period?.number ?? 1);
    maxPeriod = Math.max(maxPeriod, period);
    const at = Math.max(elapsedAt(league, period, toSeconds(p.clock?.displayValue), playoffs), winProb.at(-1)?.t ?? 0);
    winProb.push({ t: at, away: Math.round((1 - Number(w.homeWinPercentage)) * 1000) / 10 });
  }

  // Safeguard: an isolated point that jumps more than 25 points from both its neighbours is removed.
  for (let i = winProb.length - 2; i > 0; i--) {
    const [a, b, c] = [winProb[i - 1].away, winProb[i].away, winProb[i + 1].away];
    if (Math.abs(b - a) > 25 && Math.abs(b - c) > 25 && Math.abs(a - c) < 25) winProb.splice(i, 1);
  }

  // Football lists scoring plays apart; hockey marks its goals among the plays (shootout attempts
  // left out: they aren't goals of the game). Basketball has neither: every basket would count.
  const scoringSource: any[] = d.scoringPlays?.length
    ? d.scoringPlays
    : league.id === 'nhl'
      ? plays.filter((p) => p.scoringPlay && p.period?.displayValue !== 'SO')
      : [];
  const scoring = scoringSource.map((s: any) => {
    const abbr = String(s.scoringType?.abbreviation ?? s.type?.abbreviation ?? '');
    const strength = String(s.strength?.abbreviation ?? '');
    const kind = t.league.scoreKinds[strength] ?? t.league.scoreKinds[abbr] ?? s.scoringType?.displayName ?? abbr;
    return {
      side: sideOf(s.team?.id),
      period: Number(s.period?.number ?? 0),
      clock: String(s.clock?.displayValue ?? ''),
      kind,
      text: t.league.scoringPlay(String(s.text ?? '')),
      away: Number(s.awayScore ?? 0),
      home: Number(s.homeScore ?? 0)
    };
  });

  const teamStats = (side: 'away' | 'home') => {
    const box = (d.boxscore?.teams ?? []).find((x: any) => x.homeAway === side || sideOf(x.team?.id) === side);
    return new Map<string, string>((box?.statistics ?? []).map((st: any) => [st.name, String(st.displayValue ?? '')]));
  };
  const sa = teamStats('away');
  const sh = teamStats('home');
  const stats: LiveInfo['stats'] = [];
  for (const r of STAT_ROWS[league.id]) {
    const a = sa.get(r.key);
    const h = sh.get(r.key);
    if (a == null || h == null || a === '' || h === '') continue;
    const val = r.value ?? ((v: string) => Number(v));
    const show = r.show ?? ((v: string) => v);
    stats.push({ label: t.league.stats[r.key], away: show(a), home: show(h), awayValue: val(a) || 0, homeValue: val(h) || 0, lowerIsBetter: !!r.lowerIsBetter });
  }

  const leaderOf = (side: 'away' | 'home', cat: string) => {
    const team = (d.leaders ?? []).find((x: any) => sideOf(x.team?.id) === side);
    const l = team?.leaders?.find((x: any) => x.name === cat)?.leaders?.[0];
    return l ? { name: String(l.athlete?.displayName ?? '?'), line: t.league.leaderLine(String(l.displayValue ?? ''), cat) } : null;
  };
  const leaders = LEADER_CATEGORIES[league.id]
    .map((cat) => ({ category: t.league.leaderCategories[cat], away: leaderOf('away', cat), home: leaderOf('home', cat) }))
    .filter((l) => l.away || l.home);

  let situation: LiveInfo['situation'] = null;
  if (state === 'in' && drives.length) {
    const last = [...plays].reverse().find((p) => p.type?.text && !/timeout|end period|end of half/i.test(p.type.text)) ?? plays.at(-1);
    const end = last?.end ?? {};
    const possession = sideOf(d.drives?.current?.team?.id ?? end.team?.id);
    situation = {
      possession,
      down: downText(end.downDistanceText),
      redZone: Number(end.yardsToEndzone ?? 99) <= 20,
      lastPlay: last ? playText(last) : null,
      lastSide: sideOf(last?.start?.team?.id)
    };
  }

  // Score and status line from the summary header: the game screen shows them before the next sync.
  const live: GameStatus | null = state === 'in' ? 'live' : state === 'post' ? 'final' : null;
  const points = (side: 'away' | 'home') => Number(competitors.find((c) => c.homeAway === side)?.score);
  const score = live && Number.isFinite(points('away')) && Number.isFinite(points('home')) ? { away: points('away'), home: points('home') } : null;
  const detail = live ? gameDetail(comp?.status, live) : null;

  return { score, detail, winProb, length: gameLength(league, maxPeriod, playoffs), scoring, stats, leaders, situation };
}

// ---------- NFL standings ----------

function streakText(v: unknown): string | null {
  const m = /^([WLT])(\d+)$/.exec(String(v ?? ''));
  return m ? t.league.streak(m[1] as 'W' | 'L' | 'T', m[2]) : null;
}

/** A standings entry's numeric stat (value, or its display text), null when missing. */
function statValue(e: any, name: string): number | null {
  const st = e.stats?.find((s: any) => s.name === name || s.type === name);
  const v = Number(st?.value ?? st?.displayValue);
  return st && Number.isFinite(v) ? v : null;
}
const seedOf = (e: any) => statValue(e, 'playoffSeed') || null;

export async function fetchStandings(season: number): Promise<LeagueStandings> {
  const d = await getJson(`${base().replace('/apis/site/v2/', '/apis/v2/')}/standings?season=${espnLeague.season(season)}&level=3`);
  const conferences = (d.children ?? []).map((conf: any) => ({
    abbr: (() => {
      const abbr = String(conf.abbreviation ?? conf.name);
      return t.league.directions[abbr] ?? abbr; // NBA « East » → « Est »; AFC/NFC as they are
    })(),
    divisions: (conf.children ?? []).map((div: any) => {
      const [c, dir] = String(div.name ?? '').split(' ');
      return {
        // « AFC East » → « AFC Est »; a one-word division (NBA « Atlantic ») is translated as a whole.
        // NHL « Atlantic Division » is translated as a whole.
        name: t.league.directions[String(div.name ?? '')] ?? (dir ? `${c} ${t.league.directions[dir] ?? dir}` : (t.league.directions[c] ?? c)),
        // ESPN doesn't list a division's teams in standings order: sort them by conference
        // seed (ESPN applies the tiebreakers, division ones first), then by win percentage.
        teams: (div.standings?.entries ?? [])
          .map((e: any, i: number) => ({ e, i, seed: seedOf(e), pct: statValue(e, 'winPercent') ?? -1 }))
          .sort((a: any, b: any) => (a.seed ?? 99) - (b.seed ?? 99) || b.pct - a.pct || a.i - b.i)
          .map(({ e }: { e: any }, i: number) => {
            const stat = (name: string) => e.stats?.find((s: any) => s.name === name || s.type === name)?.displayValue ?? null;
            const clincher = String(stat('clincher') ?? '').trim().toLowerCase();
            return {
              teamId: String(e.team?.id),
              // NHL « 21-9-3, 45 PTS » → « 21-9-3 · 45 pts » (the league's texts).
              record: t.league.record(stat('overall') ?? `${stat('wins') ?? 0}-${stat('losses') ?? 0}`),
              streak: streakText(stat('streak')),
              seed: seedOf(e),
              // pointDifferential: the season total (NBA/NHL « differential » is per game); NFL: differential.
              diff: stat('pointDifferential') ?? stat('differential'),
              divRecord: (stat('vs. Div.') ?? stat('divisionRecord'))?.replace(/,.*$/, '') ?? null,
              divRank: i + 1,
              clinch: clincher === 'e' ? 'out' : clincher ? 'in' : null
            } satisfies StandingTeam;
          })
      };
    })
  }));
  return { conferences };
}
