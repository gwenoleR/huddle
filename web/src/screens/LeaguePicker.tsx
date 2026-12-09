import { useEffect, useRef, useState } from 'react';
import { LEAGUES, type LeagueId } from '../../../shared/leagues';
import { Button } from '../ds';
import { config, league, switchLeague, switchableLeagues, t } from '../lib/i18n';

const ALL = Object.keys(LEAGUES) as LeagueId[];

/** A league's logo, served by the server (light and dark versions, the theme shows one); nothing if missing. */
export function LeagueLogo({ id, size }: { id: LeagueId; size: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const img = (dark: boolean) => (
    <img className={dark ? 'league-logo-dark' : 'league-logo-light'} src={`/logos/leagues/${id}${dark ? '-dark' : ''}.png`} alt="" width={size} height={size} onError={() => setFailed(true)} />
  );
  return (
    <span className="league-logo" style={{ width: size, height: size }} aria-hidden>
      {img(false)}
      {img(true)}
    </span>
  );
}

/** One league as a card: name, a line about it, and a check when selected. */
function LeagueOption({ id, on, onClick }: { id: LeagueId; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className="league-option" aria-pressed={on} onClick={onClick}>
      <span className="league-option-logo">
        <LeagueLogo id={id} size={40} />
      </span>
      <span className="league-option-name">{LEAGUES[id].name}</span>
      <span className="league-option-blurb">{t.common.leagueBlurb[id]}</span>
      <span className="league-option-check" aria-hidden>
        {on && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </button>
  );
}

/** The leagues a group plays: one card per league, any number of them ticked (group creation, admin). */
export function LeaguePicker({ value, onChange }: { value: LeagueId[]; onChange: (ids: LeagueId[]) => void }) {
  // Kept in the order of LEAGUES, whatever the order of the clicks.
  const toggle = (id: LeagueId) => onChange(ALL.filter((x) => (x === id ? !value.includes(x) : value.includes(x))));
  return (
    <div className="league-picker" role="group">
      {ALL.map((id) => (
        <LeagueOption key={id} id={id} on={value.includes(id)} onClick={() => toggle(id)} />
      ))}
    </div>
  );
}

/** Leagues I play, in my profile: one chip per league of the group, at least one ticked. */
export function MyLeagues({ value, onChange, busy }: { value: LeagueId[]; onChange: (ids: LeagueId[]) => void; busy?: boolean }) {
  return (
    <div className="league-chips" role="group" aria-label={t.profile.myLeagues}>
      {config.leagues.map((id) => {
        const on = value.includes(id);
        return (
          <button
            key={id}
            type="button"
            className="league-chip"
            aria-pressed={on}
            disabled={busy || (on && value.length === 1)}
            onClick={() => onChange(config.leagues.filter((x) => (x === id ? !on : value.includes(x))))}
          >
            <LeagueLogo id={id} size={20} />
            {LEAGUES[id].name}
          </button>
        );
      })}
    </div>
  );
}

/** Stay on the standings when switching from there; the games otherwise. */
const sameScreen = () => (location.hash.startsWith('#/standings') ? '#/standings' : '#/matches');

/**
 * In the screen headers (Matches, Standings), when the group plays several leagues: the league in use,
 * which opens a sheet to pick another one.
 */
export function LeagueSwitch() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);

  const leagues = switchableLeagues();
  if (leagues.length < 2) return null;
  return (
    <>
      <button type="button" className="league-switch" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <LeagueLogo id={league.id} size={18} />
        {league.name}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <dialog ref={ref} className="sheet" aria-labelledby="league-sheet-title" onClose={() => setOpen(false)} onClick={(e) => e.target === ref.current && setOpen(false)}>
        {open && (
          <div className="sheet-body">
            <h2 id="league-sheet-title" className="h1">
              {t.profile.leagueSheetTitle}
            </h2>
            <div className="league-picker" style={{ alignSelf: 'stretch' }}>
              {leagues.map((id) => (
                <LeagueOption key={id} id={id} on={league.id === id} onClick={() => (league.id === id ? setOpen(false) : switchLeague(id, sameScreen()))} />
              ))}
            </div>
            <Button variant="secondary" block onClick={() => setOpen(false)}>
              {t.profile.leagueSheetClose}
            </Button>
          </div>
        )}
      </dialog>
    </>
  );
}
