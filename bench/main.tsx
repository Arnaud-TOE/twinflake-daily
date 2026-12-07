import '../src/client/index.css';

import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import {
  Game,
  type PastTry,
  type TryResult,
} from '../src/client/game/Game.tsx';
import { ResultFooter } from '../src/client/game/ResultFooter.tsx';
import { SeedTutorial } from '../src/client/game/SeedTutorial.tsx';
import { Sky } from '../src/client/game/Sky.tsx';
import { setCrowd } from '../src/client/game/crowd.ts';
import { feedbackFor } from '../src/shared/puzzle/feedback.ts';
import { addDays, generateDay } from '../src/shared/puzzle/generate.ts';
import { toSeq, type Air } from '../src/shared/puzzle/model.ts';
import { publicOf } from '../src/shared/puzzle/rules.ts';

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const WIDTHS = [320, 360, 390, 430, 600, 880];
const HEIGHTS = [320, 512, 720];
const FIRST_DAY = '2026-12-01';

const daysBetween = (a: string, b: string): number =>
  Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000
  );

const Bench = () => {
  const [date, setDate] = useState(FIRST_DAY);
  const [width, setWidth] = useState(360);
  const [height, setHeight] = useState(512);
  const [tutorial, setTutorial] = useState(false);
  const [debug, setDebug] = useState(false);
  const [coach, setCoach] = useState(false);
  const [pastTries, setPastTries] = useState<PastTry[]>([]);
  const day = useMemo(() => generateDay(date), [date]);
  const flake = useMemo(() => publicOf(day.spec), [day]);
  const number = daysBetween(FIRST_DAY, date) + 1;

  let tries = 0;
  const submit = async (attempt: Air[]): Promise<TryResult> => {
    tries += 1;
    const feedback = feedbackFor(day.spec, attempt);
    const done = feedback.twin || tries >= 3;
    return { feedback, answer: done ? day.spec.seq : null };
  };

  return (
    <div
      style={{
        padding: 16,
        fontFamily: 'system-ui',
        display: 'grid',
        gap: 12,
        position: 'relative',
        zIndex: 1,
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <button onClick={() => setDate(addDays(date, -1))}>◀</button>
        <strong>
          {date} · {DAY_NAMES[day.weekday]}
        </strong>
        <button onClick={() => setDate(addDays(date, 1))}>▶</button>
        {WIDTHS.map((w) => (
          <button
            key={w}
            onClick={() => setWidth(w)}
            style={{ fontWeight: w === width ? 700 : 400 }}
          >
            {w}px
          </button>
        ))}
        {HEIGHTS.map((h) => (
          <button
            key={h}
            onClick={() => setHeight(h)}
            style={{ fontWeight: h === height ? 700 : 400 }}
          >
            h{h}
          </button>
        ))}
        <label>
          <input
            type="checkbox"
            checked={debug}
            onChange={(e) => setDebug(e.target.checked)}
          />{' '}
          debug
        </label>
        <label>
          <input
            type="checkbox"
            checked={tutorial}
            onChange={(e) => setTutorial(e.target.checked)}
          />{' '}
          tutorial
        </label>
        <label>
          <input
            type="checkbox"
            checked={coach}
            onChange={(e) => setCoach(e.target.checked)}
          />{' '}
          coach
        </label>
      </div>
      <div style={{ width, outline: '1px dashed rgba(127,127,127,0.5)' }}>
        {tutorial ? (
          <SeedTutorial
            key={`seed:${height}`}
            height={height}
            onDone={() => setTutorial(false)}
          />
        ) : (
          <Game
            key={`${date}:${height}:${coach}`}
            coach={coach}
            flake={flake}
            title={`Twinflake #${number}`}
            subtitle={DAY_NAMES[day.weekday] ?? ''}
            height={height}
            intro="Make YOURS a twin of TODAY: pick Humid or Dry for each hidden ring. 10 already did."
            submit={submit}
            onTry={(_, tries) => setPastTries(tries)}
            footer={
              <ResultFooter
                me={{
                  loggedIn: true,
                  username: 'you',
                  tries: pastTries,
                  done: true,
                  answer: null,
                  why: ['Sample explanation line.'],
                  rank: { position: 1, total: 10 },
                  streak: { current: 5, best: 5, freezes: 1 },
                  shared: false,
                  cracked: null,
                }}
                stats={{
                  players: 12,
                  twins: [3, 5, 2],
                  cracked: { leak: 6, count: 3, note: 1, luck: 1 },
                  firstTries: { players: 12, missedByBand: [4, 9] },
                }}
                compact={height < 420}
                hasNotes={flake.clues.length > 0}
                onWhy={() => undefined}
                onShared={() => undefined}
              />
            }
          />
        )}
      </div>
      {debug && (
        <pre style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>
          {JSON.stringify(
            {
              answer: toSeq(toMaskOf(day.spec.seq), day.spec.n).join(''),
              difficulty: day.validation.difficulty,
              tierMax: day.validation.solve.tierMax,
              steps: day.validation.solve.steps.map(
                (s) =>
                  `r${s.round} T${s.tier} ring ${s.ring}=${s.value} (${s.reason.kind})`
              ),
            },
            null,
            2
          )}
        </pre>
      )}
    </div>
  );
};

const toMaskOf = (seq: readonly Air[]): number =>
  seq.reduce<number>((m, a, i) => m | (a << i), 0);

setCrowd(12);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Sky />
      <Bench />
    </StrictMode>
  );
}
