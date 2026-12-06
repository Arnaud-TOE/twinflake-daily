/**
 * Text of the app's pinned "Today's snowfall" comment. Players' results are
 * replies to it; the app refreshes it with how the community is doing, so the
 * thread reads well even before anyone opens the game.
 */

import type { DayStats } from './api.ts';
import { CRACK_PHRASE, topCrack } from './cracked.ts';

const BAND_NAMES = ['A', 'B', 'C', 'D'];

/** Below this many people, a percentage misleads ("100%" of one player). */
export const SMALL_SAMPLE = 10;

/** "3 of 6" for small groups, "64%" from SMALL_SAMPLE people on. */
export const portion = (part: number, whole: number): string =>
  whole < SMALL_SAMPLE
    ? `${part} of ${whole}`
    : `${Math.round((part / Math.max(1, whole)) * 100)}%`;

export type TroubleSpot = {
  band: string;
  /** First tries with a wrong ring in that band. */
  missed: number;
  /** First tries counted. */
  players: number;
  percent: number;
};

/**
 * The band most often wrong on first tries, once a few people tried.
 */
export const troubleSpot = (
  stats: DayStats,
  minPlayers = 3
): TroubleSpot | null => {
  const { players, missedByBand } = stats.firstTries;
  if (players < minPlayers || missedByBand.length < 2) return null;
  let worst = 0;
  missedByBand.forEach((missed, i) => {
    if (missed > (missedByBand[worst] ?? 0)) worst = i;
  });
  const missed = Math.min(players, missedByBand[worst] ?? 0);
  if (missed === 0) return null;
  return {
    band: BAND_NAMES[worst] ?? '?',
    missed,
    players,
    percent: Math.round((missed / players) * 100),
  };
};

/** "band B tripped up 3 of 6 players on their first try" (no capital). */
export const troublePhrase = (spot: TroubleSpot): string =>
  `band ${spot.band} tripped up ${portion(spot.missed, spot.players)}` +
  `${spot.players < SMALL_SAMPLE ? ' players' : ' of players'} on their first try`;

const INTRO =
  '❄ **Today’s snowfall.** Play the flake above, then tap **Share** to post your ' +
  'spoiler-free result here. Only frosted rings are shown: 🧊 right, ⬛ wrong. ' +
  'First visit? The game opens with a 30-second practice flake.';

export const snowfallText = (stats: DayStats | null): string => {
  if (!stats || stats.players === 0) return INTRO;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  const facts = [
    `${stats.players} ${stats.players === 1 ? 'flake' : 'flakes'} grown`,
    `${portion(twins, stats.players)} grew a twin`,
  ];
  const top = topCrack(stats.cracked);
  if (top && top.total >= 3)
    facts.push(`most cracked it with ${CRACK_PHRASE[top.key]}`);
  const trouble = troubleSpot(stats);
  if (trouble) facts.push(troublePhrase(trouble));
  const lines = [INTRO, '', `**So far today:** ${facts.join(' · ')}.`];
  lines.push('', 'How did you crack it? Reply under someone’s flake.');
  return lines.join('\n');
};
