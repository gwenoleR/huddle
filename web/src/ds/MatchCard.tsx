import type { ReactNode } from 'react';
import { AvatarStack } from './Avatar';
import { cx } from './cx';
import { StatusPill } from './StatusPill';
import { TeamBadge } from './TeamBadge';
import type { Side, Team, MatchStatus } from './types';
import './MatchCard.css';
import { t } from '../lib/i18n';

export function PickSplit({
  away,
  home,
  awayPickers = [],
  homePickers = [],
  max,
  emptyText
}: {
  away: Team;
  home: Team;
  awayPickers?: string[];
  homePickers?: string[];
  max?: number;
  emptyText?: string;
}) {
  const tot = awayPickers.length + homePickers.length;
  const pa = tot ? Math.round((awayPickers.length * 100) / tot) : 50;
  return (
    <div className={cx('pr-split', !tot && 'pr-split-empty')}>
      <div className="pr-split-labels">
        <span className="pr-split-lab">
          <b className="pr-a">{awayPickers.length}</b> {away.abbr}
        </span>
        {!tot && <span className="pr-split-none">{emptyText ?? t.ds.nobodyPicked}</span>}
        <span className="pr-split-lab">
          {home.abbr} <b className="pr-b">{homePickers.length}</b>
        </span>
      </div>
      <div
        className="pr-split-bar"
        role="img"
        aria-label={t.ds.splitLabel(awayPickers.length, away.name, homePickers.length, home.name)}
      >
        <span className="pr-split-a" style={{ width: `${pa}%` }} />
        <span className="pr-split-b" style={{ width: `${100 - pa}%` }} />
      </div>
      {tot > 0 && (
        <div className="pr-split-people">
          <AvatarStack list={awayPickers} side="a" max={max} />
          <AvatarStack list={homePickers} side="b" max={max} />
        </div>
      )}
    </div>
  );
}

export function MatchCard({
  away,
  home,
  kickoff,
  status = 'open',
  statusText,
  myPick,
  score,
  awayPickers,
  homePickers,
  onPick,
  footer,
  emptyText
}: {
  away: Team;
  home: Team;
  kickoff: string;
  status?: MatchStatus;
  statusText?: string;
  myPick?: Side | null;
  score?: { away: number; home: number } | null;
  awayPickers?: string[];
  homePickers?: string[];
  onPick?: (side: Side) => void;
  /** App addition: link to the match page below the pick split. */
  footer?: ReactNode;
  /** Pick split text when nobody has picked. */
  emptyText?: string;
}) {
  const canPick = status === 'open' && !!onPick;
  const winner = score && status === 'final' ? (score.away > score.home ? 'away' : score.home > score.away ? 'home' : null) : null;
  const verdict = status === 'final' && myPick ? (winner === myPick ? 'win' : 'loss') : null;

  const side = (key: Side, team: Team) => {
    const picked = myPick === key;
    const lost = winner && winner !== key;
    return (
      <button
        type="button"
        className={cx('pr-side', picked && 'pr-side-picked', lost && 'pr-side-lost', canPick && 'pr-side-live')}
        disabled={!canPick}
        aria-pressed={picked}
        aria-label={t.ds.sideLabel(team.name, picked)}
        onClick={canPick ? () => onPick!(key) : undefined}
      >
        <TeamBadge team={team} size="lg" />
        <span className="pr-side-abbr">{team.abbr}</span>
        <span className="pr-side-name">{team.name}</span>
        <span className={cx('pr-mine', !picked && 'pr-mine-off')}>{t.ds.myPick}</span>
      </button>
    );
  };

  return (
    <article className={cx('pr-match', verdict && `pr-match-${verdict}`)}>
      <header className="pr-match-head">
        <StatusPill status={verdict ?? status}>{verdict ? undefined : statusText}</StatusPill>
        <span className="pr-kick">{kickoff}</span>
      </header>
      <div className="pr-match-body">
        {side('away', away)}
        <div className="pr-mid">
          {score ? (
            <span className="pr-score">
              {score.away}
              <span className="pr-score-sep">–</span>
              {score.home}
            </span>
          ) : (
            <span className="pr-at">@</span>
          )}
        </div>
        {side('home', home)}
      </div>
      <PickSplit away={away} home={home} awayPickers={awayPickers} homePickers={homePickers} emptyText={emptyText} />
      {footer}
    </article>
  );
}

/**
 * One-line match card, for leagues with many games a week (NBA, NHL): the two teams to tap, the
 * score or kickoff time in between, a link to the match page, and a thin bar of the group's picks.
 * About 60 px tall, so a whole night fits on screen.
 */
export function MiniMatchCard({
  away,
  home,
  kickoff,
  status = 'open',
  statusText,
  myPick,
  score,
  awayPickers = [],
  homePickers = [],
  onPick,
  href,
  linkLabel
}: {
  away: Team;
  home: Team;
  /** Kickoff time (« 01:30 »): the day is the section's. */
  kickoff: string;
  status?: MatchStatus;
  statusText?: string;
  myPick?: Side | null;
  score?: { away: number; home: number } | null;
  awayPickers?: string[];
  homePickers?: string[];
  onPick?: (side: Side) => void;
  /** Match page. */
  href: string;
  linkLabel: string;
}) {
  const canPick = status === 'open' && !!onPick;
  const winner = score && status === 'final' ? (score.away > score.home ? 'away' : score.home > score.away ? 'home' : null) : null;
  const verdict = status === 'final' && myPick ? (winner === myPick ? 'win' : 'loss') : null;
  const tot = awayPickers.length + homePickers.length;
  const pa = tot ? Math.round((awayPickers.length * 100) / tot) : 50;

  const side = (key: Side, team: Team) => {
    const picked = myPick === key;
    return (
      <button
        type="button"
        className={cx('pr-mini-side', `pr-mini-${key}`, picked && 'pr-side-picked', winner && winner !== key && 'pr-side-lost', canPick && 'pr-side-live')}
        disabled={!canPick}
        aria-pressed={picked}
        aria-label={t.ds.sideLabel(team.name, picked)}
        onClick={canPick ? () => onPick!(key) : undefined}
      >
        <TeamBadge team={team} size="sm" />
        <span className="pr-mini-abbr">{team.abbr}</span>
      </button>
    );
  };

  return (
    <article className={cx('pr-mini', verdict && `pr-match-${verdict}`, status === 'live' && 'pr-mini-on')}>
      {side('away', away)}
      <div className="pr-mini-mid">
        {score ? (
          <span className="pr-mini-score">
            {score.away}
            <span className="pr-score-sep">–</span>
            {score.home}
          </span>
        ) : (
          <span className="pr-mini-time">{kickoff}</span>
        )}
        {statusText && status !== 'open' && <span className="pr-mini-status">{statusText}</span>}
      </div>
      {side('home', home)}
      <a className="pr-mini-go" href={href} aria-label={linkLabel}>
        ›
      </a>
      {/* Always there (grey while nobody has picked): the card keeps its height when the first pick comes. */}
      <div
        className={cx('pr-mini-bar', !tot && 'pr-mini-bar-empty')}
        role="img"
        aria-label={tot ? t.ds.splitLabel(awayPickers.length, away.name, homePickers.length, home.name) : t.ds.nobodyPicked}
      >
        <span className="pr-split-a" style={{ width: `${pa}%` }} />
        <span className="pr-split-b" style={{ width: `${100 - pa}%` }} />
      </div>
    </article>
  );
}
