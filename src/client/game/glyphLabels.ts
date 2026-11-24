import type { Glyph } from '../../shared/puzzle/model.ts';

/** Plain-English description of each ring glyph (tooltips and screen readers). */
export const GLYPH_LABEL: Readonly<Record<Glyph, string>> = {
  branch: 'branch: dry then humid',
  fern: 'fern: humid then humid',
  cap: 'cap: humid then dry',
  plate: 'plate: dry then dry',
};
