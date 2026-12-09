import { describe, expect, it } from 'vitest';
import { LEAGUES, elapsedAt, gameLength, isLeagueId, isPlayoffWeek, periodEnds, seasonAt, seasonWeeks } from '../../shared/leagues';

const nfl = LEAGUES.nfl;

describe('league rules: NFL', () => {
  it('22 weeks: regular season 1–18, playoffs 19–22, conference finals in 21', () => {
    expect(seasonWeeks(nfl)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    expect([18, 19, 22].map((w) => isPlayoffWeek(nfl, w))).toEqual([false, true, true]);
    expect([nfl.lastRegularWeek, nfl.firstPlayoffWeek, nfl.semiFinalWeek, nfl.finalWeek]).toEqual([18, 19, 21, 22]);
  });

  it('the season switches on June 1st', () => {
    expect(seasonAt(nfl, Date.parse('2027-02-07T00:00:00Z'))).toBe(2026); // Super Bowl
    expect(seasonAt(nfl, Date.parse('2027-05-31T12:00:00Z'))).toBe(2026);
    expect(seasonAt(nfl, Date.parse('2027-06-01T00:00:00Z'))).toBe(2027);
  });

  it('game clock: four 15-min quarters, 10-min overtime (15 in the playoffs)', () => {
    expect(gameLength(nfl, 4, false)).toBe(3600);
    expect(gameLength(nfl, 5, false)).toBe(4200);
    expect(gameLength(nfl, 5, true)).toBe(4500);
    expect(elapsedAt(nfl, 3, 4 * 60 + 12, false)).toBe(1800 + 900 - 252); // Q3 4:12
    expect(elapsedAt(nfl, 5, 300, false)).toBe(3600 + 300); // OT, 5:00 left
  });

  it('period lines of the win-probability chart', () => {
    expect(periodEnds(nfl, 3600, false)).toEqual([900, 1800, 2700]);
    expect(periodEnds(nfl, 4200, false)).toEqual([900, 1800, 2700, 3600]);
  });

  it('playoff field and bonus: 7 teams per conference, 4 division winners, AFC and NFC', () => {
    expect(nfl.playoffs).toEqual({ teamsPerConference: 7, divisionWinners: 4, playIn: 0 });
    expect(nfl.conferences).toEqual(['AFC', 'NFC']);
    expect(nfl.titleTotal).toEqual({ min: 0, max: 200 });
  });

  it('only known leagues', () => {
    expect(isLeagueId('nfl')).toBe(true);
    expect(isLeagueId('mlb')).toBe(false);
  });
});
