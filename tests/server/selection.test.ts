import { describe, expect, it } from 'vitest';
import { type Candidate, interest, mondayOf, selectGames, usDay, weekOfDay, weekStart, winPct } from '../../server/selection';

describe('weeks counted by dates', () => {
  it('a game belongs to its US Eastern day: a 2 am Paris tip-off is the evening before in New York', () => {
    expect(usDay(Date.parse('2026-12-02T01:00:00Z'))).toBe('2026-12-01');
    expect(usDay(Date.parse('2026-12-02T16:00:00Z'))).toBe('2026-12-02');
  });

  it('weeks go from Monday to Sunday; week 1 holds the first regular-season game', () => {
    expect(mondayOf('2026-12-03')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
    const opener = '2026-10-20'; // a Tuesday
    expect(weekOfDay(opener, opener)).toBe(1);
    expect(weekOfDay('2026-10-25', opener)).toBe(1); // Sunday after
    expect(weekOfDay('2026-10-26', opener)).toBe(2);
    expect(weekOfDay('2027-01-01', opener)).toBe(11);
    expect(new Date(weekStart(2, opener)).toISOString().slice(0, 10)).toBe('2026-10-26');
  });
});

describe('headline games of the week', () => {
  it('win percentage from a record, NHL overtime losses included', () => {
    expect(winPct('9-12')).toBeCloseTo(9 / 21);
    expect(winPct('10-5-3')).toBeCloseTo(10 / 18);
    expect([winPct('0-0'), winPct(null), winPct('n/a')]).toEqual([0.5, 0.5, 0.5]);
  });

  const at = (day: number, hour = 0) => Date.parse(`2026-12-0${day}T${String(hour).padStart(2, '0')}:00:00Z`) + 24 * 3600_000; // evening games, next UTC day
  let seq = 0;
  const game = (day: number, away: string, home: string, awayPct: number, homePct: number, nationalTv = false): Candidate => ({
    id: `g${++seq}`,
    kickoff: at(day),
    awayId: away,
    homeId: home,
    awayPct,
    homePct,
    nationalTv
  });

  it('good teams and close matchups first; national TV tips the balance', () => {
    const top = game(1, 'A', 'B', 0.8, 0.75);
    const lopsided = game(1, 'C', 'D', 0.9, 0.3);
    const tv = game(2, 'E', 'F', 0.6, 0.6, true);
    const plain = game(2, 'G', 'H', 0.62, 0.62);
    expect(interest(top)).toBeGreaterThan(interest(lopsided));
    expect(interest(tv)).toBeGreaterThan(interest(plain));
    expect(selectGames([lopsided, plain, tv, top], 2, 1)).toEqual([top.id, tv.id]);
  });

  it('spread over the week: at most 2 a night, a team at most twice; in kickoff order', () => {
    const monday = [game(1, 'A', 'B', 0.9, 0.9), game(1, 'C', 'D', 0.85, 0.85), game(1, 'E', 'F', 0.8, 0.8)];
    const tuesday = [game(2, 'A', 'G', 0.9, 0.5), game(2, 'H', 'I', 0.4, 0.4)];
    const wednesday = [game(3, 'A', 'J', 0.9, 0.5), game(3, 'K', 'L', 0.3, 0.3)];
    const picked = selectGames([...wednesday, ...tuesday, ...monday], 4);
    expect(picked).toHaveLength(4);
    expect(picked.filter((id) => monday.some((g) => g.id === id))).toHaveLength(2); // the third Monday game waits
    expect(picked).not.toContain(wednesday[0].id); // A already twice
    const kickoffs = picked.map((id) => [...monday, ...tuesday, ...wednesday].find((g) => g.id === id)!.kickoff);
    expect(kickoffs).toEqual([...kickoffs].sort((a, b) => a - b));
  });

  it('short week: the limits give way rather than offering fewer games', () => {
    const allStarBreak = [game(4, 'A', 'B', 0.5, 0.5), game(4, 'C', 'D', 0.5, 0.5), game(4, 'E', 'F', 0.5, 0.5), game(4, 'G', 'H', 0.5, 0.5)];
    expect(selectGames(allStarBreak, 10)).toHaveLength(4);
  });
});
