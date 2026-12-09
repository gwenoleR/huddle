---
title: "Run your group: players, CSV import, bonus, seasons"
description: "Manage your NFL, NBA and NHL pick’em group in Huddle: choose its leagues, add players, import past weeks’ picks from CSV, set up the end-of-season bonus, and move on to the next season."
---

# Your group

The person who created the group is its admin and can make other players admins. Admins have an
**Administration** page, reached from their profile.

## Leagues

The leagues the group plays — NFL, NBA, NHL, any mix — are ticked at the top of the Administration
page. A league added is downloaded within a minute and everyone is in it; anyone can leave it from
their profile. Removing a league keeps its picks. More in [NFL, NBA and NHL](./leagues).

When the group plays several leagues, the settings below that belong to a league (bonus, headline
games) are those of the league you're on: their title says which.

## Players

- **Add a player**, with starting points if they join mid-season. Starting points only count for the
  current season: everyone starts back at 0 the next one.
- Tap a player's name to **rename** them, **clear their PIN** (they choose a new one at their next
  login), **make them admin** or **remove** them (their picks go with them).
- You can neither remove yourself nor revoke your own admin rights: there is always an admin left.

## Import past weeks

Started the season somewhere else? Import those weeks from a CSV file, from the Administration page:

```csv
,Home,Away,Pick AL,Pick JO
Week1,Kansas City Chiefs,Baltimore Ravens,Kansas City Chiefs,Baltimore Ravens
,Philadelphia Eagles,Dallas Cowboys,Philadelphia Eagles,
Week2,...
```

- One column per player, named `Pick` (or `Prono`) followed by the **first two letters** of their
  name in the app, accents ignored.
- One row per game, with the teams' **full names**; the week (`Week1`) on the first game of each
  week; an empty cell for a missing pick.
- The file is first checked in a dry run — how many picks, for whom — then imported once you confirm.
  It's all or nothing: on any error nothing is written, and every problem is listed.
- The starting points of the players in the file go back to 0: their points now come from the
  imported picks.

## End-of-season bonus

Before the playoffs, everyone picks both conference champions, the title winner and a tiebreaker:

- **NFL**: AFC and NFC champions, Super Bowl winner and the Super Bowl's total score, before the Wild
  Card round;
- **NBA**: East and West champions, NBA champion and the number of games in the Finals, before the
  play-in (the top 10 of each conference can be picked);
- **NHL**: East and West champions, Stanley Cup winner and the number of games in the Final, before
  the playoffs.

From the Administration page, the admin can switch the bonus off, change its points, and choose when
picks are revealed: when they lock, or at the first game of the title series.

## Seasons

The current season switches by itself — NFL: **June 1st**; NBA and NHL: **August 1st** — once ESPN has published the schedule: week 1
is open for picks right away. Until then, the finished season stays on screen. Past seasons remain
available from the bottom of the standings (final standings and trophies).
