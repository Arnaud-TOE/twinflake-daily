import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  DayStats,
  ErrorResponse,
  MyDay,
  TodayResponse,
  TryResponse,
} from '../shared/api.ts';
import type { Air } from '../shared/puzzle/model.ts';
import { Game, type SubmitMeta, type TryResult } from './game/Game.tsx';
import { ResultFooter } from './game/ResultFooter.tsx';
import { setCrowd } from './game/crowd.ts';
import { SeedTutorial } from './game/SeedTutorial.tsx';

// v2: the practice flake now teaches three ideas, so players who only saw
// the one-tap version get it once more.
const SEED_KEY = 'tf:seed:v2';

const readSeedDone = (): boolean => {
  try {
    return window.localStorage.getItem(SEED_KEY) === '1';
  } catch {
    return false;
  }
};

const writeSeedDone = (): void => {
  try {
    window.localStorage.setItem(SEED_KEY, '1');
  } catch {
    // Storage can be unavailable; the seed simply shows again next time.
  }
};

/** Set once the player has grown a twin: from then on the coach stays quiet. */
const COACH_KEY = 'tf:twin:v1';

const readTwinGrown = (): boolean => {
  try {
    return window.localStorage.getItem(COACH_KEY) === '1';
  } catch {
    return true;
  }
};

const writeTwinGrown = (): void => {
  try {
    window.localStorage.setItem(COACH_KEY, '1');
  } catch {
    // Storage can be unavailable; the coach simply shows again next time.
  }
};

const typeOf = (value: unknown): unknown =>
  typeof value === 'object' && value !== null && 'type' in value
    ? value.type
    : undefined;

const isError = (value: unknown): value is ErrorResponse =>
  typeOf(value) === 'error';
const isToday = (value: unknown): value is TodayResponse =>
  typeOf(value) === 'today';
const isTry = (value: unknown): value is TryResponse => typeOf(value) === 'try';

const fetchToday = async (): Promise<TodayResponse> => {
  const res = await fetch('/api/today');
  const data: unknown = await res.json();
  if (!res.ok || !isToday(data))
    throw new Error(isError(data) ? data.message : `HTTP ${res.status}`);
  return data;
};

const postTry = async (
  attempt: Air[],
  meta: SubmitMeta
): Promise<TryResponse> => {
  const res = await fetch('/api/try', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attempt,
      elapsedMs: meta.elapsedMs,
      tryNumber: meta.tryNumber,
    }),
  });
  const data: unknown = await res.json();
  if (!res.ok || !isTry(data))
    throw new Error(isError(data) ? data.message : `HTTP ${res.status}`);
  return data;
};

const useViewportHeight = (): number => {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = (): void => setHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return Math.max(320, height);
};

const WhyPanel = ({ why, onClose }: { why: string[]; onClose: () => void }) => (
  <div className="flex flex-col gap-2 text-[13px]">
    <div className="flex items-center justify-between">
      <span className="font-semibold">Why the flake had to be this way</span>
      <button
        type="button"
        className="tf-btn tf-btn-quiet"
        style={{ height: 36 }}
        onClick={onClose}
      >
        Close
      </button>
    </div>
    <ol className="list-decimal pl-5 flex flex-col gap-1">
      {why.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ol>
    <p className="opacity-70">
      Touching halves always match: the ring after the frost shows the last
      hidden ring.
    </p>
  </div>
);

/** Today's invitation, shown before the first try. */
const introLine = (stats: DayStats): string => {
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  // Says the goal first: a judge's first question is "what am I doing?".
  return twins === 0
    ? 'Make YOURS a twin of TODAY: pick Humid or Dry for each hidden ring.'
    : `Make YOURS a twin of TODAY: pick Humid or Dry for each hidden ring. ${twins} already did.`;
};

/** Best-effort: wake the server (it sleeps when idle) before the player taps Grow. */
const wakeServer = (): void => {
  void fetch('/api/ping').catch(() => undefined);
};

const reportMetric = (name: string, ms: number): void => {
  void fetch('/api/metric', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, ms }),
  }).catch(() => undefined);
};

export const App = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [seedDone, setSeedDone] = useState(readSeedDone);
  // Fixed for the visit: the coach must not vanish in the middle of a flake.
  const [coach] = useState(() => !readTwinGrown());
  const [me, setMe] = useState<MyDay | null>(null);
  const [stats, setStats] = useState<DayStats | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const wokeFor = useRef<{ first: boolean; full: boolean }>({
    first: false,
    full: false,
  });
  const onAttemptChange = useCallback((attempt: Array<Air | null>) => {
    const decided = attempt.filter((a) => a !== null).length;
    const complete = attempt.every((a) => a !== null);
    if (!wokeFor.current.first && decided > 0) {
      wokeFor.current.first = true;
      wakeServer();
    }
    if (!wokeFor.current.full && complete) {
      wokeFor.current.full = true;
      wakeServer();
    }
  }, []);
  const height = useViewportHeight();

  // Every player who finished today drifts in the sky as a crystal.
  const players = stats?.players ?? 0;
  useEffect(() => {
    setCrowd(players);
  }, [players]);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const t0 = performance.now();
    fetchToday()
      .then((data) => {
        reportMetric('today_rtt', performance.now() - t0);
        if (cancelled) return;
        setToday(data);
        setMe(data.me);
        setStats(data.stats);
      })
      .catch((err: unknown) => {
        console.error(err);
        if (!cancelled) setFailure('Could not load today’s flake.');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retry = (): void => {
    setFailure(null);
    setReloadKey((k) => k + 1);
  };

  const submit = useCallback(
    async (attempt: Air[], meta: SubmitMeta): Promise<TryResult> => {
      const t0 = performance.now();
      const res = await postTry(attempt, meta);
      reportMetric('try_rtt', performance.now() - t0);
      setMe(res.me);
      setStats(res.stats);
      if (res.feedback.twin) writeTwinGrown();
      return { feedback: res.feedback, answer: res.me.answer };
    },
    []
  );

  if (failure) {
    return (
      <div
        className="tf-root flex flex-col items-center justify-center gap-3"
        style={{ height }}
      >
        <p className="text-sm opacity-80">{failure}</p>
        <button type="button" className="tf-btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  if (!today || !me || !stats) {
    return (
      <div
        className="tf-root flex flex-col items-center justify-center"
        style={{ height }}
      >
        <p className="text-sm opacity-60 tf-breathe">
          Today’s flake is falling…
        </p>
      </div>
    );
  }

  const fresh = me.tries.length === 0 && !me.done;
  if (!seedDone && fresh) {
    return (
      <SeedTutorial
        height={height}
        onDone={() => {
          writeSeedDone();
          setSeedDone(true);
        }}
      />
    );
  }

  return (
    <Game
      flake={today.flake}
      title={today.number === null ? 'Twinflake' : `Twinflake #${today.number}`}
      subtitle={
        today.number === null ? `Preview · ${today.weekday}` : today.weekday
      }
      maxTries={today.maxTries}
      height={height}
      initialTries={me.tries}
      initialAnswer={me.answer}
      intro={introLine(stats)}
      coach={coach && fresh}
      submit={submit}
      onAttemptChange={onAttemptChange}
      footer={
        <ResultFooter
          me={me}
          stats={stats}
          compact={height < 420}
          hasNotes={today.flake.clues.length > 0}
          onWhy={() => setShowWhy(true)}
          onShared={() => setMe({ ...me, shared: true })}
        />
      }
      overlay={
        showWhy && me.why ? (
          <WhyPanel why={me.why} onClose={() => setShowWhy(false)} />
        ) : undefined
      }
    />
  );
};
