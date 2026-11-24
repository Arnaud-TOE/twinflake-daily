import { useCallback, useEffect, useState } from 'react';

import type { DayStats, ErrorResponse, MyDay, TodayResponse, TryResponse } from '../shared/api.ts';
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
  typeof value === 'object' && value !== null && 'type' in value ? value.type : undefined;

const isError = (value: unknown): value is ErrorResponse => typeOf(value) === 'error';
const isToday = (value: unknown): value is TodayResponse => typeOf(value) === 'today';
const isTry = (value: unknown): value is TryResponse => typeOf(value) === 'try';

const fetchToday = async (): Promise<TodayResponse> => {
  const res = await fetch('/api/today');
  const data: unknown = await res.json();
  if (!res.ok || !isToday(data)) throw new Error(isError(data) ? data.message : `HTTP ${res.status}`);
  return data;
};

const postTry = async (attempt: Air[], meta: SubmitMeta): Promise<TryResponse> => {
  const res = await fetch('/api/try', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attempt, elapsedMs: meta.elapsedMs, tryNumber: meta.tryNumber }),
  });
  const data: unknown = await res.json();
  if (!res.ok || !isTry(data)) throw new Error(isError(data) ? data.message : `HTTP ${res.status}`);
  return data;
};

const ResultFooter = ({ me, stats }: { me: MyDay; stats: DayStats }) => {
  const last = me.tries[me.tries.length - 1];
  const twinIn = last?.feedback.twin ? me.tries.length : null;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-col gap-1 text-[12px]" style={{ minHeight: 48 }}>
      <div className="flex justify-between gap-2">
        <span className="font-semibold">
          {twinIn ? `Twin in ${twinIn}` : 'No twin today'}
          {me.rank ? ` · ${ordinal(me.rank.position)} of ${me.rank.total} today` : ''}
        </span>
        <span className="opacity-70">
          {stats.players === 1 ? 'You are the first flake today' : `${stats.players} played · ${twins} twins`}
        </span>
      </div>
      <div className="opacity-70">
        {me.loggedIn ? 'Come back tomorrow: a new flake falls at 00:00 UTC.' : 'Log in to keep your streak and rank.'}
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

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchToday()
      .then((data) => {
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

  const submit = useCallback(async (attempt: Air[], meta: SubmitMeta): Promise<TryResult> => {
    const res = await postTry(attempt, meta);
    setMe(res.me);
    setStats(res.stats);
    return { feedback: res.feedback, answer: res.me.answer };
  }, []);

  if (failure) {
    return (
      <div className="tf-root flex flex-col items-center justify-center gap-3" style={{ height: 320 }}>
        <p className="text-sm opacity-80">{failure}</p>
        <button type="button" className="tf-btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  if (!today || !me || !stats) {
    return (
      <div className="tf-root flex flex-col items-center justify-center" style={{ height: 320 }}>
        <p className="text-sm opacity-60 tf-breathe">Today’s flake is falling…</p>
      </div>
    );
  }

  const fresh = me.tries.length === 0 && !me.done;
  if (!seedDone && fresh) {
    return (
      <SeedTutorial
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
      title={today.label}
      subtitle={today.weekday}
      maxTries={today.maxTries}
      initialTries={me.tries}
      initialAnswer={me.answer}
      submit={submit}
      footer={<ResultFooter me={me} stats={stats} />}
    />
  );
};
