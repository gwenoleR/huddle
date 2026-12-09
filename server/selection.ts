/**
 * Leagues counted by dates (NBA, NHL): games every night, 40 to 50 a week. The app keeps the
 * week (Monday to Sunday, US Eastern dates: ESPN's game days) as its round, and only offers a
 * selection of headline games in it: the best teams, national TV, close matchups, spread over the
 * nights of the week. Pure functions: the sync decides when to call them (see sync.ts).
 */

const DAY = 24 * 3600_000;

/** A game's day as ESPN counts it (US Eastern date, « 2026-12-01 »), from its kickoff. */
export function usDay(kickoff: number): string {
  return new Date(kickoff).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

/** Monday of the week of a day (« 2026-12-03 » → « 2026-11-30 »). */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * DAY).toISOString().slice(0, 10);
}

/** App week of a day: week 1 is the week of the first regular-season game. */
export function weekOfDay(day: string, firstDay: string): number {
  const days = Math.round((Date.parse(`${mondayOf(day)}T12:00:00Z`) - Date.parse(`${mondayOf(firstDay)}T12:00:00Z`)) / DAY);
  return Math.floor(days / 7) + 1;
}

/** Monday (start, ms, US Eastern midnight is close enough: noon UTC of the Monday) of an app week. */
export function weekStart(week: number, firstDay: string): number {
  return Date.parse(`${mondayOf(firstDay)}T12:00:00Z`) + (week - 1) * 7 * DAY;
}

export interface Candidate {
  id: string;
  kickoff: number;
  awayId: string;
  homeId: string;
  /** Win percentages before the game (0 to 1; 0.5 when unknown, e.g. the first nights). */
  awayPct: number;
  homePct: number;
  /** Shown on national TV (ESPN, TNT, ABC, NBC, Prime Video…): the league's own pick of headline games. */
  nationalTv: boolean;
}

/** « 9-12 » → 0.43; « 10-5-3 » (NHL: overtime losses count as losses) → 0.56; unknown → 0.5. */
export function winPct(record: string | null | undefined): number {
  const n = String(record ?? '').split('-').map(Number);
  if (n.length < 2 || n.some((x) => !Number.isFinite(x))) return 0.5;
  const games = n.reduce((a, b) => a + b, 0);
  return games ? n[0] / games : 0.5;
}

/** How appealing a game is: good teams, a close matchup, national TV. */
export function interest(c: Candidate): number {
  return (c.awayPct + c.homePct) / 2 - Math.abs(c.awayPct - c.homePct) / 4 + (c.nationalTv ? 0.1 : 0);
}

/**
 * The week's headline games: the most appealing ones, at most `perDay` per night and a team at most
 * `perTeam` times, so the selection is spread over the week. If the limits leave too few games
 * (short week, All-Star break), they are relaxed. Returns ids in kickoff order.
 */
export function selectGames(candidates: Candidate[], count: number, perDay = 2, perTeam = 2): string[] {
  const ranked = [...candidates].sort((a, b) => interest(b) - interest(a) || a.kickoff - b.kickoff || a.id.localeCompare(b.id));
  const chosen: Candidate[] = [];
  const pass = (dayCap: number, teamCap: number) => {
    for (const c of ranked) {
      if (chosen.length >= count) return;
      if (chosen.includes(c)) continue;
      const day = usDay(c.kickoff);
      if (chosen.filter((x) => usDay(x.kickoff) === day).length >= dayCap) continue;
      const team = (id: string) => chosen.filter((x) => x.awayId === id || x.homeId === id).length;
      if (team(c.awayId) >= teamCap || team(c.homeId) >= teamCap) continue;
      chosen.push(c);
    }
  };
  pass(perDay, perTeam);
  pass(perDay + 1, perTeam + 1);
  pass(Infinity, Infinity);
  return chosen.sort((a, b) => a.kickoff - b.kickoff || a.id.localeCompare(b.id)).map((c) => c.id);
}
