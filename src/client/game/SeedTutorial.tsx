import { useCallback, useMemo, useState } from 'react';

import { feedbackFor } from '../../shared/puzzle/feedback.ts';
import type { Air } from '../../shared/puzzle/model.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import { SEED } from '../../shared/puzzle/seed.ts';
import { Game, type GameHint, type TryResult } from './Game.tsx';

type SeedTutorialProps = { onDone: () => void; height?: number };

/** A 3-ring practice flake that teaches the one trick: the ring after the frost gives it away. */
export const SeedTutorial = ({ onDone, height }: SeedTutorialProps) => {
  const flake = useMemo(() => publicOf(SEED), []);
  const [attempt, setAttempt] = useState<Array<Air | null>>([]);

  const frosted = attempt[1];
  const hint: GameHint =
    frosted === undefined || frosted === null
      ? { text: 'Ring 3 is a cap: the air just before it was humid. Tap Humid.', highlight: 'humid' }
      : frosted === 0
        ? { text: 'Not quite: a cap means the ring before was humid. Tap Undo.', highlight: null }
        : { text: 'Yes! Now grow your twin.', highlight: 'grow' };

  const submit = useCallback(async (tryAttempt: Air[]): Promise<TryResult> => {
    const feedback = feedbackFor(SEED, tryAttempt);
    return { feedback, answer: feedback.twin ? SEED.seq : null };
  }, []);

  return (
    <Game
      flake={flake}
      title="Practice"
      subtitle="learn the trick in one tap"
      maxTries={9}
      {...(height ? { height } : {})}
      hint={hint}
      onAttemptChange={setAttempt}
      submit={submit}
      footer={
        <div className="flex items-center gap-2" style={{ height: 48 }}>
          <span className="text-[12px] opacity-80 flex-1">Frost hides rings. The next ring gives them away.</span>
          <button type="button" className="tf-btn tf-btn-primary tf-pulse" onClick={onDone}>
            Today’s flake →
          </button>
        </div>
      }
    />
  );
};
