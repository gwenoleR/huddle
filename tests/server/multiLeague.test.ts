/**
 * Several leagues in one instance: each request works on the league the app asks for (X-League),
 * among those the group plays; rows, settings, cached ESPN data and logos stay apart.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('web-push', () => ({
  default: { generateVAPIDKeys: () => ({ publicKey: 'pub', privateKey: 'priv' }), setVapidDetails: () => {}, sendNotification: vi.fn() }
}));

const Fastify = (await import('fastify')).default;
const cookie = (await import('@fastify/cookie')).default;
const { routes } = await import('../../server/routes');
const { t } = await import('../../server/config');
const { enabledLeagues, playerLeagues, requestLeague, setEnabledLeagues, startWeek } = await import('../../server/db');
const { inLeague, league, leagueId, leagueKey, withLeague } = await import('../../server/league');
const { cached, clearEspnCache } = await import('../../server/espnCache');
const { LOGO_DIR, downloadLeagueLogos, moveLegacyLogos } = await import('../../server/sync');
const { NOW, addGame, db, pick, pid, resetDb } = await import('./helpers');

let app: import('fastify').FastifyInstance;
let cookieHeader = '';

/** An NBA team that shares its ESPN id with an NFL team of the helpers (« 2 » is the Bills there). */
function addNbaGame(id: string, week: number) {
  db.prepare("INSERT OR IGNORE INTO teams (league, id, abbr, name, display_name) VALUES ('nba', '2', 'BOS', 'Celtics', 'Boston Celtics')").run();
  db.prepare("INSERT OR IGNORE INTO teams (league, id, abbr, name, display_name) VALUES ('nba', '12', 'LAL', 'Lakers', 'Los Angeles Lakers')").run();
  db.prepare(
    `INSERT INTO games (id, league, season, week, kickoff, status, away_id, home_id, away_score, home_score, winner, updated_at)
     VALUES (?, 'nba', 2026, ?, ?, 'final', '2', '12', 110, 100, 'away', 0)`
  ).run(id, week, NOW - 3600_000);
}

const get = (url: string, league?: string) =>
  app.inject({ method: 'GET', url, headers: { cookie: cookieHeader, ...(league ? { 'x-league': league } : {}) } });

