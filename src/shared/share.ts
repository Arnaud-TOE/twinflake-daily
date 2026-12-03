/**
 * The spoiler-free result shared as a Reddit comment: one row per try, one
 * cell per frosted ring (🧊 right, ⬛ wrong). Clear rings are never shown, so
 * nothing about today's answer is given away.
 */

import type { Air } from './puzzle/model.ts';

export type ShareInput = {
  title: string;
  attempts: ReadonlyArray<readonly Air[]>;
  answer: readonly Air[];
  /** Ring indices that were under frost. */
  frosted: readonly number[];
  maxTries: number;
  streak: number;
  username: string;
  /** "What cracked it?" phrase, e.g. "the ring after the frost". */
  crackedWith?: string | null;
};

export const shareText = (input: ShareInput): string => {
  const rows = input.attempts.map((attempt) =>
    input.frosted
      .map((ring) => (attempt[ring] === input.answer[ring] ? '🧊' : '⬛'))
      .join('')
  );
  const last = input.attempts[input.attempts.length - 1];
  const twin =
    last !== undefined &&
    input.frosted.every((ring) => last[ring] === input.answer[ring]);
  const verdict = twin
    ? `Twin in ${input.attempts.length}/${input.maxTries} ❄`
    : `no twin today (${input.attempts.length}/${input.maxTries})`;
  const footer =
    input.streak >= 2
      ? `🔥 ${input.streak}-day streak · grown by u/${input.username}`
      : `grown by u/${input.username}`;
  // Two trailing spaces force Markdown line breaks between the rows.
  return [
    `**${input.title}** — ${verdict}`,
    '',
    rows.join('  \n'),
    '',
    ...(input.crackedWith ? [`Cracked it with ${input.crackedWith}.`, ''] : []),
    footer,
  ].join('\n');
};
