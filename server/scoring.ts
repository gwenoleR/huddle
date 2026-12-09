import type { AwardDto, LeaderboardDto, LiveRow, ProfileDto, RecapDto, StandingRow } from '../shared/api';
import { POINTS_PLAYOFFS, POINTS_REGULAR, currentSeason, t, weekLabel } from './config';
import { db, startWeek } from './db';
import { inLeague } from './league';
import { bonusPicks, bonusPointsByPlayer, bonusResult, bonusSettings, tiebreakDistances } from './bonus';

export type { LiveRow, StandingRow };
export type WeekResult = ProfileDto['weeks'][number];
export type Award = AwardDto;
export type LiveProjection = NonNullable<LeaderboardDto['live']>;
export type Recap = RecapDto;

/** Scoring: POINTS_REGULAR per correct pick in the regular season (1), POINTS_PLAYOFFS in the playoffs (2). */
export const REGULAR_POINTS = POINTS_REGULAR;
export const PLAYOFF_POINTS = POINTS_PLAYOFFS;
/** Points of a correct pick on a game (playoff game or not). */
export const pointsFor = (playoff: boolean | number) => (playoff ? PLAYOFF_POINTS : REGULAR_POINTS);
/** The same rule, for SQL queries (g = the games table). */
const POINTS_SQL = `(CASE WHEN g.playoff THEN ${PLAYOFF_POINTS} ELSE ${REGULAR_POINTS} END)`;

/**
 * A season's standings: points from correct picks (since the first counted week), plus any starting
 * points. For a past season, only those who played in it appear.
 */
export function standings(week?: number, season = currentSeason(), include?: number): StandingRow[] {
  const weekFilter = week ? 'AND g.week = ?' : '';
  const params: number[] = [season, season, startWeek(season), ...(week ? [week] : [])];
  const rows = db
    .prepare(
      `SELECT p.id, p.name, COALESCE(MAX(ps.start_points), 0) AS startPoints,
         COALESCE(SUM(CASE WHEN g.status = 'final' AND k.side = g.winner THEN 1 ELSE 0 END), 0) AS good,
         COALESCE(SUM(CASE WHEN g.status = 'final' AND k.side = g.winner THEN ${POINTS_SQL} ELSE 0 END), 0) AS earned,
         COALESCE(SUM(CASE WHEN g.status = 'final' THEN 1 ELSE 0 END), 0) AS played
       FROM players p
       LEFT JOIN player_seasons ps ON ps.player_id = p.id AND ${inLeague('ps.league')} AND ps.season = ?
       LEFT JOIN picks k ON k.player_id = p.id
       LEFT JOIN games g ON g.id = k.game_id AND ${inLeague('g.league')} AND g.season = ? AND g.week >= ? ${weekFilter}
       GROUP BY p.id`
    )
    .all(...params) as (Omit<StandingRow, 'rank' | 'points'> & { earned: number })[];

  // Season standings: add the end-of-season bonus; once the Super Bowl is played,
  // the distance from the predicted total points breaks ties (closest goes first).
  const bonus = week ? new Map<number, number>() : bonusPointsByPlayer(season);
  const tie = week ? null : tiebreakDistances(season);
  const past = season !== currentSeason();
  const playing = new Set((db.prepare(`SELECT player_id FROM player_leagues WHERE ${inLeague()}`).all() as { player_id: number }[]).map((r) => r.player_id));
  const withPoints = rows
    .map(({ earned, ...r }) => {
      const b = bonus.get(r.id) ?? 0;
      return { ...r, bonus: b, points: (week ? 0 : r.startPoints) + earned + b, tie: tie ? tie.get(r.id) ?? Infinity : 0 };
    })
    // Current season: those who play the league. Past season: those who played in it.
    // `include`: a player's own profile, even in a league they left.
    .filter((r) => r.id === include || (past ? r.played > 0 || r.startPoints > 0 || r.bonus > 0 : playing.has(r.id)));
  withPoints.sort((a, b) => b.points - a.points || a.tie - b.tie || a.name.localeCompare(b.name, t.common.locale));
  // Tied ranks: 1, 2, 2, 4
  const same = (x: (typeof withPoints)[number], y: (typeof withPoints)[number]) => x.points === y.points && x.tie === y.tie;
  const ranked: StandingRow[] = [];
  withPoints.forEach(({ tie: _tie, ...r }, i) => {
    const rank = i > 0 && same(withPoints[i - 1], withPoints[i]) ? ranked[i - 1].rank : i + 1;
    ranked.push({ ...r, rank });
  });
  return ranked;
}

