import type { Glyph } from '../../shared/puzzle/model.ts';
import { GlyphIcon } from './GlyphIcon.tsx';

const ROWS: ReadonlyArray<{
  glyph: Glyph;
  name: string;
  before: string;
  now: string;
}> = [
  { glyph: 'branch', name: 'Branch', before: 'dry', now: 'humid' },
  { glyph: 'fern', name: 'Fern', before: 'humid', now: 'humid' },
  { glyph: 'cap', name: 'Cap', before: 'humid', now: 'dry' },
  { glyph: 'plate', name: 'Plate', before: 'dry', now: 'dry' },
];

type HelpPanelProps = { onClose: () => void };

/** "How to read a flake": the four ring shapes and the one trick. */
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
      Grow today’s twin. Clear rings are filled in for you: decide each{' '}
      <b>frosted</b> ring, Humid or Dry.
    </p>
    <table className="tf-help-table">
      <thead>
        <tr>
          <th />
          <th>Ring before</th>
          <th>This ring</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((row) => (
          <tr key={row.glyph}>
            <td>
              <span className="inline-flex items-center gap-2">
                <GlyphIcon glyph={row.glyph} size={22} />
                {row.name}
              </span>
            </td>
            <td>{row.before}</td>
            <td>{row.now}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>
      <b>The trick:</b> look at the ring right after the frost.{' '}
      <b>Fern or cap</b> → the frosted ring before it was <b>humid</b>.{' '}
      <b>Branch or plate</b> → it was <b>dry</b>.
    </p>
    <p className="opacity-80">
      ❄ A · 2 humid: how many humid rings hide in band A. ☁ lines are facts
      about the whole flake: a “spell” is a run of humid (or dry) rings in a
      row, so “Humid air came in 2 separate spells” means two humid runs split
      by dry rings.
    </p>
    <p className="opacity-80">
      Grow ❄ checks your flake: you learn how many rings are wrong in each band,
      never which. 3 tries.
    </p>
  </div>
);
