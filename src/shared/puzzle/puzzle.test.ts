import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { feedbackFor, isValidAttempt } from './feedback.ts';
import {
  DAY_PLANS,
  addDays,
  generateDay,
  generateSeries,
  hashString,
  mulberry32,
  weekdayOf,
} from './generate.ts';
import {
  GLYPHS,
  GLYPH_AIRS,
  glyphOf,
  glyphsOf,
  longestRun,
  runsOf,
  toMask,
  toSeq,
  type Air,
} from './model.ts';
import {
  clueText,
  constraintsOf,
  evalClue,
  publicOf,
  solutions,
} from './rules.ts';
import {
  SEED,
  SEED_COUNT_RING,
  SEED_LEAK_RING,
  SEED_NOTE_RING,
} from './seed.ts';
import { solve } from './solver.ts';
import type { FlakeSpec } from './types.ts';
import { validateFlake } from './validate.ts';

/**
 * A hand-made Monday flake.
 *   rings:  0 1 2 3 4 5 6 7
 *   air:    D H H H D D H D
 *   rime:       [2 . 4]        "❄ 2 humid"
 * Ring 5 (plate) leaks ring 4 = dry, so rings 2 and 3 hold both humid rings.
 */
const MONDAY: FlakeSpec = {
  n: 8,
  seq: [0, 1, 1, 1, 0, 0, 1, 0],
  bands: [{ from: 2, to: 4, showCount: true }],
  clues: [],
};

/** Same layout but ambiguous: rings 2–3 hold one humid ring, order unknown. */
const AMBIGUOUS: FlakeSpec = {
  n: 8,
  seq: [0, 1, 0, 1, 1, 0, 1, 0],
  bands: [{ from: 2, to: 4, showCount: true }],
  clues: [],
};

describe('model', () => {
  it('maps every (prev, cur) pair to a distinct glyph and back', () => {
    const airs: Air[] = [0, 1];
    const seen = new Set<string>();
    for (const prev of airs) {
      for (const cur of airs) {
        const glyph = glyphOf(prev, cur);
        seen.add(glyph);
        assert.deepEqual(GLYPH_AIRS[glyph], { prev, cur });
      }
    }
    assert.equal(seen.size, GLYPHS.length);
  });

  it('round-trips sequences through masks', () => {
    const seq: Air[] = [1, 0, 0, 1, 1, 0, 1, 1, 1, 0];
    assert.deepEqual(toSeq(toMask(seq), seq.length), seq);
  });

  it('counts runs and spells', () => {
    const mask = toMask([1, 1, 0, 1, 0, 0, 0, 1]);
    assert.deepEqual(runsOf(mask, 8, 1), [2, 1, 1]);
    assert.equal(longestRun(mask, 8, 0), 3);
  });

  it('treats the seed as dry', () => {
    assert.equal(glyphsOf(toMask([1, 0]), 2)[0], 'branch');
    assert.equal(glyphsOf(toMask([0, 0]), 2)[0], 'plate');
  });
});

