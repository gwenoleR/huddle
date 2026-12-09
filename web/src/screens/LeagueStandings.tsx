import { type ReactNode, useState } from 'react';
import { Button } from '../ds';
import { type LeagueTeamRow } from '../lib/api';
import { openTeam } from '../lib/teamSheet';
import { useLeagueStandings } from '../lib/data';
import { Loading } from './shared';
import { league, t } from '../lib/i18n';


/**
 * Where the i-th seed (0-based) stands: in the playoffs, in the play-in (NBA 7th–10th), or out.
 * Read at render time: `league` is set once the instance's settings are loaded, after this file.
 */
function zone(i: number): 'playoffs' | 'playIn' | 'out' {
  const { teamsPerConference: spots, playIn } = league.playoffs;
  return i < spots ? 'playoffs' : i < spots + playIn ? 'playIn' : 'out';
}

/** The record, and the points on their own line below it when the league counts them (NHL: « 21-9-3 · 45 pts »). */
function Record({ value }: { value: string }) {
  const [record, points] = value.split(' · ');
  return (
    <span className="lg-rec">
      {record}
      {points && <small className="lg-pts">{points}</small>}
    </span>
  );
}

/** League standings: the playoff race by conference, or the divisions. */
export function LeagueStandings({ theme, tabs }: { theme: 'dark' | 'light'; tabs: ReactNode }) {
  const q = useLeagueStandings();
  const d = q.data;
  const error = d ? null : q.error?.message ?? null;
  const [view, setView] = useState<'race' | 'divisions'>(() => {
    try {
      return localStorage.getItem('nfl-view') === 'divisions' ? 'divisions' : 'race';
    } catch {
      return 'race';
    }
  });

  function choose(v: 'race' | 'divisions') {
    setView(v);
    try {
      localStorage.setItem('nfl-view', v);
    } catch {
      /* never mind */
    }
  }

  const logo = (row: LeagueTeamRow) => (theme === 'dark' ? row.team.logoDark : row.team.logo);

  return (
    <div className="screen-inner">
      <header className="head" style={{ gap: 12, paddingBottom: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="eyebrow">{t.team.standingsEyebrow(d?.season ?? '', league.name)}</span>
          <h1 className="h1">{t.team.standingsTitle}</h1>
        </div>
        {tabs}
        <div className="segmented">
          <Button variant={view === 'race' ? 'primary' : 'secondary'} onClick={() => choose('race')}>
            {t.team.race}
          </Button>
          <Button variant={view === 'divisions' ? 'primary' : 'secondary'} onClick={() => choose('divisions')}>
            {t.team.divisions}
          </Button>
        </div>
      </header>

      <main className="stack" style={{ gap: 16 }}>
        {error && <p className="error-box card">{error}</p>}
        {!d && !error && <Loading />}

        {d && view === 'race' && (
          <>
            {d.conferences.map((c) => (
              <section key={c.abbr} className="card lg-card">
                <h2 className="lg-title">{c.abbr}</h2>
                <ol className="lg-list">
                  {c.seeds.map((row, i) => (
                    <li key={row.teamId} className={zone(i) === 'playIn' ? 'lg-playin' : zone(i) === 'out' ? 'lg-out' : undefined}>
                      {i === league.playoffs.teamsPerConference && <div className="lg-cut">{t.team.playoffLine}</div>}
                      {league.playoffs.playIn > 0 && i === league.playoffs.teamsPerConference + league.playoffs.playIn && (
                        <div className="lg-cut lg-cut-playin">{t.team.playInLine}</div>
                      )}
                      <button type="button" className="lg-row" onClick={() => openTeam(row.team.abbr)}>
                        <span className="lg-rank">{row.seed ?? i + 1}</span>
                        <img src={logo(row)} alt="" width={28} height={28} loading="lazy" />
                        <span className="lg-name">
                          <b>{row.team.name}</b>
                          <span className="muted small">
                            {i < league.playoffs.divisionWinners
                              ? t.team.divisionWinner(row.division)
                              : i < league.playoffs.teamsPerConference && league.playoffs.divisionWinners
                                ? t.team.wildCard
                                : zone(i) === 'playIn'
                                  ? `${t.team.playIn} · ${row.division}`
                                  : row.division}
                            {row.clinch === 'in' ? ` · ${t.team.clinched}` : row.clinch === 'out' ? ` · ${t.team.eliminated}` : ''}
                          </span>
                        </span>
                        <Record value={row.record} />
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
            <p className="muted small" style={{ margin: 0 }}>
              {t.league.raceHelp}
            </p>
          </>
        )}

        {d && view === 'divisions' && (
          <>
            {d.conferences.flatMap((c) =>
              c.divisions.map((div) => (
                <section key={div.name} className="card lg-card">
                  <div className="lg-div-head">
                    <h2 className="lg-title">{div.name}</h2>
                    <span className="muted small lg-cols">
                      <span>{t.team.colRecord}</span>
                      <span>{t.team.colStreak}</span>
                      <span>{t.team.colDiff}</span>
                    </span>
                  </div>
                  <ol className="lg-list">
                    {div.teams.map((row) => (
                      <li key={row.teamId}>
                        <button type="button" className="lg-row" onClick={() => openTeam(row.team.abbr)}>
                          <span className="lg-rank">{row.divRank}</span>
                          <img src={logo(row)} alt="" width={28} height={28} loading="lazy" />
                          <span className="lg-name">
                            <b>{row.team.name}</b>
                            <span className="muted small">
                              {t.team.seed(row.seed, c.abbr, row.seed ? zone(row.seed - 1) : 'out')}
                              {row.clinch === 'in' ? ` · ${t.team.clinched}` : row.clinch === 'out' ? ` · ${t.team.eliminated}` : ''}
                            </span>
                          </span>
                          <span className="lg-cols">
                            <Record value={row.record} />
                            <span>{row.streak ?? '–'}</span>
                            <span className={row.diff?.startsWith('+') ? 'lg-plus' : row.diff?.startsWith('-') ? 'lg-minus' : undefined}>
                              {row.diff ?? '–'}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))
            )}
            <p className="muted small" style={{ margin: 0 }}>
              {t.team.divisionsHelp}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
