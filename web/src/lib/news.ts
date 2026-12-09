/**
 * What's new: a sheet shown once per phone after an update that brings something to explain.
 * Only to those coming back (a player had logged in on this phone before): a group discovering the
 * app has nothing to compare with. The admin sees it right away (they choose the leagues); the others
 * once the group plays several leagues, when there is something to see.
 */
const SEEN_KEY = 'prono-news';
/** The news to show; change it for the next announcement. */
export const NEWS_ID = 'leagues';

let returning = false;

/** At startup, before anything is stored: has a player already logged in on this phone? */
export function noteReturningPhone() {
  try {
    returning = localStorage.getItem('prono-cache-owner') !== null;
  } catch {
    returning = false;
  }
}

export function markNewsSeen() {
  try {
    localStorage.setItem(SEEN_KEY, NEWS_ID);
  } catch {
    /* no storage: shown again next time, never mind */
  }
}

/**
 * Show the news now? `several`: the group plays several leagues.
 * - A phone new to the app: not news, marked as seen; except for a member whose group plays one league
 *   (they'll get it when the admin adds one).
 * - A member whose group plays one league: not yet, kept for later.
 */
export function shouldShowNews({ isAdmin, several }: { isAdmin: boolean; several: boolean }): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY) === NEWS_ID) return false;
  } catch {
    return false;
  }
  if (!returning) {
    if (isAdmin || several) markNewsSeen();
    return false;
  }
  return isAdmin || several;
}