describe('rules', () => {
  it('hides rime rings and shows the band count', () => {
    const flake = publicOf(MONDAY);
    assert.deepEqual(
      flake.rings.map((glyph) => glyph === null),
      [false, false, true, true, true, false, false, false]
    );
    assert.deepEqual(flake.bands, [{ from: 2, to: 4, count: 2 }]);
  });

  it('never leaks the answer through the public view', () => {
    const flake = publicOf(MONDAY);
    assert.equal('seq' in flake, false);
  });

  it('reads the leak from the ring after a band', () => {
    const c = constraintsOf(publicOf(MONDAY));
    // Ring 4 is known (leaked by ring 5); rings 2 and 3 are not.
    assert.equal((c.knownMask >> 4) & 1, 1);
    assert.equal((c.knownMask >> 2) & 1, 0);
    assert.equal((c.knownMask >> 3) & 1, 0);
  });

  it('finds the unique answer of the Monday flake', () => {
    const found = solutions(constraintsOf(publicOf(MONDAY)));
    assert.deepEqual(found, [toMask(MONDAY.seq)]);
  });

  it('finds two answers for the ambiguous flake', () => {
    assert.equal(solutions(constraintsOf(publicOf(AMBIGUOUS))).length, 2);
  });

  it('evaluates clues and writes them in plain English', () => {
    const mask = toMask(MONDAY.seq);
    assert.equal(evalClue('humidTotal', mask, 8), 4);
    assert.equal(evalClue('humidSpells', mask, 8), 2);
    assert.equal(evalClue('longestHumid', mask, 8), 3);
    assert.equal(evalClue('longestDry', mask, 8), 2);
    assert.equal(
      clueText({ kind: 'humidSpells', value: 2 }),
      'Humid rings form 2 separate groups'
    );
    assert.equal(
      clueText({ kind: 'longestDry', value: 1 }),
      'Most dry rings in a row: 1'
    );
    assert.equal(
      clueText({ kind: 'humidTotal', value: 1 }),
      '1 humid ring in the whole flake'
    );
  });
});

describe('solver', () => {
  it('solves Monday with a leak then a band count', () => {
    const result = solve(publicOf(MONDAY));
    assert.equal(result.solved, true);
    assert.equal(result.mask, toMask(MONDAY.seq));
    assert.equal(result.tierMax, 2);
    assert.ok(result.steps.some((step) => step.tier === 1 && step.ring === 4));
    assert.ok(result.steps.some((step) => step.tier === 2 && step.ring === 2));
  });

  it('does not pretend to solve an ambiguous flake', () => {
    assert.equal(solve(publicOf(AMBIGUOUS)).solved, false);
  });

  it('uses a clue when a band count is not enough', () => {
    // rings: 0 1 2 [3 4 5] 6 7 = D H H [H D H] D D, band shows "❄ 2 humid".
    // Ring 6 (cap) leaks ring 5 = humid, so rings 3–4 hold one humid ring:
    // "H D" gives a spell of 3, "D H" gives spells of 2. The clue settles it.
    const base: FlakeSpec = {
      n: 8,
      seq: [0, 1, 1, 1, 0, 1, 0, 0],
      bands: [{ from: 3, to: 5, showCount: true }],
      clues: [],
    };
    assert.equal(solutions(constraintsOf(publicOf(base))).length, 2);
    const spec: FlakeSpec = {
      ...base,
      clues: [{ kind: 'longestHumid', value: 3 }],
    };
    const result = solve(publicOf(spec));
    assert.equal(result.solved, true);
    assert.equal(result.mask, toMask(base.seq));
    assert.equal(result.tierMax, 3);
    // Here the clue alone settles the band, so the band count is redundant (V3).
    assert.deepEqual(validateFlake(spec, 2).failures, [
      'V3: band 0 count is not needed',
    ]);
  });
});

describe('practice flake', () => {
  it('has one answer, and each hidden ring is settled by its own idea', () => {
    const flake = publicOf(SEED);
    assert.deepEqual(solutions(constraintsOf(flake)), [toMask(SEED.seq)]);
    // The ring after the frost starts dry, so the last hidden ring is dry.
    const after = flake.rings[SEED_LEAK_RING + 1];
    assert.ok(after);
    assert.equal(GLYPH_AIRS[after].prev, SEED.seq[SEED_LEAK_RING]);
    // Without the note, the band count leaves two candidates.
    const noNote = publicOf({ ...SEED, clues: [] });
    assert.equal(solutions(constraintsOf(noNote)).length, 2);
    // The note rules out the other one: a dry ring there makes 3 in a row.
    const other = SEED.seq.map((air, i): Air =>
      i === SEED_NOTE_RING ? 0 : i === SEED_COUNT_RING ? 1 : air
    );
    assert.equal(evalClue('longestDry', toMask(other), SEED.n), 3);
    // The count then leaves the last ring dry.
    assert.equal(SEED.seq[SEED_NOTE_RING], 1);
    assert.equal(SEED.seq[SEED_COUNT_RING], 0);
    assert.equal(flake.bands[0]?.count, 1);
  });
});

