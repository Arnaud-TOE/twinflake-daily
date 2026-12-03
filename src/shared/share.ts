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
  /** The player's own line on how they solved it (already cleaned). */
  note?: string | null;
};

export const NOTE_MAX = 140;

/**
 * A player's one-line note, made safe for a comment: one line, no spoiler
 * markers of its own, at most NOTE_MAX characters. Empty means no note.
 */
export const cleanNote = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const text = raw
    .replace(/\s+/g, ' ')
    .replace(/>!|!</g, '')
    .trim()
    .slice(0, NOTE_MAX)
    .trim();
  return text.length > 0 ? text : null;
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
    // The note may hint at the answer: hidden behind a spoiler tag.
    ...(input.note ? [`💬 >!${input.note}!<`, ''] : []),
    footer,
  ].join('\n');
};
