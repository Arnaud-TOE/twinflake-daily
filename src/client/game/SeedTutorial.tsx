import { useCallback, useMemo, useState } from 'react';

import { feedbackFor } from '../../shared/puzzle/feedback.ts';
import type { Air } from '../../shared/puzzle/model.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import { SEED } from '../../shared/puzzle/seed.ts';
import { Game, type GameHint, type TryResult } from './Game.tsx';

type SeedTutorialProps = { onDone: () => void; height?: number };

/**
 * A 3-ring practice flake that teaches the one trick: touching halves always
 * match, so the ring after the frost gives the frosted ring away. Here (and
 * only here) a wrong choice cracks at once.
 */
export const SeedTutorial = ({ onDone, height }: SeedTutorialProps) => {
  const flake = useMemo(() => publicOf(SEED), []);
  const [attempt, setAttempt] = useState<Array<Air | null>>([]);

  const frosted = attempt[1];
  const hint: GameHint =
    frosted === undefined || frosted === null
      ? {
          text: 'Touching halves match: ring 3 starts blue, so the frosted ring is humid. Tap Humid.',
          highlight: 'humid',
        }
      : frosted === 0
        ? {
            text: 'Crack! Gold cannot touch blue. Tap Undo, then Humid.',
            highlight: null,
          }
        : {
            text: 'Yes, the halves match. Now grow your twin.',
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
      subtitle="one tap to learn"
      maxTries={9}
      {...(height ? { height } : {})}
      hint={hint}
      liveCracks
      showTries={false}
      onAttemptChange={setAttempt}
      submit={submit}
      footer={
        <div className="flex flex-col gap-2">
          <span
            className="text-[12.5px] font-semibold"
            style={{ color: 'var(--tf-text-strong)' }}
          >
            The ring after the frost always gives the last frosted ring away.
          </span>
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
