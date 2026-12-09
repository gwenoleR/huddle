/**
 * Instance settings (name, language, scoring) and texts in its language, for the whole app.
 *
 * Read at startup, before the first render (main.tsx): from the phone if already stored there
 * (instant startup, and offline), otherwise from /api/config. A newer version from the
 * server is kept for the next launch.
 *
 * `t` and `config` are live bindings: `import { t } from '../lib/i18n'` then `t.leaderboard.title`.
 *
 * A group may play several leagues: the one in use is chosen on each phone (profile), sent with every
 * request (X-League), and the settings are kept per league.
 */
import { messages, type Messages } from '../../../shared/i18n';
import { LEAGUES, isLeagueId, type League, type LeagueId } from '../../../shared/leagues';
import type { ConfigDto } from './api';

const KEY = 'prono-config';
const fr = messages('fr');

export const DEFAULT_CONFIG: ConfigDto = {
  appName: fr.common.appName,
  appShortName: fr.common.appShortName,
  lang: 'fr',
  league: 'nfl',
  leagues: ['nfl'],
  headlineGames: null,
  points: { regular: 1, playoffs: 2 }
};

const LEAGUE_KEY = 'prono-league';

/** League chosen on this phone; null: the group's first league (the server decides). */
export function chosenLeague(): LeagueId | null {
  try {
    const id = localStorage.getItem(LEAGUE_KEY);
    return isLeagueId(id) ? id : null;
  } catch {
    return null;
  }
}

/** Headers that tell the server which league this phone is on. */
export function leagueHeaders(): Record<string, string> {
  const id = chosenLeague();
  return id ? { 'x-league': id } : {};
}

/**
 * Opened from a notification of another league (« /?league=nba#/matches »): that league becomes this
 * phone's, and the address loses its parameter.
 */
export function adoptLeagueFromUrl() {
  if (typeof location === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const id = params.get('league');
  if (!params.has('league')) return;
  try {
    if (isLeagueId(id)) localStorage.setItem(LEAGUE_KEY, id);
  } catch {
    /* no storage: the server's first league */
  }
  history.replaceState(null, '', `${location.pathname}${location.hash}`);
}

/** Leagues the logged-in player plays (null until known: all the group's). */
export let myLeagues: LeagueId[] | null = null;
export function setMyLeagues(ids: LeagueId[] | null | undefined) {
  myLeagues = ids ?? null;
}

/** Leagues offered by the league switch: mine, and the one in use even if I left it. */
export const switchableLeagues = () => config.leagues.filter((id) => id === league.id || !myLeagues || myLeagues.includes(id));

/** Settings stored per league (each has its own calendar, headline games…). */
const configKey = () => {
  const id = chosenLeague();
  return id ? `${KEY}:${id}` : KEY;
};

/** Another league: remembered on this phone, and the app starts again on that league's games (or another screen). */
export function switchLeague(id: LeagueId, screen = '#/matches', reload = () => location.reload()) {
  try {
    localStorage.setItem(LEAGUE_KEY, id);
  } catch {
    /* no storage: the server's first league stays */
  }
  location.hash = screen;
  reload();
}

/** The admin changed the group's leagues: kept in the settings; if this phone's league is gone, move to the first one. */
export function setGroupLeagues(ids: LeagueId[]) {
  applyConfig({ ...config, leagues: ids });
  try {
    localStorage.setItem(configKey(), JSON.stringify(config));
  } catch {
    /* no storage: read again from the server on the next launch */
  }
  if (!ids.includes(league.id)) switchLeague(ids[0]);
}

export let config: ConfigDto = DEFAULT_CONFIG;
export let t: Messages = fr;
/** Rules of the instance's league (calendar, playoff weeks, game clock). */
export let league: League = LEAGUES.nfl;

export function applyConfig(c: ConfigDto) {
  // A config stored by an older version has no league (those only ran the NFL), nor a list of leagues.
  league = LEAGUES[isLeagueId(c.league) ? c.league : 'nfl'];
  const leagues = Array.isArray(c.leagues) ? c.leagues.filter(isLeagueId) : [];
  config = { ...c, league: league.id, leagues: leagues.length ? leagues : [league.id] };
  t = messages(c.lang, league.id);
  if (typeof document !== 'undefined') {
    document.title = c.appName;
    document.documentElement.lang = t.common.htmlLang;
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', c.appShortName);
    const names = config.leagues.map((id) => LEAGUES[id].name);
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.common.appDescription(new Intl.ListFormat(t.common.locale, { type: 'conjunction' }).format(names)));
  }
}

function readCached(): ConfigDto | null {
  try {
    const c = JSON.parse(localStorage.getItem(configKey()) ?? 'null');
    return c && typeof c.appName === 'string' && typeof c.lang === 'string' && c.points ? c : null;
  } catch {
    return null;
  }
}

/** At startup: settings kept on the phone, otherwise the server's, otherwise the defaults. */
export async function loadConfig(fetchConfig = () => fetch('/api/config', { cache: 'no-store', headers: leagueHeaders() })): Promise<void> {
  adoptLeagueFromUrl();
  const key = configKey();
  const fresh = fetchConfig()
    .then((r) => (r.ok ? (r.json() as Promise<ConfigDto>) : null))
    .then((c) => {
      if (c)
        try {
          localStorage.setItem(key, JSON.stringify(c));
          // The league chosen here is no longer played by the group: back to its first league.
          if (chosenLeague() && c.league !== chosenLeague()) localStorage.removeItem(LEAGUE_KEY);
        } catch {
          /* storage full or forbidden: never mind, we'll read from the server again */
        }
      return c;
    })
    .catch(() => null);
  const cached = readCached();
  if (cached) {
    applyConfig(cached);
    void fresh; // the server version will be used on the next launch
    return;
  }
  applyConfig((await fresh) ?? DEFAULT_CONFIG);
}