export function weeklyResults(playerId: number): WeekResult[] {
  return (
    db
      .prepare(
        `SELECT g.week,
           SUM(CASE WHEN k.side = g.winner THEN 1 ELSE 0 END) AS good,
           COUNT(*) AS finals
         FROM games g
         LEFT JOIN picks k ON k.game_id = g.id AND k.player_id = ?
         WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final'
         GROUP BY g.week ORDER BY g.week DESC`
      )
      .all(playerId, currentSeason(), startWeek()) as { week: number; good: number; finals: number }[]
  ).map((r) => ({ ...r, good: r.good ?? 0, label: weekLabel(r.week) }));
}

/** Number of correct picks in a row, from the most recent final game backwards. */
export function streak(playerId: number): number {
  const rows = db
    .prepare(
      `SELECT k.side = g.winner AS ok FROM picks k JOIN games g ON g.id = k.game_id
       WHERE k.player_id = ? AND ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final'
       ORDER BY g.kickoff DESC`
    )
    .all(playerId, currentSeason(), startWeek()) as { ok: number }[];
  let n = 0;
  for (const r of rows) {
    if (!r.ok) break;
    n++;
  }
  return n;
}

/** The season's trophies, in display order. Only final games count. */
type TrophyId = keyof typeof t.trophies;
const TROPHY_IDS: TrophyId[] = ['best-week', 'sniper', 'streak', 'contrarian', 'heart', 'black-cat', 'last-minute', 'nostradamus'];

