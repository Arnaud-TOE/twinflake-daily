/**
 * Print a report of generated daily flakes.
 * Usage: node scripts/content-report.ts [startDate] [days]
 */
import { DAY_PLANS, generateSeries } from '../src/shared/puzzle/generate.ts';
import { glyphsOf, toMask } from '../src/shared/puzzle/model.ts';
import { clueText, hiddenMaskOf } from '../src/shared/puzzle/rules.ts';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GLYPH_CHAR = { branch: 'Y', fern: 'F', cap: 'T', plate: 'o' } as const;

const start = process.argv[2] ?? '2026-12-01';
const days = Number(process.argv[3] ?? '28');

const t0 = performance.now();
const series = generateSeries(start, days);
const ms = performance.now() - t0;

for (const day of series) {
  const { spec, validation } = day;
  const hidden = hiddenMaskOf(spec.bands);
  const strip = glyphsOf(toMask(spec.seq), spec.n)
    .map((glyph, i) => (((hidden >> i) & 1) === 1 ? '#' : GLYPH_CHAR[glyph]))
    .join('');
  const bands = spec.bands
    .map((band) => `${band.from}-${band.to}${band.showCount ? '' : '(no count)'}`)
    .join(' ');
  const clues = spec.clues.map(clueText).join(' | ') || '-';
  const target = DAY_PLANS[day.weekday].target;
  console.log(
    `${day.date} ${DAY_NAMES[day.weekday]} n=${String(spec.n).padStart(2)} ${strip.padEnd(14)} ` +
      `bands[${bands}] tier=${validation.solve.tierMax} splits=${validation.solve.caseSplits} ` +
      `score=${validation.difficulty.toFixed(1)} (target ${target[0]}-${target[1]}) clues: ${clues}`
  );
}
console.log(`\n${series.length} days generated in ${ms.toFixed(0)} ms`);
