/** End-of-season bonus (players' screen). */
import type { Messages } from '../index';
import { common } from './common';

export const bonus = {
  /** "Playoffs · up to 6 pts up for grabs" */
  eyebrow: (max: number) => `Playoffs · up to ${common.points(max)} up for grabs`,
  title: 'End-of-season bonus',
  off: 'The bonus is turned off this season.',

  points: (n: number) => common.points(n),

  waitingTitle: 'Not open yet',

  /** "Pick before Sun, Jan 11 at 7:00 PM" */
  lockAt: (day: string, time: string) => `Pick before ${day} at ${time}`,
  alreadySaved: ' · Your picks are saved, you can still change them',
  /** "Seed 3" */
  seed: (seed: number) => `Seed ${seed}`,
  /** NBA: a team still to go through the play-in. */
  playIn: (seed: number) => `Play-in · ${common.ordinal(seed)}`,
  pickChampionsFirst: 'Pick your two champions first.',
  submit: (update: boolean) => (update ? 'Update my picks' : 'Lock in my picks'),
  saved: 'Picks saved. Top secret until kickoff!',

  resultsTitle: 'Results',
  pending: 'to come',

  lockedTitle: 'Picks locked 🔒',

  playersTitle: "The crew's picks",
  you: 'You',
  noPick: 'No pick made in time.',
  /** A pick's line: "AFC: Chiefs", "SB: Chiefs" */
  pickLine: (label: string, team: string) => `${label}: ${team}`,
  /** Distance from the actual total: " (off by 5)" */
  pickGap: (gap: number) => ` (off by ${gap})`,

  chose: 'Picked by',
  notChosen: (locked: boolean) => (locked ? 'No pick' : 'Not yet'),
  nobody: 'Nobody'
} satisfies Messages['bonus'];