/** Computes each trophy: the winner and a detail line, or null if nobody deserves it yet. */
function computeTrophy(id: TrophyId, season: number): { who: string; detail: string } | null {
  const args = [season, startWeek(season)] as const;
  switch (id) {
    case 'best-week': {
      const r = db
        .prepare(
          `SELECT p.name, g.week, SUM(CASE WHEN k.side = g.winner THEN 1 ELSE 0 END) AS good, COUNT(*) AS finals
           FROM players p JOIN games g ON ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final'
           LEFT JOIN picks k ON k.game_id = g.id AND k.player_id = p.id
           GROUP BY p.id, g.week ORDER BY good DESC, finals ASC LIMIT 1`
        )
        .get(...args) as { name: string; week: number; good: number; finals: number } | undefined;
      return r && r.good > 0 ? { who: r.name, detail: t.trophies['best-week'].detail(r.good, r.finals, weekLabel(r.week, true)) } : null;
    }
    case 'sniper': {
      const r = db
        .prepare(
          `SELECT p.name, SUM(k.side = g.winner) AS good, COUNT(*) AS played
           FROM picks k JOIN games g ON g.id = k.game_id JOIN players p ON p.id = k.player_id
           WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final'
           GROUP BY p.id HAVING played >= 10 ORDER BY good * 1.0 / played DESC, played DESC LIMIT 1`
        )
        .get(...args) as { name: string; good: number; played: number } | undefined;
      return r ? { who: r.name, detail: t.trophies.sniper.detail(r.good, r.played) } : null;
    }
    case 'streak': {
      const rows = db
        .prepare(
          `SELECT p.name, k.side = g.winner AS ok FROM picks k
           JOIN games g ON g.id = k.game_id JOIN players p ON p.id = k.player_id
           WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final'
           ORDER BY p.id, g.kickoff, g.id`
        )
        .all(...args) as { name: string; ok: number }[];
      let best = { name: '', n: 0 };
      let cur = { name: '', n: 0 };
      for (const r of rows) {
        if (r.name !== cur.name) cur = { name: r.name, n: 0 };
        cur.n = r.ok ? cur.n + 1 : 0;
        if (cur.n > best.n) best = { ...cur };
      }
      return best.n >= 5 ? { who: best.name, detail: t.trophies.streak.detail(best.n) } : null;
    }
    case 'contrarian': {
      const r = db
        .prepare(
          `WITH counts AS (
             SELECT k.game_id, SUM(k.side = 'away') AS a, SUM(k.side = 'home') AS h
             FROM picks k JOIN games g ON g.id = k.game_id
             WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final' GROUP BY k.game_id
           )
           SELECT p.name, COUNT(*) AS n FROM picks k JOIN counts c ON c.game_id = k.game_id JOIN players p ON p.id = k.player_id
           WHERE (k.side = 'away' AND c.a < c.h) OR (k.side = 'home' AND c.h < c.a)
           GROUP BY p.id ORDER BY n DESC LIMIT 1`
        )
        .get(...args) as { name: string; n: number } | undefined;
      return r && r.n > 0 ? { who: r.name, detail: t.trophies.contrarian.detail(r.n) } : null;
    }
    case 'heart':
    case 'black-cat': {
      const lostOnly = id === 'black-cat' ? 'AND k.side != g.winner' : '';
      const r = db
        .prepare(
          `SELECT p.name, t.name AS team, COUNT(*) AS n FROM picks k
           JOIN games g ON g.id = k.game_id JOIN players p ON p.id = k.player_id
           JOIN teams t ON t.league = g.league AND t.id = CASE k.side WHEN 'away' THEN g.away_id ELSE g.home_id END
           WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.status = 'final' ${lostOnly}
           GROUP BY p.id, t.id ORDER BY n DESC LIMIT 1`
        )
        .get(...args) as { name: string; team: string; n: number } | undefined;
      if (!r || r.n < 3) return null;
      return id === 'heart' ? { who: r.name, detail: t.trophies.heart.detail(r.team, r.n) } : { who: r.name, detail: t.trophies['black-cat'].detail(r.team, r.n) };
    }
    case 'last-minute': {
      const r = db
        .prepare(
          `SELECT p.name, COUNT(*) AS n FROM picks k
           JOIN games g ON g.id = k.game_id JOIN players p ON p.id = k.player_id
           WHERE ${inLeague('g.league')} AND g.season = ? AND g.week >= ? AND g.kickoff <= ?
             AND k.updated_at <= g.kickoff AND k.updated_at > g.kickoff - 15 * 60000
           GROUP BY p.id ORDER BY n DESC LIMIT 1`
        )
        .get(...args, Date.now()) as { name: string; n: number } | undefined;
      return r && r.n >= 3 ? { who: r.name, detail: t.trophies['last-minute'].detail(r.n) } : null;
    }
    case 'nostradamus': {
      const res = bonusResult(season);
      if (!res.sb || res.sbTotal == null) return null;
      const best = bonusPicks(season)
        .filter((p) => p.sb === res.sb)
        .sort((a, b) => Math.abs(a.sbTotal - res.sbTotal!) - Math.abs(b.sbTotal - res.sbTotal!))[0];
      if (!best) return null;
      const name = (db.prepare('SELECT name FROM players WHERE id = ?').get(best.playerId) as { name: string }).name;
      const team = (db.prepare(`SELECT name FROM teams WHERE ${inLeague()} AND id = ?`).get(res.sb) as { name: string } | undefined)?.name ?? '?';
      const gap = Math.abs(best.sbTotal - res.sbTotal);
      return { who: name, detail: t.league.bonus.nostradamusDetail(team, best.sbTotal, gap) };
    }
  }
  return null;
}

/** All of a season's trophies, awarded or not (who = null), for the season recap. */
export function awards(season = currentSeason()): Award[] {
  // Nostradamus only exists if the end-of-season bonus is enabled.
  const on = bonusSettings().enabled;
  return TROPHY_IDS.filter((id) => on || id !== 'nostradamus').map((id) => {
    const won = computeTrophy(id, season);
    const { title, rule } = t.trophies[id];
    // Nostradamus names the title game: its rule is in the league's texts.
    return { id, title, rule: rule ?? t.league.bonus.nostradamusRule, who: won?.who ?? null, detail: won?.detail ?? null };
  });
}

// ---------- Live standings ----------

/** Ranks with ties (1, 2, 2, 4) over a list already sorted by descending points. */
function competitionRanks(points: number[]): number[] {
  return points.map((p, i) => points.indexOf(p) + 1);
}

