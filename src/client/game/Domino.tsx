import type { Air, Glyph } from '../../shared/puzzle/model.ts';
import { GlyphIcon } from './GlyphIcon.tsx';

const airClass = (air: Air | null): string =>
  air === 1 ? 'tf-air-h' : air === 0 ? 'tf-air-d' : 'tf-air-x';

type DominoFaceProps = {
  /** Air of the ring before (left half). */
  left: Air | null;
  /** Air of this ring (right half). */
  right: Air | null;
  glyph: Glyph | 'rime' | 'empty';
  size: number;
};

/**
 * One ring of the chain, drawn as a domino: the left half is the air of the
 * ring before, the right half the air of this ring, the crystal shape on top.
 * Touching halves of neighbouring rings always match.
 */
export const DominoFace = ({ left, right, glyph, size }: DominoFaceProps) => (
  <>
    <span className={`tf-half tf-half-l ${airClass(left)}`} />
    <span className={`tf-half tf-half-r ${airClass(right)}`} />
    <span className="tf-domino-icon">
      <GlyphIcon glyph={glyph} size={Math.round(size * 0.84)} />
    </span>
  </>
);

type AirLegendProps = { compact: boolean };

/** The colour key, always on screen: blue is humid, gold is dry. */
export const AirLegend = ({ compact }: AirLegendProps) => (
  <div className="tf-legend" aria-label="Colour key">
    <span className="tf-legend-item">
      <span className="tf-swatch tf-air-h" /> Humid
    </span>
    <span className="tf-legend-item">
      <span className="tf-swatch tf-air-d" /> Dry
    </span>
    <span className="tf-legend-rule">
      {compact
        ? 'left half = ring before'
        : 'Left half: the ring before · right half: this ring'}
    </span>
  </div>
);
