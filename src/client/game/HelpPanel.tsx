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

/** "How to play": the goal, the three rules, Grow, then the four shapes. */
export const HelpPanel = ({ onClose }: HelpPanelProps) => (
  <div
    className="flex flex-col gap-2 text-[13px]"
    role="dialog"
    aria-label="How to play"
  >
    <div className="flex items-center justify-between">
      <span className="font-semibold">How to play</span>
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
      Make YOURS a twin of TODAY. Each ring grew in <b>humid</b> (blue) or{' '}
      <b>dry</b> (gold) air. Clear rings are filled in for you: pick the air of
      each <b>hidden</b> ring.
    </p>
    <ol className="list-decimal pl-5 flex flex-col gap-1">
      <li>
        <b>Touching halves always match.</b> A ring is a domino: left half = the
        ring before, right half = this ring. So the ring after the frost shows
        the last hidden ring.
      </li>
      <li>
        <b>A band count</b> says how many humid rings that band hides. “A · 1/2
        humid”: band A hides 2, and you placed 1.
      </li>
      <li>
        <b>A ☁ note</b> is true for the whole flake, not for one band.
      </li>
    </ol>
    <p>
      <b>Grow ❄</b> checks your flake. It counts the wrong rings in each band,
      never which ones, and a red line marks two halves that do not match. You
      get 3 tries.
    </p>
    <p className="opacity-80">
      The crystal shape of a ring says the same thing as its two colours:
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
  </div>
);
