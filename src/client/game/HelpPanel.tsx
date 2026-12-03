import type { Glyph } from '../../shared/puzzle/model.ts';
import { GlyphIcon } from './GlyphIcon.tsx';

const ROWS: ReadonlyArray<{
  glyph: Glyph;
  name: string;
  before: 'humid' | 'dry';
  now: 'humid' | 'dry';
}> = [
  { glyph: 'branch', name: 'Branch', before: 'dry', now: 'humid' },
  { glyph: 'fern', name: 'Fern', before: 'humid', now: 'humid' },
  { glyph: 'cap', name: 'Cap', before: 'humid', now: 'dry' },
  { glyph: 'plate', name: 'Plate', before: 'dry', now: 'dry' },
];

const swatch = (air: 'humid' | 'dry'): string =>
  air === 'humid' ? 'tf-air-h' : 'tf-air-d';

type HelpPanelProps = { onClose: () => void };

/** "How to read a flake": the dominoes, the four shapes and the one trick. */
export const HelpPanel = ({ onClose }: HelpPanelProps) => (
  <div
    className="flex flex-col gap-2 text-[13px]"
    role="dialog"
    aria-label="How to play"
  >
    <div className="flex items-center justify-between">
      <span className="font-semibold">How to read a flake</span>
      <button
        type="button"
        className="tf-btn tf-btn-quiet"
        style={{ height: 36 }}
        onClick={onClose}
      >
        Close
      </button>
    </div>
    <p>
      Grow today’s twin. Each ring grew in <b>humid</b> (blue) or <b>dry</b>{' '}
      (gold) air. Clear rings are filled in for you: decide each <b>frosted</b>{' '}
      ring.
    </p>
    <p>
      Every ring is a domino: <b>left half = the ring before</b>, right half =
      this ring. Its crystal shape says the same thing:
    </p>
    <table className="tf-help-table">
      <tbody>
        {ROWS.map((row) => (
          <tr key={row.glyph}>
            <td>
              <span className="inline-flex items-center gap-2">
                <GlyphIcon glyph={row.glyph} size={22} />
                {row.name}
              </span>
            </td>
            <td>
              <span className="inline-flex items-center gap-1">
                <span className={`tf-swatch ${swatch(row.before)}`} />
                <span className={`tf-swatch ${swatch(row.now)}`} />
              </span>
            </td>
            <td className="tf-muted">
              {row.before} → {row.now}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>
      <b>The trick:</b> touching halves always match. The left half of the ring
      right after the frost shows the last frosted ring.
    </p>
    <p className="opacity-80">
      ❄ A · 2 humid: how many humid rings hide in band A. ☁ notes are facts
      about the whole flake: a “spell” is a run of humid (or dry) rings in a
      row.
    </p>
    <p className="opacity-80">
      Grow ❄ checks your flake: you learn how many rings are wrong in each band,
      never which, and a red crack marks halves that cannot touch. 3 tries.
    </p>
  </div>
);