describe('validator', () => {
  it('accepts the Monday flake', () => {
    const v = validateFlake(MONDAY, 1);
    assert.deepEqual(v.failures, []);
    assert.equal(v.ok, true);
  });

  it('rejects an ambiguous flake (V2) and an unsolvable one (V5)', () => {
    const v = validateFlake(AMBIGUOUS, 1);
    assert.equal(v.ok, false);
    assert.ok(v.failures.some((f) => f.startsWith('V2')));
    assert.ok(v.failures.some((f) => f.startsWith('V5')));
  });

  it('rejects an unnecessary clue (V3)', () => {
    const spec: FlakeSpec = {
      ...MONDAY,
      clues: [{ kind: 'humidTotal', value: 4 }],
    };
    assert.ok(validateFlake(spec, 2).failures.some((f) => f.startsWith('V3')));
  });

  it('rejects a band over the tip (no leak)', () => {
    const spec: FlakeSpec = {
      ...MONDAY,
      bands: [{ from: 5, to: 7, showCount: true }],
    };
    assert.ok(validateFlake(spec, 1).failures.some((f) => f.includes('tip')));
  });
});

describe('feedback', () => {
  it('reports a twin', () => {
    const fb = feedbackFor(MONDAY, MONDAY.seq);
    assert.equal(fb.twin, true);
    assert.equal(fb.ringsRight, 8);
  });

  it('counts errors per band and clear misreads without naming positions', () => {
    const attempt: Air[] = [0, 1, 0, 1, 0, 1, 1, 0]; // ring 2 wrong (band), ring 5 wrong (clear)
    const fb = feedbackFor(MONDAY, attempt);
    assert.equal(fb.twin, false);
    assert.equal(fb.ringsRight, 6);
    assert.equal(fb.clearMisreads, 1);
    assert.deepEqual(fb.bands, [{ from: 2, to: 4, wrong: 1 }]);
    assert.equal(JSON.stringify(fb).includes('"ring"'), false);
  });

  it('validates attempt shape', () => {
    assert.equal(isValidAttempt([0, 1, 1], 3), true);
    assert.equal(isValidAttempt([0, 2, 1], 3), false);
    assert.equal(isValidAttempt([0, 1], 3), false);
  });
});

describe('generator', () => {
  it('is deterministic', () => {
    const a = mulberry32(hashString('twinflake:2026-12-01'));
    const b = mulberry32(hashString('twinflake:2026-12-01'));
    assert.equal(a(), b());
    assert.deepEqual(
      generateDay('2026-12-02').spec,
      generateDay('2026-12-02').spec
    );
  });

  it('knows weekdays and adds days in UTC', () => {
    assert.equal(weekdayOf('2026-12-07'), 1); // Monday
    assert.equal(weekdayOf('2026-12-13'), 0); // Sunday
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  });

  it('produces a valid flake for every weekday, within its plan', () => {
    const days = generateSeries('2026-11-30', 14);
    for (const day of days) {
      const plan = DAY_PLANS[day.weekday];
      assert.equal(
        day.validation.ok,
        true,
        `${day.date}: ${day.validation.failures.join('; ')}`
      );
      assert.ok(
        day.spec.n >= plan.rings[0] && day.spec.n <= plan.rings[1],
        `${day.date} rings`
      );
      assert.ok(
        day.spec.clues.length >= plan.clues[0] &&
          day.spec.clues.length <= plan.clues[1],
        `${day.date} clues`
      );
      // Re-validate from scratch: the stored spec must stand on its own.
      assert.equal(validateFlake(day.spec, day.weekday).ok, true);
    }
  });
});
