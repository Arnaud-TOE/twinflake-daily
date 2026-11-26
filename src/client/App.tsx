import { showToast } from '@devvit/web/client';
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
import { SeedTutorial } from './game/SeedTutorial.tsx';

const SEED_KEY = 'tf:seed:v1';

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
      Clear rings show their own air; the ring after the frost gives the hidden
      one away.
    </p>
  </div>
);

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

type FooterProps = {
  me: MyDay;
  stats: DayStats;
  onWhy: () => void;
  onShared: () => void;
};

const postJson = async (
  url: string
): Promise<{ ok: boolean; message: string }> => {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data: unknown = await res.json();
    const message = isError(data) ? data.message : '';
    return { ok: res.ok, message };
  } catch {
    return { ok: false, message: 'No connection. Try again.' };
  }
};

const ResultFooter = ({ me, stats, onWhy, onShared }: FooterProps) => {
  const [busy, setBusy] = useState<'share' | 'flair' | null>(null);
  const last = me.tries[me.tries.length - 1];
  const twinIn = last?.feedback.twin ? me.tries.length : null;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  const streak = me.streak?.current ?? 0;

  const share = async (): Promise<void> => {
    setBusy('share');
    const res = await postJson('/api/share');
    setBusy(null);
    if (res.ok) {
      onShared();
      showToast('Your flake joined today’s snowfall in the comments ❄');
    } else {
      showToast(res.message || 'Could not share. Try again.');
    }
  };

  const flair = async (): Promise<void> => {
    setBusy('flair');
    const res = await postJson('/api/flair');
    setBusy(null);
    showToast(
      res.ok
        ? `You now wear your ❄ ${streak}-day streak`
        : res.message || 'Could not set your flair.'
    );
  };

  return (
    <div className="flex flex-col gap-1 text-[12px]" style={{ minHeight: 48 }}>
      <div className="flex justify-between gap-2">
        <span className="font-semibold truncate">
          {twinIn ? `Twin in ${twinIn}` : 'No twin today'}
          {me.rank ? ` · ${ordinal(me.rank.position)} of ${me.rank.total}` : ''}
          {streak >= 1 ? ` · 🔥 ${streak}` : ''}
        </span>
        <span className="opacity-70 shrink-0">
          {stats.players <= 1
            ? 'First flake today'
            : `${stats.players} played · ${twins} twins`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {me.loggedIn ? (
          <>
            <button
              type="button"
              className="tf-btn tf-btn-primary flex-1"
              style={{ height: 34 }}
              onClick={() => void share()}
              disabled={me.shared || busy !== null}
              aria-label="Share your spoiler-free result as a comment"
            >
              {me.shared
                ? 'Shared ✓'
                : busy === 'share'
                  ? 'Sharing…'
                  : 'Share result'}
            </button>
            {streak >= 1 && (
              <button
                type="button"
                className="tf-btn tf-btn-quiet"
                style={{ height: 34 }}
                onClick={() => void flair()}
                disabled={busy !== null}
                aria-label="Wear your streak as user flair in this community"
              >
                {busy === 'flair' ? '…' : 'Wear streak'}
              </button>
            )}
          </>
        ) : (
          <span className="opacity-70 flex-1">
            Log in to keep a streak and share.
          </span>
        )}
        {me.why && me.why.length > 0 && (
          <button
            type="button"
            className="tf-btn tf-btn-quiet"
            style={{ height: 34 }}
            onClick={onWhy}
          >
            Why?
          </button>
        )}
      </div>
    </div>
  );
};

const ordinal = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

export const App = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [seedDone, setSeedDone] = useState(readSeedDone);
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
      submit={submit}
      onAttemptChange={onAttemptChange}
      footer={
        <ResultFooter
          me={me}
          stats={stats}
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
