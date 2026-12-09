import { useEffect, useRef, useState } from 'react';
import type { LeagueId } from '../../../shared/leagues';
import { Button } from '../ds';
import type { Me } from '../lib/api';
import { config, t } from '../lib/i18n';
import { LEAGUES } from '../../../shared/leagues';
import { markNewsSeen, shouldShowNews } from '../lib/news';
import { go } from '../lib/router';
import { LeagueLogo } from './LeaguePicker';

const LOGOS: LeagueId[] = ['nfl', 'nba', 'nhl'];

/** What's new (several leagues), once per phone, to those coming back after the update. */
export function WhatsNew({ me }: { me: Me }) {
  const [open, setOpen] = useState(() => shouldShowNews({ isAdmin: me.isAdmin, several: config.leagues.length > 1 }));
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    markNewsSeen();
    setOpen(false);
  };
  if (!open) return null;

  const points = [
    [t.app.newsSwitchTitle, t.app.newsSwitch],
    [t.app.newsMineTitle, t.app.newsMine],
    [t.app.newsStandingsTitle, t.app.newsStandings]
  ];
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="news-title" onClose={close} onClick={(e) => e.target === ref.current && close()}>
      <div className="sheet-body">
        <div className="news-logos" aria-hidden>
          {LOGOS.map((id) => (
            <LeagueLogo key={id} id={id} size={44} />
          ))}
        </div>
        <h2 id="news-title" className="h1" style={{ textAlign: 'center', margin: 0 }}>
          {t.app.newsTitle}
        </h2>
        <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 15 }}>
          {t.app.newsIntro}
        </p>
        <ul className="news-points">
          {points.map(([title, text]) => (
            <li key={title}>
              <b>{title}</b>
              <span className="muted">{text}</span>
            </li>
          ))}
        </ul>
        <p className="small" style={{ margin: 0, textAlign: 'center' }}>
          {me.isAdmin ? t.app.newsAdmin : t.app.newsMember(new Intl.ListFormat(t.common.locale, { type: 'conjunction' }).format(config.leagues.map((id) => LEAGUES[id].name)))}
        </p>
        {me.isAdmin && (
          <Button
            block
            onClick={() => {
              close();
              go('admin');
            }}
          >
            {t.app.newsAdminButton}
          </Button>
        )}
        <Button block variant={me.isAdmin ? 'secondary' : 'primary'} onClick={close}>
          {t.app.newsOk}
        </Button>
      </div>
    </dialog>
  );
}
