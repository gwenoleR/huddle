/** App shell: navigation, general messages, update, notifications on the phone side. */
import type { Messages } from '../index';
export const app = {
  sessionExpired: 'Your session expired. Please log in again.',
  refreshing: 'Refreshing…',

  updateTitle: 'New version of the app',
  updateText: 'An update is ready. It takes two seconds, and your picks are safe and sound.',
  updating: 'Updating…',
  update: 'Update',
  later: 'Later',

  newsTitle: 'New: NBA and NHL',
  newsIntro: 'Huddle is not just the NFL anymore: the crew can also pick NBA and NHL games, in the same app.',
  newsSwitchTitle: 'Switch league',
  newsSwitch: 'Tap the league button at the top of Matches or Standings.',
  newsMineTitle: 'My leagues',
  newsMine: 'In your profile, keep the ones you care about: you only show in their standings and only get their notifications.',
  newsStandingsTitle: 'One standings per league',
  newsStandings: 'Your NFL points stay NFL points. Each league has its own standings, trophies and bonus.',
  newsAdmin: "You're the admin: you choose the leagues the crew plays.",
  newsAdminButton: 'Choose the leagues',
  newsMember: (leagues: string) => `Your crew now plays: ${leagues}.`,
  newsOk: "Let's go"
} satisfies Messages['app'];
