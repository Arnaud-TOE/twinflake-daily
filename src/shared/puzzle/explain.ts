/**
 * Turn the solver's steps into short plain-English lines that explain why the
 * flake had to be this way (shown once the player is done).
 */

import { glyphOf, type Air, type Glyph } from './model.ts';
import { clueText, publicOf } from './rules.ts';
import { solve } from './solver.ts';
import type { FlakeSpec } from './types.ts';

const BAND_NAMES = ['A', 'B', 'C', 'D'];
const air = (value: Air): string => (value === 1 ? 'humid' : 'dry');
const GLYPH_NAME: Readonly<Record<Glyph, string>> = {
  branch: 'a branch',
  fern: 'a fern',
  cap: 'a cap',
  plate: 'a plate',
};

const ringList = (rings: readonly number[]): string =>
  rings.length === 1
    ? `ring ${(rings[0] ?? 0) + 1}`
    : `rings ${rings.map((r) => r + 1).join(' & ')}`;

export const explain = (spec: FlakeSpec): string[] => {
  const flake = publicOf(spec);
  const result = solve(flake);
  const lines: string[] = [];
  // Group steps that share a round and a reason.
  const groups = new Map<
    string,
    { rings: number[]; values: Air[]; text: (rings: string) => string }
  >();
  for (const step of result.steps) {
    const r = step.reason;
    let key: string;
    let text: (rings: string) => string;
    if (r.kind === 'leak') {
      const next = spec.seq[r.from] ?? 0;
      const prev = spec.seq[r.from - 1] ?? 0;
      const glyph = glyphOf(prev, next);
      key = `leak:${r.from}`;
      text = (rings) =>
        `Ring ${r.from + 1} is ${GLYPH_NAME[glyph]}, so ${rings} was ${air(step.value)}.`;
    } else if (r.kind === 'band') {
      const band = flake.bands[r.band];
      key = `band:${r.band}:${step.round}`;
      text = (rings) =>
        `Band ${BAND_NAMES[r.band]} holds ${band?.count ?? '?'} humid, so ${rings}`;
    } else if (r.kind === 'clue') {
      const clue = flake.clues[r.clue];
      key = `clue:${r.clue}:${step.round}`;
      text = (rings) => `“${clue ? clueText(clue) : ''}”, so ${rings}`;
    } else {
      key = `split:${step.round}`;
      text = (rings) => `If not, the clues contradict each other, so ${rings}`;
    }
    const group = groups.get(key) ?? { rings: [], values: [], text };
    group.rings.push(step.ring);
    group.values.push(step.value);
    groups.set(key, group);
  }
  for (const [key, group] of groups) {
    if (key.startsWith('leak:')) {
      lines.push(group.text(ringList(group.rings)));
      continue;
    }
    const parts = group.rings.map(
      (ring, k) => `ring ${ring + 1} ${air(group.values[k] ?? 0)}`
    );
    lines.push(`${group.text(parts.join(', '))}.`);
  }
  return lines;
};
