---
title: "NFL, NBA or NHL: choosing your league"
description: "Huddle runs NFL, NBA or NHL pick’em groups: one league per instance with LEAGUE. How weeks, games to pick, match screens, standings, reminders and the end-of-season bonus work in each league."
---

# NFL, NBA or NHL

Huddle started as an NFL pick’em app and also runs **NBA** and **NHL** groups. One instance runs one
league, set with `LEAGUE` in the `.env` file **before creating the group** (one database holds one
league):

```bash
LEAGUE=nba   # nfl (default), nba or nhl
```

Two groups following different leagues — or one group following two leagues — run two instances: two
containers, each with its own volume, port and address.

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

Fifty games a week is a lot for some groups. With `GAMES_PER_WEEK`, an NBA or NHL instance offers only
that many games a week (1 to 30):

```bash
GAMES_PER_WEEK=10
```

The games are chosen about a week ahead — good teams, close matchups, national TV, spread over the
nights — and then frozen, since picks may already be made. From the Administration page, the admin
sees all the week’s games and can add one or take one out until it starts (a game someone already
picked stays).
