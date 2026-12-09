/**
 * Internationalization, shared by the server and the app.
 *
 * Texts are TypeScript objects: `t.leaderboard.title` for a fixed text,
 * `t.common.pronos(3)` when it depends on values (plurals, names, numbers). No string keys
 * and no runtime interpolation: the typecheck verifies every usage and every translation.
 *
 * Languages: French (fr/, the reference whose shape every other dictionary must match) and
 * English (en/). To add one: copy fr/ to a new folder, translate, add it to DICTIONARIES.
 * The instance picks its language with APP_LANG.
 *
 * League texts (week and playoff round names, game clock, plays, stats…) live in
 * <lang>/leagues/<league>.ts and land in `t.league`, for the instance's league (LEAGUE).
 */
import type { LeagueId } from '../leagues';
import { fr, frLeagues } from './fr';
import { en, enLeagues } from './en';

/** Shape of a dictionary: that of the French one. */
export type Messages = typeof fr;
/** Shape of a league's texts: that of the French NFL ones. */
export type LeagueMessages = Messages['league'];

export const DICTIONARIES: Record<string, Messages> = { fr, en };
const LEAGUE_TEXTS: Record<string, Record<LeagueId, LeagueMessages>> = { fr: frLeagues, en: enLeagues };

export const DEFAULT_LANG = 'fr';

const built = new Map<string, Messages>();

/** A language's dictionary (French if it doesn't exist yet), with the league's texts (NFL by default). */
export function messages(lang: string | undefined, league: LeagueId = 'nfl'): Messages {
  const l = lang && DICTIONARIES[lang] ? lang : DEFAULT_LANG;
  const key = `${l}:${league}`;
  let m = built.get(key);
  if (!m) built.set(key, (m = { ...DICTIONARIES[l], league: LEAGUE_TEXTS[l][league] }));
  return m;
}

export const isLang = (lang: string | undefined): boolean => !!lang && lang in DICTIONARIES;
