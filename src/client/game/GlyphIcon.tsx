import type { Glyph } from '../../shared/puzzle/model.ts';

type GlyphIconProps = {
  glyph: Glyph | 'rime' | 'empty';
  size: number;
};

/**
 * One cell of the "ice core" strip: a ring drawn large and flat, oldest ring on
 * the left. Shapes differ by form, not only by colour.
 */
export const GlyphIcon = ({ glyph, size }: GlyphIconProps) => {
  const stroke = 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyph === 'empty' && (
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="4"
          strokeDasharray="3 3"
          opacity="0.45"
        />
      )}
      {glyph === 'rime' && (
        <g>
          <rect
            x="2.5"
            y="2.5"
            width="19"
            height="19"
            rx="4"
            fill="currentColor"
            opacity="0.18"
          />
          <path
            d="M5 19 L19 5 M5 13 L13 5 M11 19 L19 11"
            opacity="0.55"
            strokeWidth="1.2"
          />
          <rect
            x="2.5"
            y="2.5"
            width="19"
            height="19"
            rx="4"
            strokeDasharray="2.5 2"
          />
        </g>
      )}
      {glyph !== 'empty' && glyph !== 'rime' && (
        <path d="M2 12 H22" strokeWidth={glyph === 'fern' ? 2.6 : 2} />
      )}
      {glyph === 'plate' && (
        <path
          d="M3 12 L7 6.5 H17 L21 12 L17 17.5 H7 Z"
          strokeWidth="1.8"
          fill="currentColor"
          fillOpacity="0.22"
        />
      )}
      {glyph === 'branch' && (
        <path d="M7 12 L16 3 M7 12 L16 21" strokeWidth="2" />
      )}
      {glyph === 'fern' && (
        <path
          d="M6 12 L11 7 M6 12 L11 17 M13 12 L17 8 M13 12 L17 16"
          strokeWidth="1.8"
        />
      )}
      {glyph === 'cap' && (
        <path
          d="M14 12 L16.5 7.7 H21.5 L24 12 L21.5 16.3 H16.5 Z"
          transform="translate(-2.5 0)"
          strokeWidth="1.8"
          fill="currentColor"
          fillOpacity="0.3"
        />
      )}
    </svg>
  );
};
