import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS, migrate, schemaVersion, type Migration } from '../../server/schema';

const fresh = () => new DatabaseSync(':memory:');
const tables = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map((t) => t.name);
const columns = (db: DatabaseSync, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

describe('database migrations', () => {
  it('fresh database: all tables, at the latest version', () => {
    const db = fresh();
    expect(migrate(db).map((m) => m.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(tables(db)).toEqual(
      ['bonus_picks', 'espn_cache', 'games', 'meta', 'picks', 'player_leagues', 'player_seasons', 'players', 'push_subscriptions', 'sent_notifications', 'sessions', 'teams'].sort()
    );
    expect(schemaVersion(db)).toBe(MIGRATIONS.at(-1)!.version);
  });

  it('on restart, nothing is replayed', () => {
    const db = fresh();
    migrate(db);
    expect(migrate(db)).toEqual([]);
  });

  it('database already in use (created before migrations): tables and data are kept', () => {
    // As in prod before this change: tables exist, but no version recorded.
    const db = fresh();
    db.exec(MIGRATIONS[0].sql);
    db.exec("INSERT INTO players (name, start_points, created_at) VALUES ('Gwen', 73, 0)");
    expect(schemaVersion(db)).toBe(0);
    migrate(db);
    expect(db.prepare('SELECT name FROM players').all()).toEqual([{ name: 'Gwen' }]);
    expect(schemaVersion(db)).toBe(MIGRATIONS.at(-1)!.version);
  });

  it('multiple seasons (4): starting points and start week move to the current season', () => {
    const db = fresh();
    migrate(db, MIGRATIONS.slice(0, 3));
    db.exec("INSERT INTO players (name, start_points, created_at) VALUES ('Gwen', 73, 0), ('Bea', 0, 0)");
    migrate(db);
    // Season 2026 in tests; start week 9 (tests/fixtures/seed.json).
    expect(db.prepare('SELECT p.name, s.season, s.start_points AS pts FROM player_seasons s JOIN players p ON p.id = s.player_id').all()).toEqual([
      { name: 'Gwen', season: 2026, pts: 73 }
    ]);
    expect(columns(db, 'players')).not.toContain('start_points');
    // Since 7, the start week belongs to the league.
    expect(db.prepare("SELECT value FROM meta WHERE key = 'nfl:start_week:2026'").get()).toEqual({ value: '9' });
  });

  it('a new migration added later runs alone', () => {
    const db = fresh();
    migrate(db);
    const next: Migration = { version: 9, name: 'nickname', sql: 'ALTER TABLE players ADD COLUMN nickname TEXT;' };
    expect(migrate(db, [...MIGRATIONS, next]).map((m) => m.version)).toEqual([9]);
    expect(columns(db, 'players')).toContain('nickname');
    expect(schemaVersion(db)).toBe(9);
  });

  it('a failing migration is rolled back entirely, and the message says which one', () => {
    const db = fresh();
    migrate(db);
    const broken: Migration = { version: 9, name: 'broken', sql: 'CREATE TABLE temp_x (a INT); ALTER TABLE nope ADD COLUMN b INT;' };
    expect(() => migrate(db, [...MIGRATIONS, broken])).toThrow('Migration 9 (broken) failed');
    expect(tables(db)).not.toContain('temp_x');
    expect(schemaVersion(db)).toBe(8);
  });

  it('several leagues (7): rows and league meta keys go to the instance league, picks are kept', () => {
    const db = fresh();
    db.exec('PRAGMA foreign_keys = ON');
    migrate(db, MIGRATIONS.slice(0, 6));
    db.exec(`
      INSERT INTO players (id, name, created_at) VALUES (1, 'Gwen', 0);
      INSERT INTO teams (id, abbr, name, display_name) VALUES ('1', 'ATL', 'Falcons', 'Atlanta Falcons'), ('2', 'BUF', 'Bills', 'Buffalo Bills');
      INSERT INTO games (id, season, week, kickoff, status, away_id, home_id, updated_at, playoff) VALUES ('401', 2026, 3, 0, 'final', '1', '2', 0, 0);
      INSERT INTO picks (player_id, game_id, side, updated_at) VALUES (1, '401', 'home', 0);
      INSERT INTO bonus_picks (player_id, season, afc, nfc, sb, sb_total, updated_at) VALUES (1, 2026, '2', '1', '2', 45, 0);
      INSERT INTO player_seasons (player_id, season, start_points) VALUES (1, 2026, 12);
      INSERT INTO meta (key, value) VALUES ('bonus_settings', '{}'), ('selection:2026:4', '[]'), ('vapid_public', 'k'), ('lead:401', 'home');
      INSERT INTO espn_cache (key, at, data) VALUES ('standings:2026', 0, '{}');
    `);
    migrate(db);
    // Tests run as an NFL instance.
    expect(db.prepare('SELECT league, id FROM teams ORDER BY id').all()).toEqual([
      { league: 'nfl', id: '1' },
      { league: 'nfl', id: '2' }
    ]);
    expect(db.prepare('SELECT league, season FROM games').all()).toEqual([{ league: 'nfl', season: 2026 }]);
    expect(db.prepare('SELECT player_id, game_id, side FROM picks').all()).toEqual([{ player_id: 1, game_id: '401', side: 'home' }]);
    expect(db.prepare('SELECT league, sb_total FROM bonus_picks').all()).toEqual([{ league: 'nfl', sb_total: 45 }]);
    expect(db.prepare('SELECT league, start_points FROM player_seasons').all()).toEqual([{ league: 'nfl', start_points: 12 }]);
    expect((db.prepare('SELECT key FROM meta ORDER BY key').all() as { key: string }[]).map((r) => r.key)).toEqual([
      'lead:401',
      'nfl:bonus_settings',
      'nfl:selection:2026:4',
      'nfl:start_week:2026', // written by migration 4
      'vapid_public'
    ]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM espn_cache').get()).toEqual({ n: 0 });
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);

    // The same ESPN team id can now exist in another league (« 1 » is also Atlanta in the NBA).
    db.exec("INSERT INTO teams (league, id, abbr, name, display_name) VALUES ('nba', '1', 'ATL', 'Hawks', 'Atlanta Hawks')");
    expect(() => db.exec("INSERT INTO games (id, league, season, week, kickoff, status, away_id, home_id, updated_at) VALUES ('402', 'nba', 2026, 1, 0, 'scheduled', '1', '2', 0)")).toThrow(
      'FOREIGN KEY'
    );
  });

  it('leagues each player plays (8): everyone plays the leagues the group plays', () => {
    const db = fresh();
    migrate(db, MIGRATIONS.slice(0, 7));
    db.exec(`INSERT INTO players (id, name, created_at) VALUES (1, 'Gwen', 0), (2, 'Bea', 0);
      INSERT INTO meta (key, value) VALUES ('leagues', '["nba","nfl","mlb"]')`);
    migrate(db);
    expect(db.prepare('SELECT player_id, league FROM player_leagues ORDER BY league, player_id').all()).toEqual([
      { player_id: 1, league: 'nba' },
      { player_id: 2, league: 'nba' },
      { player_id: 1, league: 'nfl' },
      { player_id: 2, league: 'nfl' }
    ]);
  });

  it('version numbers are sequential, without duplicates', () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual(MIGRATIONS.map((_, i) => i + 1));
  });
});
