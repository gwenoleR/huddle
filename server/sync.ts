import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { SyncStatusDto } from '../shared/api';
import { DATA_DIR, currentSeason, gamesPerWeek, t } from './config';

export type SyncStatus = Omit<SyncStatusDto, 'espn'>;
import { db, getMeta, setMeta, transaction } from './db';
import { seasonWeeks } from '../shared/leagues';
import { LEAGUE_ID, espnLeague, inLeague, league, leagueId, leagueKey } from './league';
import { fetchMonth, fetchTeams, fetchWeek, leagueLogoUrl, logoUrl, type EspnGame } from './espn';
import { selectGames, usDay, weekOfDay, weekStart, winPct } from './selection';
import { cached } from './espnCache';

/** Team logos, one folder per league (abbreviations repeat: ATL plays in all three). */
const LOGO_DIR = path.join(DATA_DIR, 'logos');
export { LOGO_DIR };
const leagueLogoDir = () => path.join(LOGO_DIR, leagueId());

/** Logos downloaded before leagues had their own folder belong to the instance's league. */
export function moveLegacyLogos() {
  const files = readdirSync(LOGO_DIR).filter((f) => f.endsWith('.png'));
  if (!files.length) return;
  const dir = path.join(LOGO_DIR, LEAGUE_ID);
  mkdirSync(dir, { recursive: true });
  for (const f of files) renameSync(path.join(LOGO_DIR, f), path.join(dir, f));
}

/**
 * The leagues' own logos (logos/leagues/nfl.png…), all of them: the group picks among every league
 * when it is created. Downloaded once; if ESPN can't be reached, the app shows the names alone.
 */
export async function downloadLeagueLogos(ids: string[], fetchFn: typeof fetch = fetch) {
  const dir = path.join(LOGO_DIR, 'leagues');
  mkdirSync(dir, { recursive: true });
  for (const id of ids)
    for (const dark of [false, true]) {
      const file = path.join(dir, `${id}${dark ? '-dark' : ''}.png`);
      if (existsSync(file)) continue;
      try {
        const res = await fetchFn(leagueLogoUrl(id, dark), { signal: AbortSignal.timeout(15_000) });
        if (res.ok) writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      } catch (e) {
        console.warn(`[sync] ${id} league logo unavailable`, (e as Error).message);
      }
    }
}

const HOUR = 60 * 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Short pause between two weeks so as not to hammer ESPN (0 in tests). */
const PAUSE_MS = Number(process.env.SYNC_PAUSE_MS ?? 300);

export async function syncTeams() {
  const teams = await fetchTeams();
  const up = db.prepare(`
    INSERT INTO teams (league, id, abbr, name, display_name, color, alt_color) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(league, id) DO UPDATE SET abbr = excluded.abbr, name = excluded.name, display_name = excluded.display_name,
      color = excluded.color, alt_color = excluded.alt_color`);
  transaction(() => {
    for (const t of teams) up.run(leagueId(), t.id, t.abbr, t.name, t.displayName, t.color, t.altColor);
  });

  // Logos downloaded once and served by our server: phones don't depend on ESPN.
  const dir = leagueLogoDir();
  mkdirSync(dir, { recursive: true });
  for (const t of teams) {
    for (const dark of [false, true]) {
      const file = path.join(dir, `${t.abbr.toLowerCase()}${dark ? '-dark' : ''}.png`);
      if (existsSync(file)) continue;
      try {
        const res = await fetch(logoUrl(t.abbr, dark), { signal: AbortSignal.timeout(15_000) });
        if (res.ok) writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      } catch (e) {
        console.warn(`[sync] logo ${t.abbr} unavailable`, (e as Error).message);
      }
    }
  }
  return teams.length;
}

const upsertGame = () =>
  db.prepare(`
    INSERT INTO games (id, league, season, week, kickoff, status, detail, period, playoff, away_id, home_id, away_score, home_score, winner, updated_at)
    VALUES (?, '${leagueId()}', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET week = excluded.week, kickoff = excluded.kickoff, status = excluded.status,
      detail = excluded.detail, period = excluded.period, playoff = excluded.playoff, away_id = excluded.away_id, home_id = excluded.home_id, away_score = excluded.away_score,
      home_score = excluded.home_score, winner = excluded.winner, updated_at = excluded.updated_at`);

