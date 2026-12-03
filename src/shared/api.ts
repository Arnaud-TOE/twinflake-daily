import type { CrackCounts, CrackKey } from './cracked.ts';
import type { TryFeedback } from './puzzle/feedback.ts';
import type { Air } from './puzzle/model.ts';
import type { PublicFlake } from './puzzle/types.ts';

export type TryRecord = {
  attempt: Air[];
  feedback: TryFeedback;
};

export type DayStats = {
  /** Players who finished today (twin or out of tries). */
  players: number;
  /** Twins by number of tries: [in 1, in 2, in 3]. */
  twins: [number, number, number];
  /** "What cracked it?" answers so far. */
  cracked: CrackCounts;
  /**
   * First tries: how many players made one, and how many of them had at
   * least one wrong ring in each band (A, B, C...).
   */
  firstTries: { players: number; missedByBand: number[] };
};

export type MyDay = {
  loggedIn: boolean;
  username: string | null;
  tries: TryRecord[];
  done: boolean;
  /** The answer, only once the player is done. */
  answer: Air[] | null;
  /** Why the answer had to be so (solver trace in plain English), once done. */
  why: string[] | null;
  /** Rank among today's twins, once done with a twin. */
  rank: { position: number; total: number } | null;
  /** Daily streak (logged-in players only). */
  streak: { current: number; best: number; freezes: number } | null;
  /** Whether the player already shared today's result as a comment. */
  shared: boolean;
  /** The clue the player says cracked today's flake, once answered. */
  cracked: CrackKey | null;
};

export type ShareResponse = {
  type: 'shared';
};

export type FlairResponse = {
  type: 'flair';
  text: string;
};

export type CrackedRequest = { key: CrackKey };

export type CrackedResponse = {
  type: 'cracked';
  cracked: CrackKey;
  stats: DayStats;
};

export type JoinResponse = {
  type: 'join';
  subredditName: string;
  /**
   * False when Reddit does not let the app subscribe for the player (user
   * actions need Reddit's approval): the client opens the community instead.
   */
  joined: boolean;
};

export type TodayResponse = {
  type: 'today';
  date: string;
  title: string;
  label: string;
  /** Twinflake number, or null for preview days. */
  number: number | null;
  weekday: string;
  maxTries: number;
  flake: PublicFlake;
  me: MyDay;
  stats: DayStats;
};

export type TryRequest = {
  attempt: Air[];
  /** Milliseconds since the player's first tap today (for tie-breaks). */
  elapsedMs: number;
  /** Try number as counted by the client (used only for logged-out play). */
  tryNumber: number;
};

export type TryResponse = {
  type: 'try';
  feedback: TryFeedback;
  me: MyDay;
  stats: DayStats;
};

export type ErrorResponse = {
  type: 'error';
  message: string;
};
