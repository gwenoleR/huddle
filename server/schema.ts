/**
 * Every database table, in one place, as numbered migrations.
 *
 * SQLite remembers the last applied migration (PRAGMA user_version): on startup, only the new ones
 * run, each in a transaction. To change the database (new table, new column…), APPEND a migration
 * at the end; never modify a migration that has already been deployed.
 *
 * The first three use "IF NOT EXISTS": they describe tables that already existed before this file,
 * and must pass without breaking anything on a database already in service.
 */
import { LEAGUE_ID, LEAGUE_META_KEYS, LEAGUE_NOTIFICATION_KEYS, league } from './league';
import type { DatabaseSync } from 'node:sqlite';
import { LEAGUES } from '../shared/leagues';
import { INITIAL_START_WEEK, currentSeason } from './config';

export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** Data backfill, in the same transaction, once the SQL has run. */
  after?: (db: DatabaseSync) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'players, games, picks, notifications',
    sql: `
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    start_points INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    pin_hash TEXT,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    abbr TEXT NOT NULL,
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    color TEXT,
    alt_color TEXT
  );

  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    season INTEGER NOT NULL,
    week INTEGER NOT NULL,
    kickoff INTEGER NOT NULL,
    status TEXT NOT NULL,
    detail TEXT,
    away_id TEXT NOT NULL REFERENCES teams(id),
    home_id TEXT NOT NULL REFERENCES teams(id),
    away_score INTEGER,
    home_score INTEGER,
    winner TEXT,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS games_week ON games(season, week);
  CREATE INDEX IF NOT EXISTS games_kickoff ON games(kickoff);

  CREATE TABLE IF NOT EXISTS picks (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL REFERENCES games(id),
    side TEXT NOT NULL CHECK (side IN ('away', 'home')),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, game_id)
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sent_notifications (
    key TEXT PRIMARY KEY,
    sent_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`
  },
  {
    version: 2,
    name: 'end-of-season bonus',
    sql: `
  CREATE TABLE IF NOT EXISTS bonus_picks (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    season INTEGER NOT NULL,
    afc TEXT NOT NULL,
    nfc TEXT NOT NULL,
    sb TEXT NOT NULL,
    sb_total INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, season)
  );
`
  },
  {
    version: 3,
    name: 'ESPN cache',
    sql: `
  CREATE TABLE IF NOT EXISTS espn_cache (
    key TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    expires INTEGER,
    data TEXT NOT NULL
  );
`
  },
  {
    version: 4,
    name: 'multiple seasons: starting points and first week per season',
    // Starting points belong to a season (carried over from another site, or joining mid-season):
    // they move out of the players table. Each season's first counted week lives in meta
    // (start_week:<season>, 1 by default).
    sql: `
  CREATE TABLE player_seasons (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    season INTEGER NOT NULL,
    start_points INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player_id, season)
  );
`,
    after(db) {
      const season = currentSeason();
      db.prepare('INSERT INTO player_seasons (player_id, season, start_points) SELECT id, ?, start_points FROM players WHERE start_points > 0').run(season);
      db.exec('ALTER TABLE players DROP COLUMN start_points');
      if (INITIAL_START_WEEK > 1)
        db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").run(`start_week:${season}`, String(INITIAL_START_WEEK));
    }
  },
  {
    version: 5,
    name: 'period of the game in progress',
    // Current period (quarter, overtime…) of a live game, so that « late in the game » no longer
    // depends on the status text, which is translated. Filled in by the next sync.
    sql: `ALTER TABLE games ADD COLUMN period INTEGER;`
  },
  {
    version: 6,
    name: 'playoff games',
    // Whether a game belongs to the playoffs, kept with the game: in leagues counted by dates
    // (NBA, NHL), a week can hold both regular-season and playoff games. Points follow it.
    sql: `ALTER TABLE games ADD COLUMN playoff INTEGER NOT NULL DEFAULT 0;`,
    after(db) {
      db.prepare('UPDATE games SET playoff = 1 WHERE week >= ?').run(league.firstPlayoffWeek);
    }
  },
  {
    version: 7,
    name: 'several leagues in one database',
    // Games, teams, bonus picks and season points carry their league: ESPN team ids repeat from
    // one sport to another (« 1 » is Atlanta in the NFL and in the NBA), and seasons share their
    // numbers. Tables whose key changes are rebuilt, with picks (which point at games: ESPN event
    // ids are unique across sports, so a game keeps its id).
    sql: `
  CREATE TABLE teams_v7 (
    league TEXT NOT NULL,
    id TEXT NOT NULL,
    abbr TEXT NOT NULL,
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    color TEXT,
    alt_color TEXT,
    PRIMARY KEY (league, id)
  );
  INSERT INTO teams_v7 (league, id, abbr, name, display_name, color, alt_color)
    SELECT '@league', id, abbr, name, display_name, color, alt_color FROM teams;

  CREATE TABLE games_v7 (
    id TEXT PRIMARY KEY,
    league TEXT NOT NULL,
    season INTEGER NOT NULL,
    week INTEGER NOT NULL,
    kickoff INTEGER NOT NULL,
    status TEXT NOT NULL,
    detail TEXT,
    period INTEGER,
    playoff INTEGER NOT NULL DEFAULT 0,
    away_id TEXT NOT NULL,
    home_id TEXT NOT NULL,
    away_score INTEGER,
    home_score INTEGER,
    winner TEXT,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (league, away_id) REFERENCES teams_v7 (league, id),
    FOREIGN KEY (league, home_id) REFERENCES teams_v7 (league, id)
  );
  INSERT INTO games_v7 (id, league, season, week, kickoff, status, detail, period, playoff, away_id, home_id, away_score, home_score, winner, updated_at)
    SELECT id, '@league', season, week, kickoff, status, detail, period, playoff, away_id, home_id, away_score, home_score, winner, updated_at FROM games;

  CREATE TABLE picks_v7 (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL REFERENCES games_v7(id),
    side TEXT NOT NULL CHECK (side IN ('away', 'home')),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, game_id)
  );
  INSERT INTO picks_v7 SELECT player_id, game_id, side, updated_at FROM picks;

  DROP TABLE picks;
  DROP TABLE games;
  DROP TABLE teams;
  ALTER TABLE teams_v7 RENAME TO teams;
  ALTER TABLE games_v7 RENAME TO games;
  ALTER TABLE picks_v7 RENAME TO picks;
  CREATE INDEX games_week ON games(league, season, week);
  CREATE INDEX games_kickoff ON games(kickoff);

  CREATE TABLE bonus_picks_v7 (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    league TEXT NOT NULL,
    season INTEGER NOT NULL,
    afc TEXT NOT NULL,
    nfc TEXT NOT NULL,
    sb TEXT NOT NULL,
    sb_total INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, league, season)
  );
  INSERT INTO bonus_picks_v7 SELECT player_id, '@league', season, afc, nfc, sb, sb_total, updated_at FROM bonus_picks;
  DROP TABLE bonus_picks;
  ALTER TABLE bonus_picks_v7 RENAME TO bonus_picks;

  CREATE TABLE player_seasons_v7 (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    league TEXT NOT NULL,
    season INTEGER NOT NULL,
    start_points INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player_id, league, season)
  );
  INSERT INTO player_seasons_v7 SELECT player_id, '@league', season, start_points FROM player_seasons;
  DROP TABLE player_seasons;
  ALTER TABLE player_seasons_v7 RENAME TO player_seasons;

  -- Cached ESPN data is rebuilt with league-prefixed keys.
  DELETE FROM espn_cache;
`.replaceAll('@league', LEAGUE_ID),
    after(db) {
      const rename = db.prepare('UPDATE meta SET key = ? WHERE key = ?');
      for (const { key } of db.prepare('SELECT key FROM meta').all() as { key: string }[])
        if (LEAGUE_META_KEYS.some((k) => key.startsWith(k))) rename.run(`${LEAGUE_ID}:${key}`, key);
      // Notifications already sent stay sent.
      const sent = db.prepare('UPDATE sent_notifications SET key = ? WHERE key = ?');
      for (const { key } of db.prepare('SELECT key FROM sent_notifications').all() as { key: string }[])
        if (LEAGUE_NOTIFICATION_KEYS.some((k) => key.startsWith(k))) sent.run(`${LEAGUE_ID}:${key}`, key);
    }
  },
  {
    version: 8,
    name: 'leagues each player plays',
    // A player shows in a league's standings and gets its notifications only if they play it.
    // Everyone plays the leagues the group already plays.
    sql: `
  CREATE TABLE player_leagues (
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    league TEXT NOT NULL,
    PRIMARY KEY (player_id, league)
  );
`,
    after(db) {
      let leagues: unknown[] = [];
      try {
        leagues = JSON.parse((db.prepare("SELECT value FROM meta WHERE key = 'leagues'").get() as { value: string } | undefined)?.value ?? '[]');
      } catch {
        /* unreadable: the instance's league */
      }
      const ids = leagues.filter((x): x is string => typeof x === 'string' && x in LEAGUES);
      const join = db.prepare('INSERT OR IGNORE INTO player_leagues (player_id, league) SELECT id, ? FROM players');
      for (const id of ids.length ? ids : [LEAGUE_ID]) join.run(id);
    }
  }
];

export const schemaVersion = (db: DatabaseSync) => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;

/** Applies the migrations not yet run, in order. Returns those that ran. */
export function migrate(db: DatabaseSync, migrations: Migration[] = MIGRATIONS): Migration[] {
  const done: Migration[] = [];
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (m.version <= schemaVersion(db)) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.sql);
      m.after?.(db);
      db.exec(`PRAGMA user_version = ${Number(m.version)}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${m.version} (${m.name}) failed: ${(e as Error).message}`);
    }
    done.push(m);
  }
  return done;
}
