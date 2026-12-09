/**
 * End-of-season bonus: before the first playoff game, everyone picks both conference champions and
 * the title winner, plus a tiebreaker number. NFL: AFC, NFC, Super Bowl winner and its total points,
 * before the Wild Card. NBA: East, West, NBA champion and the number of games in the Finals, before
 * the play-in. Scoring and activation are set by the admin (meta table); picks stay secret until kickoff.
 * The afc/nfc/sb names are the league's first conference, second conference and title.
 */
import { inLeague, league, leagueId, leagueKey } from './league';
import type { BonusPhase, BonusReveal, BonusSettingsDto } from '../shared/api';
import { currentSeason } from './config';
import { db, getMeta, setMeta } from './db';
import { fetchStandings } from './espn';
import { titleSeries } from './sync';

export type { BonusPhase, BonusReveal };
/** Activation, scoring and reveal moment, set by the admin. */
export type BonusSettings = BonusSettingsDto;

const DEFAULTS: BonusSettings = { enabled: true, points: { afc: 3, nfc: 3, sb: 5 }, reveal: 'wildcard' };

export function bonusSettings(): BonusSettings {
  // A league without the bonus (NBA, NHL for now): always off.
  if (!league.bonus) return { ...DEFAULTS, enabled: false };
  try {
    const s = JSON.parse(getMeta(leagueKey('bonus_settings')) ?? 'null');
    if (s) return { enabled: !!s.enabled, points: { ...DEFAULTS.points, ...s.points }, reveal: s.reveal === 'superbowl' ? 'superbowl' : 'wildcard' };
  } catch {
    /* unreadable settings: use defaults */
  }
  return DEFAULTS;
}

export function saveBonusSettings(s: BonusSettings) {
  setMeta(leagueKey('bonus_settings'), JSON.stringify(s));
}

/** Each conference's qualified teams (NFL 7; NBA 10, play-in included), with their seed, frozen at the end of the regular season. */
export interface BonusField {
  afc: { teamId: string; seed: number }[];
  nfc: { teamId: string; seed: number }[];
}

export function bonusField(season = currentSeason()): BonusField | null {
  const raw = getMeta(leagueKey(`bonus_field:${season}`));
  return raw ? (JSON.parse(raw) as BonusField) : null;
}

export interface BonusResult {
  afc: string | null;
  nfc: string | null;
  sb: string | null;
  sbTotal: number | null;
}

export function bonusResult(season = currentSeason()): BonusResult {
  const raw = getMeta(leagueKey(`bonus_result:${season}`));
  return raw ? (JSON.parse(raw) as BonusResult) : { afc: null, nfc: null, sb: null, sbTotal: null };
}

/** Kickoff of the first playoff game (= picks close; NBA: the first play-in game). */
export function bonusLockAt(season = currentSeason()): number | null {
  // Leagues by dates: noted by the sync, even if that game isn't among the kept ones.
  if (league.calendar === 'days') return Number(getMeta(leagueKey(`first_playoff:${season}`))) || null;
  const r = db.prepare(`SELECT MIN(kickoff) AS k FROM games WHERE ${inLeague()} AND season = ? AND playoff = 1`).get(season) as { k: number | null };
  return r.k;
}

export function bonusPhase(now = Date.now(), season = currentSeason()): BonusPhase {
  if (!bonusSettings().enabled) return 'off';
  const lock = bonusLockAt(season);
  if (!bonusField(season) || !lock) return 'waiting';
  return now < lock ? 'open' : 'locked';
}

/** Title game kickoff (Super Bowl; NBA: Finals game 1), if already scheduled. */
export function superBowlKickoff(season = currentSeason()): number | null {
  if (league.calendar === 'days') return titleSeries(season)?.firstKickoff ?? null;
  const r = db.prepare(`SELECT MIN(kickoff) AS k FROM games WHERE ${inLeague()} AND season = ? AND week = ?`).get(season, league.finalWeek) as { k: number | null };
  return r.k;
}

/** When the group's picks become visible (null if not known yet). */
export function bonusRevealAt(season = currentSeason()): number | null {
  return bonusSettings().reveal === 'superbowl' ? superBowlKickoff(season) : bonusLockAt(season);
}

/** Are the picks (and therefore the bonus points) revealed? */
export function bonusRevealed(now = Date.now(), season = currentSeason()): boolean {
  if (bonusPhase(now, season) !== 'locked') return false;
  const at = bonusRevealAt(season);
  return at != null && now >= at;
}

export interface BonusPick {
  playerId: number;
  afc: string;
  nfc: string;
  sb: string;
  sbTotal: number;
}

export function bonusPicks(season = currentSeason()): BonusPick[] {
  return db
    .prepare(`SELECT player_id AS playerId, afc, nfc, sb, sb_total AS sbTotal FROM bonus_picks WHERE ${inLeague()} AND season = ?`)
    .all(season) as unknown as BonusPick[];
}

export function saveBonusPick(p: BonusPick) {
  db.prepare(
    `INSERT INTO bonus_picks (player_id, league, season, afc, nfc, sb, sb_total, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(player_id, league, season) DO UPDATE SET afc = excluded.afc, nfc = excluded.nfc, sb = excluded.sb,
       sb_total = excluded.sb_total, updated_at = excluded.updated_at`
  ).run(p.playerId, leagueId(), currentSeason(), p.afc, p.nfc, p.sb, p.sbTotal, Date.now());
}