export async function syncWeek(week: number) {
  const games = await fetchWeek(currentSeason(), week);
  const known = new Set((db.prepare(`SELECT id FROM teams WHERE ${inLeague()}`).all() as { id: string }[]).map((r) => r.id));
  const valid = games.filter((g: EspnGame) => known.has(g.awayId) && known.has(g.homeId));
  const stmt = upsertGame();
  const now = Date.now();
  transaction(() => {
    for (const g of valid)
      stmt.run(g.id, currentSeason(), g.week, g.kickoff, g.status, g.detail, g.period, g.playoff ? 1 : 0, g.awayId, g.homeId, g.awayScore, g.homeScore, g.winner, now);
  });
  return valid.length;
}

// ---------- Calendar « days » (NBA, NHL): months, Monday–Sunday weeks, headline games ----------

const DAY = 24 * HOUR;

/** « 202612 » for each month of a season (named after its start year: October 2026 → June 2027). */
export function seasonMonths(season: number): string[] {
  const months = espnLeague.months ?? [];
  return months.map((m) => `${m >= months[0] ? season : season + 1}${String(m).padStart(2, '0')}`);
}

/** Months to read for live scores: today's and yesterday's (US dates), if they belong to the season. */
export function monthsAround(now: number, season: number): string[] {
  const all = seasonMonths(season);
  const mine = [usDay(now - DAY), usDay(now)].map((d) => d.slice(0, 7).replace('-', ''));
  return all.filter((m) => mine.includes(m));
}

/**
 * Reads months of games from ESPN and keeps the headline games of each week. A week's selection
 * is made once, about a week before it starts (`select`: the daily full sync), among its games
 * not started yet, then frozen (meta selection:<season>:<week>); later syncs only update those
 * games. Week 1 is the week of the first regular-season game (meta first_day:<season>).
 */
export async function syncDays(months: string[], { select, now = Date.now() }: { select: boolean; now?: number }) {
  const season = currentSeason(now);
  const known = new Set((db.prepare(`SELECT id FROM teams WHERE ${inLeague()}`).all() as { id: string }[]).map((r) => r.id));
  const games: EspnGame[] = [];
  for (const [i, m] of months.entries()) {
    if (i) await sleep(PAUSE_MS);
    games.push(...(await fetchMonth(m)).filter((g) => known.has(g.awayId) && known.has(g.homeId)));
  }

  // The title is decided (NBA Finals won): the season is over, its recap can say so.
  if (games.some((g) => g.titleDecided)) setMeta(leagueKey(`season_over:${season}`), '1');
  noteBonusDates(season, games);

  const regularDays = games.filter((g) => !g.playoff).map((g) => usDay(g.kickoff));
  const stored = getMeta(leagueKey(`first_day:${season}`));
  const firstDay = [stored, ...(select ? regularDays : [])].filter((d): d is string => !!d).sort()[0];
  if (!firstDay) return 0;
  if (firstDay !== stored) setMeta(leagueKey(`first_day:${season}`), firstDay);

  const byWeek = new Map<number, EspnGame[]>();
  for (const g of games) {
    const week = weekOfDay(usDay(g.kickoff), firstDay);
    if (week >= 1) byWeek.set(week, [...(byWeek.get(week) ?? []), { ...g, week }]);
  }

  const perWeek = gamesPerWeek();
  for (const [week, list] of byWeek) {
    if (!perWeek) break; // every game: no selection
    const key = leagueKey(`selection:${season}:${week}`);
    if (!select || getMeta(key) || weekStart(week, firstDay) - now > 7 * DAY) continue; // chosen once, about a week ahead
    const open = list.filter((g) => g.status === 'scheduled' && g.kickoff > now);
    if (!open.length) continue;
    const ids = selectGames(
      open.map((g) => ({ ...g, awayPct: winPct(g.awayRecord), homePct: winPct(g.homeRecord), nationalTv: !!g.nationalTv })),
      perWeek
    );
    setMeta(key, JSON.stringify(ids));
    console.log(`[sync] week ${week}: ${ids.length} headline games chosen among ${open.length}`);
  }

  // Every selected game, wherever it is now (a game moved to another night follows, even to another week).
  const selected = new Set(
    (db.prepare('SELECT value FROM meta WHERE key LIKE ?').all(leagueKey(`selection:${season}:%`)) as { value: string }[]).flatMap((r) => JSON.parse(r.value) as string[])
  );
  const chosen = [...byWeek.values()].flat().filter((g) => !perWeek || selected.has(g.id));
  const stmt = upsertGame();
  transaction(() => {
    for (const g of chosen)
      stmt.run(g.id, season, g.week, g.kickoff, g.status, g.detail, g.period, g.playoff ? 1 : 0, g.awayId, g.homeId, g.awayScore, g.homeScore, g.winner, now);
  });
  const total = chosen.length;
  return total;
}

