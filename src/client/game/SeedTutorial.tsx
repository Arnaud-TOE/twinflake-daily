import { useCallback, useMemo, useState } from 'react';

import { feedbackFor } from '../../shared/puzzle/feedback.ts';
import type { Air } from '../../shared/puzzle/model.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import { SEED } from '../../shared/puzzle/seed.ts';
import { Game, type GameHint, type TryResult } from './Game.tsx';

const STEPS: readonly GameHint[] = [
  { text: 'Ring 1 is a branch: the air turned humid. Tap Humid.', highlight: 'humid' },
  { text: 'Ring 2 hides under frost. The cap after it says it was humid.', highlight: 'humid' },
  { text: 'Ring 3 is a cap: humid air turned dry. Tap Dry.', highlight: 'dry' },
  { text: 'Now grow your twin.', highlight: 'grow' },
];

type SeedTutorialProps = { onDone: () => void };

/** A 3-ring practice flake that teaches the one trick: the ring after the frost leaks it. */
export const SeedTutorial = ({ onDone }: SeedTutorialProps) => {
  const flake = useMemo(() => publicOf(SEED), []);
  const [attempt, setAttempt] = useState<Air[]>([]);

  const offTrack = attempt.some((air, i) => air !== SEED.seq[i]);
  const hint: GameHint = offTrack
    ? { text: 'Not quite. Undo, then follow the glow.', highlight: null }
    : (STEPS[attempt.length] ?? { text: '', highlight: null });

  const submit = useCallback(async (tryAttempt: Air[]): Promise<TryResult> => {
    const feedback = feedbackFor(SEED, tryAttempt);
    return { feedback, answer: feedback.twin ? SEED.seq : null };
  }, []);

  return (
    <Game
      flake={flake}
      title="Practice"
      subtitle="a tiny flake to learn the trick"
      maxTries={9}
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