beforeEach(async () => {
  resetDb();
  db.exec("DELETE FROM teams WHERE league = 'nba'; DELETE FROM meta WHERE key = 'leagues'");
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  app = Fastify();
  await app.register(cookie);
  await app.register(routes);
  const res = await app.inject({ method: 'POST', url: '/api/login', payload: { playerId: pid('Gwen'), pin: '1234' }, headers: { 'cf-connecting-ip': '10.9.0.1' } });
  const c = res.cookies.find((x) => x.name === 'prono_session')!;
  cookieHeader = `${c.name}=${c.value}`;
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

describe('leagues played by the group', () => {
  it('the instance league until the admin picks; unknown or empty lists are ignored', () => {
    expect(enabledLeagues()).toEqual(['nfl']);
    setEnabledLeagues(['nba', 'nfl']);
    expect(enabledLeagues()).toEqual(['nba', 'nfl']);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'leagues'").run(JSON.stringify(['mlb']));
    expect(enabledLeagues()).toEqual(['nfl']);
  });

  it('a request gets the league it asks for if the group plays it, the first one played otherwise', () => {
    setEnabledLeagues(['nfl', 'nba']);
    expect(requestLeague('nba')).toBe('nba');
    expect(requestLeague('nhl')).toBe('nfl');
    expect(requestLeague(undefined)).toBe('nfl');
  });

  it('admin: the list is saved if it holds known leagues, at least one', async () => {
    const put = (leagues: unknown) => app.inject({ method: 'PUT', url: '/api/admin/leagues', headers: { cookie: cookieHeader }, payload: { leagues } });
    expect((await put([])).statusCode).toBe(400);
    expect((await put(['nfl', 'mlb'])).statusCode).toBe(400);
    const ok = await put(['nhl', 'nfl', 'nhl']);
    expect(ok.json()).toEqual({ leagues: ['nhl', 'nfl'] });
    expect((await get('/api/admin/leagues')).json()).toEqual({ leagues: ['nhl', 'nfl'] });
  });
});

describe('leagues each player plays', () => {
  const put = (leagues: unknown) => app.inject({ method: 'PUT', url: '/api/me/leagues', headers: { cookie: cookieHeader }, payload: { leagues } });
  const names = (league?: string) => get('/api/leaderboard', league).then((r) => r.json().rows.map((x: { name: string }) => x.name).sort());

  it('a league the group starts playing: everyone is in; a new player plays every league', async () => {
    setEnabledLeagues(['nfl', 'nba']);
    expect(playerLeagues(pid('Bea'))).toEqual(['nfl', 'nba']);
    await app.inject({ method: 'POST', url: '/api/admin/players', headers: { cookie: cookieHeader }, payload: { name: 'Zoé' } });
    expect(playerLeagues(pid('Zoé'))).toEqual(['nfl', 'nba']);
    expect((await get('/api/me')).json().leagues).toEqual(['nfl', 'nba']);
  });

  it('leaving a league: out of its standings; picking one of its games brings you back', async () => {
    setEnabledLeagues(['nfl', 'nba']);
    expect(await names('nba')).toContain('Gwen');
    expect((await put(['nfl'])).json()).toEqual({ leagues: ['nfl'] });
    expect(await names('nba')).not.toContain('Gwen');
    expect(await names('nfl')).toContain('Gwen');
    // My own profile in that league still works (counted as if I played).
    expect((await get('/api/profile', 'nba')).statusCode).toBe(200);

    db.prepare("INSERT OR IGNORE INTO teams (league, id, abbr, name, display_name) VALUES ('nba', '2', 'BOS', 'Celtics', 'Boston Celtics'), ('nba', '12', 'LAL', 'Lakers', 'Los Angeles Lakers')").run();
    db.prepare(
      `INSERT INTO games (id, league, season, week, kickoff, status, away_id, home_id, updated_at) VALUES ('nba-2', 'nba', 2026, 3, ?, 'scheduled', '2', '12', 0)`
    ).run(NOW + 86_400_000);
    const res = await app.inject({ method: 'PUT', url: '/api/picks/nba-2', headers: { cookie: cookieHeader, 'x-league': 'nba' }, payload: { side: 'home' } });
    expect(res.statusCode).toBe(200);
    expect(playerLeagues(pid('Gwen'))).toEqual(['nfl', 'nba']);
  });

  it('my leagues: among the group\'s, at least one', async () => {
    setEnabledLeagues(['nfl', 'nba']);
    expect((await put([])).statusCode).toBe(400);
    expect((await put(['nhl'])).statusCode).toBe(400);
    expect((await put(['nba'])).json()).toEqual({ leagues: ['nba'] });
  });
});

describe('one league per call', () => {
  it('league, its texts and the SQL helpers follow the league in use', () => {
    expect(leagueId()).toBe('nfl');
    expect(league.calendar).toBe('weeks');
    withLeague('nba', () => {
      expect(league.calendar).toBe('days');
      expect({ ...league }.id).toBe('nba');
      expect(t.league.bonus.nostradamusRule).not.toBe(withLeague('nfl', () => t.league.bonus.nostradamusRule));
      expect(inLeague('g.league')).toBe("g.league = 'nba'");
      expect(leagueKey('selection:2026:1')).toBe('nba:selection:2026:1');
    });
  });

  it('the API serves the asked league: its games, teams (same ESPN id, other team), standings and settings', async () => {
    setEnabledLeagues(['nfl', 'nba']);
    const nfl = addGame({ week: 10, score: [20, 17] });
    addNbaGame('nba-1', 3);
    pick('Gwen', nfl, 'away');
    pick('Gwen', 'nba-1', 'away');

    const nflWeek = (await get('/api/weeks/10')).json();
    expect(nflWeek.games.map((g: { id: string }) => g.id)).toEqual([nfl]);
    expect(nflWeek.games[0].away.logo).toBe('/logos/nfl/buf.png');

    const nbaWeek = (await get('/api/weeks/3', 'nba')).json();
    expect(nbaWeek.games.map((g: { id: string; away: { name: string } }) => [g.id, g.away.name])).toEqual([['nba-1', 'Celtics']]);
    expect(nbaWeek.games[0].away.logo).toBe('/logos/nba/bos.png');
    // A game of another league is not found.
    expect((await get(`/api/games/${nfl}`, 'nba')).statusCode).toBe(404);

    // Standings apart: the starting points (73) and start week (9) belong to the NFL season.
    const me = (league?: string) => get('/api/leaderboard', league).then((r) => r.json().rows.find((x: { name: string }) => x.name === 'Gwen'));
    expect(await me()).toMatchObject({ points: 73 + 1, good: 1 });
    expect(await me('nba')).toMatchObject({ points: 1, good: 1, startPoints: 0 });
    expect(withLeague('nba', () => startWeek())).toBe(1);
    expect(startWeek()).toBe(9);
  });

  it('config: the league in use and those the group plays; the app description names them all', async () => {
    setEnabledLeagues(['nfl', 'nba']);
    expect((await get('/api/config', 'nba')).json()).toMatchObject({ league: 'nba', leagues: ['nfl', 'nba'] });
    expect((await get('/api/config', 'nhl')).json()).toMatchObject({ league: 'nfl' });
    const manifest = (await get('/manifest.webmanifest')).json();
    expect(manifest.description).toBe('Les pronos NFL et NBA de la bande');
  });

  it('cached ESPN data is kept per league', async () => {
    clearEspnCache();
    await cached('standings:2026', async () => 'nfl standings', { ttl: 60_000 });
    const nba = await withLeague('nba', () => cached('standings:2026', async () => 'nba standings', { ttl: 60_000 }));
    expect(nba).toBe('nba standings');
    expect((db.prepare('SELECT key FROM espn_cache ORDER BY key').all() as { key: string }[]).map((r) => r.key)).toEqual(['nba:standings:2026', 'nfl:standings:2026']);
  });

  it('league logos: light and dark, downloaded once; ESPN unreachable is not an error', async () => {
    const dir = path.join(LOGO_DIR, 'leagues');
    rmSync(dir, { recursive: true, force: true });
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/500/nhl.png') ? Promise.reject(new Error('offline')) : new Response('png')
    ) as unknown as typeof fetch;
    await downloadLeagueLogos(['nfl', 'nhl'], fetchFn);
    expect(vi.mocked(fetchFn).mock.calls.map(([u]) => String(u))).toEqual([
      'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png',
      'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nfl.png',
      'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png',
      'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nhl.png'
    ]);
    expect(['nfl.png', 'nfl-dark.png', 'nhl.png', 'nhl-dark.png'].map((f) => existsSync(path.join(dir, f)))).toEqual([true, true, false, true]);
    vi.mocked(fetchFn).mockClear();
    await downloadLeagueLogos(['nfl'], fetchFn);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('logos downloaded before leagues had their folder move to the instance league', () => {
    mkdirSync(LOGO_DIR, { recursive: true });
    rmSync(path.join(LOGO_DIR, 'nfl'), { recursive: true, force: true });
    writeFileSync(path.join(LOGO_DIR, 'buf.png'), 'png');
    moveLegacyLogos();
    expect(existsSync(path.join(LOGO_DIR, 'buf.png'))).toBe(false);
    expect(existsSync(path.join(LOGO_DIR, 'nfl', 'buf.png'))).toBe(true);
  });
});