/** "If it ends like this": adds the points of live games based on the current score. */
export function liveProjection(): LiveProjection | null {
  const live = db
    .prepare(
      `SELECT id, week, playoff, away_score AS a, home_score AS h FROM games
       WHERE ${inLeague()} AND season = ? AND week >= ? AND status = 'live'`
    )
    .all(currentSeason(), startWeek()) as { id: string; week: number; playoff: number; a: number | null; h: number | null }[];
  if (!live.length) return null;

  const base = standings();
  const extra = new Map<number, { pts: number; winning: number; losing: number }>(base.map((r) => [r.id, { pts: 0, winning: 0, losing: 0 }]));
  const pickStmt = db.prepare('SELECT player_id, side FROM picks WHERE game_id = ?');
  for (const g of live) {
    const leading = (g.a ?? 0) > (g.h ?? 0) ? 'away' : (g.h ?? 0) > (g.a ?? 0) ? 'home' : null;
    for (const p of pickStmt.all(g.id) as { player_id: number; side: string }[]) {
      const e = extra.get(p.player_id);
      if (!e || !leading) continue;
      if (p.side === leading) {
        e.pts += pointsFor(g.playoff);
        e.winning++;
      } else e.losing++;
    }
  }

  const rows = base
    .map((r) => {
      const e = extra.get(r.id)!;
      return { ...r, projected: r.points + e.pts, winning: e.winning, losing: e.losing, projectedRank: 0 };
    })
    .sort((x, y) => y.projected - x.projected || x.name.localeCompare(y.name, t.common.locale));
  const ranks = competitionRanks(rows.map((r) => r.projected));
  rows.forEach((r, i) => (r.projectedRank = ranks[i]));
  return { games: live.length, rows };
}

// ---------- Weekly recap ----------

/** Latest week with at least one final game (since the start week). */
export function latestRecapWeek(): number | null {
  const row = db
    .prepare(`SELECT MAX(week) AS w FROM games WHERE ${inLeague()} AND season = ? AND week >= ? AND status = 'final'`)
    .get(currentSeason(), startWeek()) as { w: number | null };
  return row.w;
}

export function recap(week: number): Recap {
  const counts = db
    .prepare(`SELECT COUNT(*) AS total, SUM(status = 'final') AS finals FROM games WHERE ${inLeague()} AND season = ? AND week = ?`)
    .get(currentSeason(), week) as { total: number; finals: number | null };
  const season = new Map(standings().map((r) => [r.id, r]));
  const rows = standings(week).map((r) => ({ ...r, seasonPoints: season.get(r.id)!.points, seasonRank: season.get(r.id)!.rank }));

  // The blunder: the final game with the most wrong picks.
  const games = db
    .prepare(
      `SELECT g.id, g.winner, g.away_score AS a, g.home_score AS h, ta.name AS away, th.name AS home
       FROM games g JOIN teams ta ON ta.league = g.league AND ta.id = g.away_id JOIN teams th ON th.league = g.league AND th.id = g.home_id
       WHERE ${inLeague('g.league')} AND g.season = ? AND g.week = ? AND g.status = 'final' AND g.winner IN ('away', 'home')`
    )
    .all(currentSeason(), week) as { id: string; winner: 'away' | 'home'; a: number; h: number; away: string; home: string }[];
  const pickStmt = db.prepare('SELECT k.side, p.name FROM picks k JOIN players p ON p.id = k.player_id WHERE k.game_id = ?');
  let blunder: Recap['blunder'] = null;
  for (const g of games) {
    const picks = pickStmt.all(g.id) as { side: string; name: string }[];
    const wrong = picks.filter((p) => p.side !== g.winner).map((p) => p.name);
    if (!wrong.length) continue;
    const better = !blunder || wrong.length > blunder.wrong.length || (wrong.length === blunder.wrong.length && picks.length < blunder.total);
    if (better)
      blunder = {
        away: g.away,
        home: g.home,
        awayScore: g.a,
        homeScore: g.h,
        wrongTeam: g.winner === 'away' ? g.home : g.away,
        wrong,
        total: picks.length
      };
  }

  return {
    week,
    label: weekLabel(week, true),
    complete: counts.total > 0 && counts.finals === counts.total,
    finals: counts.finals ?? 0,
    total: counts.total,
    rows,
    blunder
  };
}
