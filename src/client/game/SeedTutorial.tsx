import { useCallback, useMemo, useState } from 'react';

import { feedbackFor } from '../../shared/puzzle/feedback.ts';
import type { Air } from '../../shared/puzzle/model.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import {
  SEED,
  SEED_COUNT_RING,
  SEED_LEAK_RING,
  SEED_NOTE_RING,
} from '../../shared/puzzle/seed.ts';
import { Game, type GameHint, type TryResult } from './Game.tsx';

type SeedTutorialProps = { onDone: () => void; height?: number };

/** The order the three hidden rings can be deduced in. */
const ORDER: readonly number[] = [
  SEED_LEAK_RING,
  SEED_NOTE_RING,
  SEED_COUNT_RING,
];

/** The three ideas of the game, kept on screen once the practice is done. */
const RULES: readonly string[] = [
  'Touching halves always match.',
  'A band count says how many humid rings that band hides.',
  'A ☁ note is true for the whole flake, not for one band.',
];

/**
 * A 6-ring practice flake that teaches the three ideas every daily flake
 * uses, one tap each: touching halves always match (so the ring after the
 * frost gives the last hidden ring away), a ☁ note is true for the whole
 * flake, and a band says how many humid rings it hides. Here (and only here)
 * a wrong half cracks at once. The hint depends only on the three hidden
 * rings, so any order of taps and undos lands on the right line, and a wrong
 * air takes the cursor back to its ring.
 */
export const SeedTutorial = ({ onDone, height }: SeedTutorialProps) => {
  const flake = useMemo(() => publicOf(SEED), []);
  const [attempt, setAttempt] = useState<Array<Air | null>>([]);

  const leak = attempt[SEED_LEAK_RING] ?? null;
  const noted = attempt[SEED_NOTE_RING] ?? null;
  const counted = attempt[SEED_COUNT_RING] ?? null;
  const hint: GameHint =
    leak === null
      ? {
          text: 'Touching halves always match. The next ring starts gold: tap Dry.',
          highlight: 'dry',
          link: SEED_LEAK_RING,
        }
      : leak === 1
        ? {
            text: 'Crack! Blue cannot touch gold. Tap Dry for this ring.',
            highlight: 'dry',
            fix: SEED_LEAK_RING,
          }
        : noted === null
          ? {
              text: 'The ☁ note allows 2 dry rings in a row. Dry here would make 3, so…',
              highlight: null,
            }
          : noted === 0
            ? {
                text: 'That makes 3 dry rings in a row: the ☁ note allows 2. Tap Humid.',
                highlight: 'humid',
                fix: SEED_NOTE_RING,
              }
            : counted === null
              ? {
                  text: 'A · 1/1 humid: band A hides 1 humid ring, and you placed it. So…',
                  highlight: null,
                }
              : counted === 1
                ? {
                    text: 'Too many: band A hides only 1 humid ring. Tap Dry for this ring.',
                    highlight: 'dry',
                    fix: SEED_COUNT_RING,
                  }
                : {
                    text: 'All hidden rings are set. Tap Grow to check your flake.',
                    highlight: 'grow',
                  };

  const submit = useCallback(async (tryAttempt: Air[]): Promise<TryResult> => {
    const feedback = feedbackFor(SEED, tryAttempt);
    return { feedback, answer: feedback.twin ? SEED.seq : null };
  }, []);

  return (
    <Game
      flake={flake}
      title="Practice"
      subtitle="3 taps to learn"
      maxTries={9}
      {...(height ? { height } : {})}
      hint={hint}
      liveCracks
      showTries={false}
      ringOrder={ORDER}
      onAttemptChange={setAttempt}
      submit={submit}
      footer={
        <div className="flex flex-col gap-2">
          <ol className="tf-rules">
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
          <p className="tf-rules-more">
            Grow checks your flake and counts the wrong rings in each band. On a
            daily flake you get 3 tries.
          </p>
          <button
            type="button"
            className="tf-btn tf-btn-primary tf-pulse"
            onClick={onDone}
          >
            Today’s flake →
          </button>
        </div>
      }
    />
  );
};