export async function syncSeason() {
  if (league.calendar === 'days') return syncDays(seasonMonths(currentSeason()), { select: true });
  let total = 0;
  const errors: string[] = [];
  for (const w of seasonWeeks(league)) {
    try {
      total += await syncWeek(w);
    } catch (e) {
      errors.push(t.sync.weekFailed(w, (e as Error).message));
    }
    await sleep(PAUSE_MS);
  }
  // The whole season failing = network or ESPN problem: rethrow the error so it is retried.
  if (errors.length) console.warn(`[sync] ${errors.length} week(s) failed`, errors[0]);
  if (total === 0 && errors.length) throw new Error(errors[0]);
  return total;
}

/** Weeks with a game in progress or starting within 10 minutes. */
function hotWeeks(now: number): number[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT week FROM games WHERE ${inLeague()} AND season = ? AND status IN ('scheduled', 'live')
       AND kickoff <= ? AND kickoff >= ?`
    )
    .all(currentSeason(), now + 10 * 60_000, now - league.maxGameLength) as { week: number }[];
  return rows.map((r) => r.week);
}

/** "Active" weeks: a game in the past 4 days or the next 8 days. */
function activeWeeks(now: number): number[] {
  const rows = db
    .prepare(`SELECT DISTINCT week FROM games WHERE ${inLeague()} AND season = ? AND kickoff BETWEEN ? AND ?`)
    .all(currentSeason(), now - 4 * 24 * HOUR, now + 8 * 24 * HOUR) as { week: number }[];
  return rows.map((r) => r.week);
}

/** When each kind of sync last ran, per league. season: of the last full sync (resync right away when it changes, June 1st). */
interface SyncClock {
  full: number;
  hourly: number;
  fast: number;
  season: number;
}
const clocks = new Map<string, SyncClock>();
function clock(): SyncClock {
  let c = clocks.get(leagueId());
  if (!c) clocks.set(leagueId(), (c = { full: 0, hourly: 0, fast: 0, season: 0 }));
  return c;
}

/** For tests: as on server startup. */
export function resetSyncClock() {
  clocks.clear();
}

function recordStatus(ok: boolean, message: string) {
  const games = (db.prepare(`SELECT COUNT(*) AS n FROM games WHERE ${inLeague()} AND season = ?`).get(currentSeason()) as { n: number }).n;
  setMeta(leagueKey('sync_status'), JSON.stringify({ at: Date.now(), ok, message, games }));
}

export function syncStatus(): SyncStatus {
  const raw = getMeta(leagueKey('sync_status'));
  const games = (db.prepare(`SELECT COUNT(*) AS n FROM games WHERE ${inLeague()} AND season = ?`).get(currentSeason()) as { n: number }).n;
  if (!raw) return { at: null, ok: false, message: t.sync.never, games };
  return { ...(JSON.parse(raw) as SyncStatus), games };
}

async function fullSync(now: number) {
  try {
    const teams = await syncTeams();
    const games = await syncSeason();
    Object.assign(clock(), { full: now, hourly: now, season: currentSeason(now) });
    const msg = t.sync.done(teams, games);
    console.log(`[sync] season ${currentSeason()}: ${msg}`);
    recordStatus(true, msg);
  } catch (e) {
    // No full sync time: retry on the next tick (every minute) instead of waiting 24 h.
    const msg = (e as Error).message;
    console.error(`[sync] full sync failed: ${msg}`);
    recordStatus(false, msg);
    throw e;
  }
}

/** One run at a time: a click on « Synchroniser » waits for the current one to finish. */
let queue: Promise<unknown> = Promise.resolve();
function exclusive(fn: () => Promise<void>): Promise<void> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

/** Called every minute: full season 1×/day, active weeks 1×/h, live games every 2 min. */
export function syncTick(now = Date.now()) {
  return exclusive(async () => {
    const c = clock();
    if (now - c.full >= 24 * HOUR || currentSeason(now) !== c.season) return fullSync(now);
    const hot = hotWeeks(now);
    if (hot.length && now - c.fast >= 2 * 60_000) {
      if (league.calendar === 'days') await syncDays(monthsAround(now, currentSeason(now)), { select: false, now });
      else for (const w of hot) await syncWeek(w);
      c.fast = now;
      return;
    }
    if (now - c.hourly >= HOUR) {
      if (league.calendar === 'days') await syncDays(monthsAround(now, currentSeason(now)), { select: false, now });
      else for (const w of activeWeeks(now)) await syncWeek(w);
      c.hourly = now;
    }
  });
}

/** Immediate full sync (admin button). */
export function forceSync() {
  return exclusive(() => fullSync(Date.now()));
}

/**
 * What the end-of-season bonus needs from ESPN, whether the games are kept or not (GAMES_PER_WEEK):
 * the first playoff game (picks close, play-in included) and the title series (NBA Finals): its two
 * teams (the conference champions), its first game, the games played and the champion. Merged with
 * what earlier syncs saw (a live sync only reads the current months).
 */
export interface TitleSeries {
  teams: string[];
  firstKickoff: number | null;
  /** Final games of the series so far (ids). */
  played: string[];
  winner: string | null;
}

export function titleSeries(season = currentSeason()): TitleSeries | null {
  const raw = getMeta(leagueKey(`title_series:${season}`));
  return raw ? (JSON.parse(raw) as TitleSeries) : null;
}

function noteBonusDates(season: number, games: EspnGame[]) {
  const playoffKickoffs = games.filter((g) => g.playoff).map((g) => g.kickoff);
  if (playoffKickoffs.length) {
    const prev = Number(getMeta(leagueKey(`first_playoff:${season}`)) ?? Infinity);
    const first = Math.min(prev, ...playoffKickoffs);
    if (first !== prev) setMeta(leagueKey(`first_playoff:${season}`), String(first));
  }
  const title = games.filter((g) => g.title);
  if (!title.length) return;
  const prev = titleSeries(season) ?? { teams: [], firstKickoff: null, played: [], winner: null };
  const decided = title.find((g) => g.titleDecided);
  const next: TitleSeries = {
    teams: [...new Set([...prev.teams, title[0].awayId, title[0].homeId])],
    firstKickoff: Math.min(prev.firstKickoff ?? Infinity, ...title.map((g) => g.kickoff)),
    played: [...new Set([...prev.played, ...title.filter((g) => g.status === 'final').map((g) => g.id)])],
    winner: decided ? (decided.winner === 'away' ? decided.awayId : decided.winner === 'home' ? decided.homeId : null) : prev.winner
  };
  if (JSON.stringify(next) !== JSON.stringify(prev)) setMeta(leagueKey(`title_series:${season}`), JSON.stringify(next));
}

// ---------- Headline games: the admin's say ----------

/** Every game of an app week at ESPN (calendar « days »), read from the months it spans (cached 10 min). */
export async function weekGames(week: number, now = Date.now()): Promise<EspnGame[]> {
  const firstDay = getMeta(leagueKey(`first_day:${currentSeason(now)}`));
  if (!firstDay) return [];
  const start = weekStart(week, firstDay);
  const days = Array.from({ length: 7 }, (_, i) => usDay(start + i * DAY));
  const months = [...new Set(days.map((d) => d.slice(0, 7).replace('-', '')))];
  const games: EspnGame[] = [];
  for (const m of months) games.push(...(await cached(`month:${m}`, () => fetchMonth(m), { ttl: 10 * 60_000 })));
  return games.filter((g) => days.includes(usDay(g.kickoff))).map((g) => ({ ...g, week }));
}

export function weekSelection(week: number, season = currentSeason()): string[] {
  return JSON.parse(getMeta(leagueKey(`selection:${season}:${week}`)) ?? '[]');
}

export type SelectionChange = 'ok' | 'unknown' | 'started' | 'picked';

/**
 * Adds a game to the week's headline games, or takes one out. Only games not started; a game
 * already picked by someone stays (its picks would be lost).
 */
export async function changeSelection(week: number, gameId: string, chosen: boolean, now = Date.now()): Promise<SelectionChange> {
  const season = currentSeason(now);
  const ids = weekSelection(week, season);
  const game = (await weekGames(week, now)).find((g) => g.id === gameId);
  if (!game) return 'unknown';
  if (game.status !== 'scheduled' || game.kickoff <= now) return 'started';
  if (chosen) {
    if (!ids.includes(gameId)) ids.push(gameId);
    upsertGame().run(game.id, season, week, game.kickoff, game.status, game.detail, game.period, game.playoff ? 1 : 0, game.awayId, game.homeId, null, null, null, now);
  } else {
    if (db.prepare('SELECT 1 FROM picks WHERE game_id = ?').get(gameId)) return 'picked';
    if (ids.includes(gameId)) ids.splice(ids.indexOf(gameId), 1);
    db.prepare(`DELETE FROM games WHERE ${inLeague()} AND id = ?`).run(gameId);
  }
  setMeta(leagueKey(`selection:${season}:${week}`), JSON.stringify(ids));
  return 'ok';
}
