import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { DATA_DIR, DB_FILE, currentSeason, seed } from './config';
import { migrate } from './schema';
import { LEAGUE_ID, inLeague, leagueId, leagueKey } from './league';
import { isLeagueId, type LeagueId } from '../shared/leagues';

mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_FILE);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

for (const m of migrate(db)) console.log(`[db] migration ${m.version}: ${m.name}`);

/** First start with a seed file: create its players. Without a seed, the group is created from the app. */
const { n } = db.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number };
if (n === 0 && seed) {
  const insert = db.prepare('INSERT INTO players (name, is_admin, created_at) VALUES (?, ?, ?)');
  for (const p of seed.players) {
    const { lastInsertRowid } = insert.run(p.name, p.admin ? 1 : 0, Date.now());
    joinAllLeagues(Number(lastInsertRowid));
    if (p.startPoints) setStartPoints(Number(lastInsertRowid), p.startPoints);
  }
  console.log(`[db] ${seed.players.length} players imported from the seed`);
}

export function getMeta(key: string): string | undefined {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function setMeta(key: string, value: string) {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---------- Leagues ----------

/** Leagues the group plays, in the admin's order; the instance's league (LEAGUE) until the admin picks. */
export function enabledLeagues(): LeagueId[] {
  try {
    const ids = (JSON.parse(getMeta('leagues') ?? '[]') as unknown[]).filter((x): x is LeagueId => typeof x === 'string' && isLeagueId(x));
    if (ids.length) return [...new Set(ids)];
  } catch {
    /* unreadable: default */
  }
  return [LEAGUE_ID];
}

/** A list of leagues sent by the app: known ones, at least one, without duplicates (undefined if invalid). */
export function parseLeagues(raw: unknown): LeagueId[] | undefined {
  const ids = Array.isArray(raw) ? [...new Set(raw)] : [];
  return ids.length && ids.every((x) => isLeagueId(x)) ? (ids as LeagueId[]) : undefined;
}

export function setEnabledLeagues(ids: LeagueId[]) {
  const before = enabledLeagues();
  setMeta('leagues', JSON.stringify(ids));
  // A league the group starts playing: everyone is in (anyone can leave it from their profile).
  const join = db.prepare('INSERT OR IGNORE INTO player_leagues (player_id, league) SELECT id, ? FROM players');
  for (const id of ids) if (!before.includes(id)) join.run(id);
}

/** Leagues a player plays, among those of the group, in the group's order. */
export function playerLeagues(playerId: number): LeagueId[] {
  const mine = new Set((db.prepare('SELECT league FROM player_leagues WHERE player_id = ?').all(playerId) as { league: string }[]).map((r) => r.league));
  return enabledLeagues().filter((id) => mine.has(id));
}

/** Join a league (also when picking one of its games: whoever picks, plays). */
export function joinLeague(playerId: number, id: LeagueId = leagueId()) {
  db.prepare('INSERT OR IGNORE INTO player_leagues (player_id, league) VALUES (?, ?)').run(playerId, id);
}

/** A new player plays every league of the group. */
export function joinAllLeagues(playerId: number) {
  for (const id of enabledLeagues()) joinLeague(playerId, id);
}

/** The leagues a player plays from now on (among the group's; picks in the others are kept). */
export function setPlayerLeagues(playerId: number, ids: LeagueId[]) {
  transaction(() => {
    db.prepare('DELETE FROM player_leagues WHERE player_id = ?').run(playerId);
    for (const id of ids) joinLeague(playerId, id);
  });
}

/** The league a request asks for (X-League header), if the group plays it; otherwise the first one played. */
export function requestLeague(asked: unknown): LeagueId {
  const enabled = enabledLeagues();
  return enabled.find((id) => id === asked) ?? enabled[0];
}

// ---------- Seasons ----------

/** First week whose picks count for a season (1, unless taken over mid-season). */
export function startWeek(season = currentSeason()): number {
  return Number(getMeta(leagueKey(`start_week:${season}`)) ?? 1);
}

/** A player's starting points for a season (carried over from another site, or joining mid-season). */
export function setStartPoints(playerId: number, points: number, season = currentSeason()) {
  db.prepare(
    `INSERT INTO player_seasons (player_id, league, season, start_points) VALUES (?, ?, ?, ?)
     ON CONFLICT(player_id, league, season) DO UPDATE SET start_points = excluded.start_points`
  ).run(playerId, leagueId(), season, points);
}

/** Seasons that can be browsed: those with games in the database, plus always the current season. */
export function knownSeasons(): number[] {
  const rows = db.prepare(`SELECT DISTINCT season FROM games WHERE ${inLeague()}`).all() as { season: number }[];
  return [...new Set([...rows.map((r) => r.season), currentSeason()])].sort((a, b) => b - a);
}
