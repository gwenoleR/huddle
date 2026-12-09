---
title: "NFL, NBA and NHL: the leagues your group plays"
description: "Huddle runs NFL, NBA and NHL pick’em groups, one league or several in the same app. How to pick the group’s leagues, switch between them, and how weeks, games, match screens, standings, reminders and the bonus work in each league."
---

# NFL, NBA and NHL

Huddle started as an NFL pick’em app and also runs the **NBA** and the **NHL** — one league or
several, in the same app.

## The group’s leagues

Whoever creates the group ticks the leagues it plays, right after their first name. An admin can change
them later from the **Administration** page. Removing a league keeps its picks: tick it again and
everything is back.

- **Switching league**: the league button at the top of the Matches and Standings screens opens the
  list of the group’s leagues. Each phone remembers the last one.
- **My leagues**: everyone plays every league of the group to start with. In their profile, a player
  can leave one: they then only show in the standings of the leagues they play, and only get their
  notifications. Picking a game of a league brings you back in.
- **One standings per league**: points, trophies, season recap and end-of-season bonus are counted per
  league. Starting points belong to a league too.
- When the group plays several leagues, notifications start with the league’s name (« NBA · … ») and
  open the app on that league.

`LEAGUE` in the `.env` file only sets the league ticked first when the group is created (`nfl` by
default), and the league that an install from before several leagues keeps its data in.

## What changes from one league to the next

| | NFL | NBA | NHL |
| --- | --- | --- | --- |
| Round | ESPN’s weeks: 18, then 4 playoff rounds | Monday–Sunday weeks | Monday–Sunday weeks |
| Games to pick | All, about 16 a week | All, 40 to 50 a week | All, about 50 a week |
| Games list | Big cards with everyone’s picks | One line per game | One line per game |
| Match screen | Win probability, drives, scoring plays, stats, leaders, injuries | Win probability, stats, leaders, injuries | Goals (scorer, assists, power play…), stats, leaders, injuries |
| Standings | Playoff race (7 per conference), divisions | Playoffs (top 6) and play-in (7th–10th) | Points, playoffs (8 per conference) |
| End-of-season bonus | AFC, NFC, Super Bowl; tiebreaker: Super Bowl total points | East, West, NBA champion; tiebreaker: games in the Finals | East, West, Stanley Cup; tiebreaker: games in the Final |
| Reminder | 1 h before each game you haven’t picked | 18:00 for the night’s games | 18:00 for the night’s games |
| New season | June 1st | August 1st | August 1st |

NBA and NHL weeks follow **US dates**: a 2 am tip-off in Europe belongs to the evening before. Overtime
and shootouts count — the pick is on who wins the game. In the NBA, play-in games are picked like
playoff games.

## Only the headline games

Fifty games a week is a lot for some groups. With `GAMES_PER_WEEK`, the NBA and the NHL offer only
that many games a week (1 to 30):

```bash
GAMES_PER_WEEK=10
```

The games are chosen about a week ahead — good teams, close matchups, national TV, spread over the
nights — and then frozen, since picks may already be made. From the Administration page, the admin
sees all the week’s games and can add one or take one out until it starts (a game someone already
picked stays).
