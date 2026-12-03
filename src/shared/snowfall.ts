/**
 * Text of the app's pinned "Today's snowfall" comment. Players' results are
 * replies to it; the app refreshes it with how the community is doing, so the
 * thread reads well even before anyone opens the game.
 */

import type { DayStats } from './api.ts';
import { CRACK_PHRASE, topCrack } from './cracked.ts';

const BAND_NAMES = ['A', 'B', 'C', 'D'];

/**
 * The band most often wrong on first tries, once enough people tried
 * (small samples make misleading percentages).
 */
export const troubleSpot = (
  stats: DayStats,
  minPlayers = 3
): { band: string; percent: number } | null => {
  const { players, missedByBand } = stats.firstTries;
  if (players < minPlayers || missedByBand.length < 2) return null;
  let worst = 0;
  missedByBand.forEach((missed, i) => {
    if (missed > (missedByBand[worst] ?? 0)) worst = i;
  });
  const missed = missedByBand[worst] ?? 0;
  if (missed === 0) return null;
  return {
    band: BAND_NAMES[worst] ?? '?',
    percent: Math.round((missed / players) * 100),
  };
};

const INTRO =
  '❄ **Today’s snowfall.** Play the flake above, then tap **Share** to post your ' +
  'spoiler-free result here. Only frosted rings are shown: 🧊 right, ⬛ wrong.';

export const snowfallText = (stats: DayStats | null): string => {
  if (!stats || stats.players === 0) return INTRO;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  const share = Math.round((twins / stats.players) * 100);
  const facts = [
    `${stats.players} ${stats.players === 1 ? 'flake' : 'flakes'} grown`,
    `${share}% grew a twin`,
  ];
  const top = topCrack(stats.cracked);
  if (top && top.total >= 3)
    facts.push(`most cracked it with ${CRACK_PHRASE[top.key]}`);
  const trouble = troubleSpot(stats);
  if (trouble)
    facts.push(
      `band ${trouble.band} tripped up ${trouble.percent}% on the first try`
    );
  const lines = [INTRO, '', `**So far today:** ${facts.join(' · ')}.`];
  lines.push('', 'How did you crack it? Reply under someone’s flake.');
  return lines.join('\n');
};
