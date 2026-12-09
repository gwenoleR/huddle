# Changelog

All notable changes, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and versions follow [Semantic Versioning](https://semver.org/): a major version may need an action
from whoever hosts the app (it is always spelled out here), minor and patch versions never do.

## [Unreleased]

## [2.0.0] - 2026-12-09

Huddle 2.0: one group, several leagues. The NFL, the NBA and the NHL can now be played in the same
app, each with its own standings; everyone switches from a button at the top of the screen and keeps
the leagues they care about.

Nothing to do: your group keeps playing its league, and its admin can add others from the
Administration page. The database is upgraded on startup (migrations 7 and 8) and can't be opened by
1.x afterwards. If your compose file pins `:1`, move to `:2` (or `latest`) to get this version.

### Added
- One group, several leagues: when creating the group, its admin picks the leagues it plays (NFL, NBA,
  NHL, any mix), and can change them later in the admin. Everyone switches league from the league
  button at the top of the Matches and Standings screens (it opens the list of the group's leagues);
  each phone remembers its league, with its own games, standings and bonus. League logos (light and
  dark) are downloaded once and served by the server.
- My leagues (profile): everyone plays every league of the group to start with, and can leave one; you
  only show in the standings of the leagues you play and only get their notifications (picking a game
  of a league brings you back). When the group plays several leagues, notifications name their league
  and open the app on it.
- A "what's new" sheet, once per phone, for those coming back after the update: the new leagues, how
  to switch, "My leagues". The admin gets it right away, with a button to choose the group's leagues;
  the others once the group plays several leagues.

### Changed
- The database now records each game's, team's, bonus pick's and starting points' league, and the
  settings that belong to a league (bonus, start week, headline games…) are kept per league: the
  groundwork for running several leagues in one instance. Existing data is moved to the instance's
  league on startup (migration 7); nothing changes on screen.
- The server can run several leagues at once: each request works on the league the app asks for
  (`X-League` header) among those the group plays (`/api/admin/leagues`, the instance's `LEAGUE` by
  default), and the sync, bonus and notifications go through each of them in turn. Team logos move to
  one folder per league (`logos/nfl/`…) and cached ESPN data is kept per league.

## [1.3.0] - 2026-12-09

Huddle now runs NBA and NHL groups too: set `LEAGUE=nba` or `LEAGUE=nhl` on a new instance. Nothing
to do for existing ones: the NFL stays the default and updates without any change.

### Added
- NBA: set `LEAGUE=nba` for an NBA instance (one league per instance, NFL by default). Games are
  counted in Monday–Sunday weeks (US dates) and every game of the week can be picked, shown as
  one-line match cards (about ten per screen). Match screen with win probability, basketball stats
  and leaders; standings by conference and division, with the play-in (7th to 10th) marked; play-in
  games are picked like playoff games. One reminder at 18:00 for the night's games. The season
  recap says the season is over once the Finals are won.
- NBA end-of-season bonus: East champion, West champion and NBA champion, picked among the top 10
  of each conference (play-in included) before the first play-in game; the number of games in the
  Finals breaks ties. Revealed at the play-in or at Game 1 of the Finals.
- NHL: set `LEAGUE=nhl` for an NHL instance, played like the NBA (every game of the week, one-line
  match cards, 18:00 reminder). Match screen with the goals (scorer and assists, power play…; the
  shootout attempts left out), hockey stats and leaders; « Terminé · t.a.b. » after a shootout;
  standings with points (« 23-4-3 · 49 pts »). End-of-season bonus: East and West champions and
  the Stanley Cup winner, with the number of games in the Final as the tiebreaker.
- `GAMES_PER_WEEK` (NBA, NHL): offer only that many headline games a week instead of all of them,
  chosen automatically a week ahead (good teams, close matchups, national TV, spread over the
  nights). The admin page then lists each week's games: add a headline game or take one out until
  it starts (one already picked by someone stays).

### Changed
- The installed app's description names the instance's league (« Les pronos NBA de la bande »).
- Docs and website: NFL, NBA and NHL, with a « NFL, NBA or NHL » guide page.

## [1.2.0] - 2026-12-09

Following a game live is nicer, and the NFL standings by division are back in order. Nothing to do
for hosts.

### Added
- Pull to refresh: at the top of any screen, pull down to reload what it shows.

### Changed
- Game screen: refreshes every 30 s from 15 min before kickoff and during the game (was every
  minute), and the score and clock on its card come from the live data (refreshed every 25 s on the
  server) instead of waiting for the next score sync (every 2 min).

### Fixed
- NFL standings by division: teams are ranked by their standings (conference seed, then win
  percentage), no longer in the order ESPN happens to list them.

## [1.1.0] - 2026-11-06

Huddle in English, and install names that match the app's name. The renames below only concern
installs made from the private 1.0.0 image, before the project went public: nothing to do otherwise.

### Added
- English: set `APP_LANG=en` for the whole app (screens, notifications, error messages, game details)
  in English, with 12-hour times. History CSV columns may be named `Pick GW` as well as `Prono GW`.

### Fixed
- Bottom navigation icons were missing (and the trophy icon in the season recap).

### Changed
- Install names follow the app's name: folder `~/huddle`, Compose service `huddle`, volume
  `huddle-data`, database file `/data/huddle.db`. **Existing installs**: nothing to do, an existing
  `/data/prono.db` keeps being used. If you replace your `docker-compose.yml` with the new one, keep
  your old volume by renaming `huddle-data` back to your volume's name (e.g. `prono-data`), or the
  app will start on a new, empty volume.
- The repository and the image are now named `huddle`: `ghcr.io/gwenoler/huddle`. **Existing installs**:
  replace `ghcr.io/gwenoler/pronos` with `ghcr.io/gwenoler/huddle` in your `docker-compose.yml`; the old
  image name no longer gets updates.

## [1.0.0] - 2026-11-06

First public release of Huddle, the NFL picks app for a group of friends: the app the original group
has been using all season, packaged so that any group can host its own. MIT licensed.

### Picks and scoring
- Weekly NFL games with logos, one tap to pick, picks lock at kickoff (checked by the server).
- Live scores, win probability, scoring plays and team stats during games; preview before
  (favorite, form, injuries) and stats after.
- Leaderboard by season and by week, with a live "if it ends like this" projection during games.
- Configurable scoring: `POINTS_REGULAR` (default 1) and `POINTS_PLAYOFFS` (default 2).
- End-of-season bonus (AFC and NFC champions, Super Bowl winner and total score), managed by the admin.
- Season recap with trophies, weekly recap image to share, NFL standings and team sheets.

### Seasons
- The current season follows the calendar: the new one takes over on June 1st, as soon as ESPN
  publishes the schedule. Past seasons stay available (final standings and trophies).

### Hosting
- Fresh install: the first person to open the app creates the group and becomes its admin.
- Admin page: players (add, rename, reset PIN, make admin, remove), bonus settings, ESPN sync,
  import of past weeks' picks from CSV.
- Settings through environment variables: `APP_NAME`, `APP_SHORT_NAME`, `APP_LANG`, `POINTS_*`, `TZ`.
- All texts in one dictionary per language (`shared/i18n/`); French only for now.
- Push notifications: reminder before an unpicked game, weekly results, picks flipping late in a game.
- Docker image for amd64 and arm64 on `ghcr.io/gwenoler/huddle`.
- Upgrade safety: every release's sample database must migrate cleanly with later versions.

[Unreleased]: https://github.com/gwenoleR/huddle/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/gwenoleR/huddle/compare/v1.3.0...v2.0.0
[1.3.0]: https://github.com/gwenoleR/huddle/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/gwenoleR/huddle/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/gwenoleR/huddle/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/gwenoleR/huddle/releases/tag/v1.0.0
