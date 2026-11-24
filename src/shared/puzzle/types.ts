import type { Air, Glyph } from './model.ts';

/** A band of rings hidden under rime (inclusive ring indices). */
export type Band = {
  from: number;
  to: number;
  /** Whether the band shows "❄ k humid". */
  showCount: boolean;
};

export type ClueKind =
  | 'humidTotal'
  | 'humidSpells'
  | 'longestHumid'
  | 'longestDry';

/** One line of the weather log. */
export type Clue = {
  kind: ClueKind;
  value: number;
};

/** 0 = Sunday ... 6 = Saturday, in UTC, like Date.prototype.getUTCDay(). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * The full, secret description of a daily flake. `seq` is the answer: it must
 * stay on the server and never reach the client or postData.
 */
export type FlakeSpec = {
  n: number;
  seq: Air[];
  bands: Band[];
  clues: Clue[];
};

export type PublicBand = {
  from: number;
  to: number;
  /** Number of humid rings in the band, or null when the band shows no count. */
  count: number | null;
};

/** What the player is allowed to see: everything except the hidden rings. */
export type PublicFlake = {
  n: number;
  /** Glyph of each ring, or null when the ring is under rime. */
  rings: Array<Glyph | null>;
  bands: PublicBand[];
  clues: Clue[];
};
