/**
 * Leagues played every night (NBA, NHL): games start between 1 and 4 am in Europe, so the reminder
 * comes once in the early evening (18:00, instance time zone) for the night's games, not 1 h before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.fn();
vi.mock('web-push', () => ({
  default: { generateVAPIDKeys: () => ({ publicKey: 'pub', privateKey: 'priv' }), setVapidDetails: () => {}, sendNotification }
}));
vi.mock('../../server/league', async (orig) => {
  const o = await orig<typeof import('../../server/league')>();
  return { ...o, league: { ...o.league, calendar: 'days' } };
});

const { notificationsTick } = await import('../../server/push');
const { addGame, pick, resetDb, subscribe } = await import('./helpers');

const sent = () => {
  const out = sendNotification.mock.calls.map(([sub, payload]) => ({ to: sub.endpoint.split('/').at(-1), ...JSON.parse(payload) }));
  sendNotification.mockClear();
  return out;
};
/** Paris time (vitest runs with TZ=Europe/Paris). */
const paris = (iso: string) => new Date(iso).getTime();

beforeEach(() => {
  resetDb();
  sendNotification.mockReset().mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] });
  for (const name of ['Gwen', 'Bea']) subscribe(name);
});
afterEach(() => vi.useRealTimers());

describe('evening reminder', () => {
  it("at 18:00, one reminder for the night's games not picked yet; not 1 h before each game", async () => {
    const a = addGame({ week: 10, kickoff: paris('2026-12-10T01:00:00'), away: 'BUF', home: 'KC' });
    addGame({ week: 10, kickoff: paris('2026-12-10T03:30:00'), away: 'SF', home: 'DAL' });
    addGame({ week: 10, kickoff: paris('2026-12-11T01:00:00'), away: 'PHI', home: 'DET' }); // the next night
    pick('Gwen', a, 'away');

    vi.setSystemTime(paris('2026-12-09T17:59:00'));
    await notificationsTick(Date.now());
    expect(sent()).toEqual([]);

    vi.setSystemTime(paris('2026-12-09T18:00:00'));
    await notificationsTick(Date.now());
    const out = sent();
    expect(out.find((n) => n.to === 'Bea')).toMatchObject({ title: 'Il te manque 2 pronos', body: "Coup d'envoi à 01:00 : BUF @ KC, SF @ DAL" });
    expect(out.find((n) => n.to === 'Gwen')).toMatchObject({ title: 'Il te manque un prono', body: expect.stringContaining('SF @ DAL') });

    vi.setSystemTime(paris('2026-12-09T18:30:00'));
    await notificationsTick(Date.now());
    vi.setSystemTime(paris('2026-12-10T00:00:00')); // 1 h before the first game: nothing more
    await notificationsTick(Date.now());
    expect(sent()).toEqual([]);
  });
});