/** Bonus points earned per player (0 if the feature is disabled or nothing has been played yet). */
export function bonusPointsByPlayer(season = currentSeason()): Map<number, number> {
  const out = new Map<number, number>();
  const s = bonusSettings();
  // As long as picks are secret, so are bonus points: otherwise the leaderboard would give away who picked what.
  if (!s.enabled || !bonusRevealed(Date.now(), season)) return out;
  const r = bonusResult(season);
  for (const p of bonusPicks(season)) {
    const pts = (r.afc && p.afc === r.afc ? s.points.afc : 0) + (r.nfc && p.nfc === r.nfc ? s.points.nfc : 0) + (r.sb && p.sb === r.sb ? s.points.sb : 0);
    out.set(p.playerId, pts);
  }
  return out;
}

/** Distance from the actual Super Bowl total, to break ties. null until the Super Bowl is played. */
export function tiebreakDistances(season = currentSeason()): Map<number, number> | null {
  if (!bonusSettings().enabled) return null;
  const total = bonusResult(season).sbTotal;
  if (total == null) return null;
  return new Map(bonusPicks(season).map((p) => [p.playerId, Math.abs(p.sbTotal - total)]));
}

/**
 * Called every minute: freezes the qualified teams once the regular season is over and the Wild Cards are known,
 * then records the champions as the playoffs go.
 */
/** The regular season is over and the playoffs are scheduled: the qualified teams can be frozen. */
function regularSeasonOver(season: number): boolean {
  if (league.calendar === 'days') {
    const left = db
      .prepare(`SELECT COUNT(*) AS n FROM games WHERE ${inLeague()} AND season = ? AND playoff = 0 AND status NOT IN ('final', 'postponed')`)
      .get(season) as { n: number };
    return !left.n && bonusLockAt(season) != null;
  }
  const last = db
    .prepare(`SELECT COUNT(*) AS n, SUM(status = 'final') AS f FROM games WHERE ${inLeague()} AND season = ? AND week = ?`)
    .get(season, league.lastRegularWeek) as { n: number; f: number | null };
  const wc = db.prepare(`SELECT COUNT(*) AS n FROM games WHERE ${inLeague()} AND season = ? AND week = ?`).get(season, league.firstPlayoffWeek) as { n: number };
  return !!last.n && last.f === last.n && !!wc.n;
}

export async function bonusTick() {
  const season = currentSeason();
  if (!bonusSettings().enabled) return;

  if (!bonusField()) {
    if (!regularSeasonOver(season)) return;
    const s = await fetchStandings(season);
    // Everyone still in the race: playoff teams, and the play-in ones (NBA).
    const full = league.playoffs.teamsPerConference + league.playoffs.playIn;
    // afc/nfc: the league's first and second conference, in ESPN's order (AFC, NFC / East, West).
    const confTeams = (i: number) =>
      (s.conferences[i]?.divisions ?? [])
        .flatMap((d) => d.teams)
        .filter((t) => t.seed != null && t.seed <= full)
        .map((t) => ({ teamId: t.teamId, seed: t.seed! }))
        .sort((a, b) => a.seed - b.seed);
    const field = { afc: confTeams(0), nfc: confTeams(1) };
    if (field.afc.length !== full || field.nfc.length !== full) return; // standings not yet up to date at ESPN
    setMeta(leagueKey(`bonus_field:${season}`), JSON.stringify(field));
    console.log('[bonus] qualified teams frozen, picks are open');
    return;
  }

  const field = bonusField()!;
  const afcIds = new Set(field.afc.map((t) => t.teamId));
  const nfcIds = new Set(field.nfc.map((t) => t.teamId));
  const winnerId = (g: { winner: string | null; away_id: string; home_id: string }) =>
    g.winner === 'away' ? g.away_id : g.winner === 'home' ? g.home_id : null;

  const result: BonusResult = { afc: null, nfc: null, sb: null, sbTotal: null };
  if (league.calendar === 'days') {
    // NBA: the two Finals teams are the conference champions; the tiebreaker is the number of games.
    const series = titleSeries(season);
    for (const id of series?.teams ?? []) {
      if (afcIds.has(id)) result.afc = id;
      if (nfcIds.has(id)) result.nfc = id;
    }
    if (series?.winner) {
      result.sb = series.winner;
      result.sbTotal = series.played.length;
    }
    const next = JSON.stringify(result);
    if (getMeta(leagueKey(`bonus_result:${season}`)) !== next) setMeta(leagueKey(`bonus_result:${season}`), next);
    return;
  }
  const finals = db
    .prepare(`SELECT week, winner, away_id, home_id, away_score, home_score FROM games WHERE ${inLeague()} AND season = ? AND week IN (?, ?) AND status = 'final'`)
    .all(season, league.semiFinalWeek, league.finalWeek) as { week: number; winner: string | null; away_id: string; home_id: string; away_score: number; home_score: number }[];
  for (const g of finals) {
    const w = winnerId(g);
    if (g.week === league.semiFinalWeek && w) {
      if (afcIds.has(w)) result.afc = w;
      if (nfcIds.has(w)) result.nfc = w;
    }
    if (g.week === league.finalWeek) {
      result.sb = w;
      result.sbTotal = g.away_score + g.home_score;
    }
  }
  // Both Super Bowl finalists are also the conference champions (in case the conference final is missing).
  const sbGame = db.prepare(`SELECT away_id, home_id FROM games WHERE ${inLeague()} AND season = ? AND week = ?`).get(season, league.finalWeek) as
    | { away_id: string; home_id: string }
    | undefined;
  if (sbGame) {
    for (const id of [sbGame.away_id, sbGame.home_id]) {
      if (afcIds.has(id)) result.afc ??= id;
      if (nfcIds.has(id)) result.nfc ??= id;
    }
  }
  const prev = getMeta(leagueKey(`bonus_result:${season}`));
  const next = JSON.stringify(result);
  if (prev !== next) setMeta(leagueKey(`bonus_result:${season}`), next);
}
