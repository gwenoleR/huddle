// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARIES, messages } from '../../shared/i18n';

const fresh = async () => {
  vi.resetModules();
  return import('../../web/src/lib/i18n');
};
const ok = (body: object) => async () => new Response(JSON.stringify(body));
const CONFIG = { appName: 'Les Gros Pronos', appShortName: 'Gros', lang: 'fr', points: { regular: 1, playoffs: 3 } };

/** Phone storage, in memory (Node's experimental localStorage shadows jsdom's). */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  document.title = '';
});

describe('dictionaries', () => {
  it('French is the default language, and the fallback for an unknown one', () => {
    expect(Object.keys(DICTIONARIES)).toContain('fr');
    expect(messages('xx')).toBe(messages('fr'));
    expect(messages(undefined).common.locale).toBe('fr-FR');
  });

  it('a few common texts', () => {
    const t = messages('fr');
    expect([t.common.pronos(1), t.common.pronos(3), t.common.matches(2), t.common.points(1)]).toEqual(['1 prono', '3 pronos', '2 matchs', '1 pt']);
    expect([t.league.weekLabel(9), t.league.weekLabel(9, true), t.league.weekLabel(22)]).toEqual(['S9', 'Semaine 9', 'Super Bowl']);
    expect(t.common.scoring(1, 2)).toBe('1 pt par bon prono, 2 en playoffs');
    expect(t.common.scoring(2, 2)).toBe('2 pts par bon prono');
  });
});

describe('settings at app startup', () => {
  it('first launch: the server\'s, kept for later', async () => {
    const i18n = await fresh();
    await i18n.loadConfig(ok(CONFIG));
    // A server from before leagues: the NFL, alone.
    expect(i18n.config).toEqual({ ...CONFIG, league: 'nfl', leagues: ['nfl'] });
    expect(document.title).toBe('Les Gros Pronos');
    expect(document.documentElement.lang).toBe('fr');
    expect(JSON.parse(localStorage.getItem('prono-config')!)).toEqual(CONFIG);
  });

  it('later launches: the phone\'s right away, the server\'s for next time', async () => {
    localStorage.setItem('prono-config', JSON.stringify({ ...CONFIG, appName: 'Old name' }));
    const i18n = await fresh();
    await i18n.loadConfig(ok(CONFIG));
    expect(i18n.config.appName).toBe('Old name');
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('prono-config')!).appName).toBe('Les Gros Pronos'));
  });

  it('server unreachable and nothing on the phone: default settings', async () => {
    const i18n = await fresh();
    await i18n.loadConfig(async () => {
      throw new Error('offline');
    });
    expect(i18n.config).toEqual(i18n.DEFAULT_CONFIG);
    expect(i18n.t.common.appName).toBe('Huddle');
  });

  it('corrupted settings on the phone: ignored', async () => {
    localStorage.setItem('prono-config', '{"appName":42');
    const i18n = await fresh();
    await i18n.loadConfig(ok(CONFIG));
    expect(i18n.config.appName).toBe('Les Gros Pronos');
  });
});

describe('league chosen on this phone', () => {
  const SERVER = { ...CONFIG, league: 'nfl', leagues: ['nfl', 'nba'] };

  it('none chosen: no header, the server decides, settings under the plain key', async () => {
    const i18n = await fresh();
    expect(i18n.leagueHeaders()).toEqual({});
    await i18n.loadConfig(ok(SERVER));
    expect(i18n.league.id).toBe('nfl');
    expect(i18n.config.leagues).toEqual(['nfl', 'nba']);
    expect(localStorage.getItem('prono-config')).not.toBeNull();
  });

  it('switching: remembered, the app starts again on the games; requests and settings follow that league', async () => {
    let i18n = await fresh();
    const reload = vi.fn();
    i18n.switchLeague('nba', '#/matches', reload);
    expect(reload).toHaveBeenCalled();
    expect(location.hash).toBe('#/matches');
    expect(i18n.leagueHeaders()).toEqual({ 'x-league': 'nba' });

    // After the reload.
    i18n = await fresh();
    let asked: Record<string, string> | undefined;
    await i18n.loadConfig(async () => {
      asked = i18n.leagueHeaders();
      return new Response(JSON.stringify({ ...SERVER, league: 'nba' }));
    });
    expect(asked).toEqual({ 'x-league': 'nba' });
    expect(i18n.league.id).toBe('nba');
    expect(JSON.parse(localStorage.getItem('prono-config:nba')!).league).toBe('nba');
  });

  it('opened from a notification of another league: that league becomes this phone\'s, the address is cleaned', async () => {
    history.replaceState(null, '', '/?league=nhl#/match/42');
    const i18n = await fresh();
    let asked: Record<string, string> | undefined;
    await i18n.loadConfig(async () => {
      asked = i18n.leagueHeaders();
      return new Response(JSON.stringify({ ...SERVER, league: 'nhl', leagues: ['nfl', 'nhl'] }));
    });
    expect(asked).toEqual({ 'x-league': 'nhl' });
    expect(location.search).toBe('');
    expect(location.hash).toBe('#/match/42');
  });

  it('the switch offers my leagues, and the one in use', async () => {
    const i18n = await fresh();
    i18n.applyConfig({ ...i18n.DEFAULT_CONFIG, league: 'nba', leagues: ['nfl', 'nba', 'nhl'] });
    expect(i18n.switchableLeagues()).toEqual(['nfl', 'nba', 'nhl']);
    i18n.setMyLeagues(['nfl']);
    expect(i18n.switchableLeagues()).toEqual(['nfl', 'nba']);
  });

  it('a league the group no longer plays: forgotten, back to the first one next time', async () => {
    localStorage.setItem('prono-league', 'nhl');
    const i18n = await fresh();
    await i18n.loadConfig(ok(SERVER)); // the server answers with its first league
    expect(i18n.chosenLeague()).toBeNull();
  });

  it('the admin removes the league in use: the phone moves to the first one left', async () => {
    localStorage.setItem('prono-league', 'nba');
    const i18n = await fresh();
    await i18n.loadConfig(ok({ ...SERVER, league: 'nba' }));
    i18n.setGroupLeagues(['nba', 'nhl']);
    expect(i18n.config.leagues).toEqual(['nba', 'nhl']);
    expect(i18n.chosenLeague()).toBe('nba');
    // jsdom has no page reload: only the choice is checked.
    try {
      i18n.setGroupLeagues(['nhl']);
    } catch {
      /* location.reload is not implemented in jsdom */
    }
    expect(i18n.chosenLeague()).toBe('nhl');
  });
});

describe('league texts', () => {
  it('t.league holds the league texts, in the language: weeks, playoff rounds, game clock', () => {
    const fr = messages('fr', 'nfl');
    const en = messages('en', 'nfl');
    expect([fr.league.weekLabel(9), fr.league.weekLabel(22), fr.league.period(5)]).toEqual(['S9', 'Super Bowl', 'Prol.']);
    expect([en.league.weekLabel(9, true), en.league.weekLabel(20, true), en.league.period(5)]).toEqual(['Week 9', 'Divisional Round', 'OT']);
  });

  it('NFL by default, and the same object on every call (built once)', () => {
    expect(messages('fr')).toBe(messages('fr', 'nfl'));
    expect(messages('en', 'nfl')).toBe(messages('en', 'nfl'));
  });
});
