import { context, showToast } from '@devvit/web/client';
import { useEffect, useState } from 'react';

import type { DayStats, MyDay } from '../../shared/api.ts';

const isErrorBody = (
  value: unknown
): value is { type: 'error'; message: string } =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  value.type === 'error' &&
  'message' in value &&
  typeof value.message === 'string';

type FooterProps = {
  me: MyDay;
  stats: DayStats;
  /** Short layout for a 320 px post: no countdown row. */
  compact?: boolean;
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
    const message = isErrorBody(data) ? data.message : '';
    return { ok: res.ok, message };
  } catch {
    return { ok: false, message: 'No connection. Try again.' };
  }
};

/** The community this post lives in (the local bench has no Devvit context). */
const subredditName = (): string => {
  try {
    return context.subredditName ?? 'Twinflake';
  } catch {
    return 'Twinflake';
  }
};

/** Milliseconds until the next flake (00:00 UTC). */
const untilNextFlake = (now: number): number => {
  const d = new Date(now);
  const next = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() + 1
  );
  return next - now;
};

const formatWait = (ms: number): string => {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
};

const useClock = (everyMs: number): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
};

export const ResultFooter = ({
  me,
  stats,
  compact = false,
  onWhy,
  onShared,
}: FooterProps) => {
  const [busy, setBusy] = useState<'share' | 'flair' | 'join' | null>(null);
  const [joined, setJoined] = useState(false);
  const now = useClock(30_000);
  const last = me.tries[me.tries.length - 1];
  const twinIn = last?.feedback.twin ? me.tries.length : null;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  const streak = me.streak?.current ?? 0;
  const sub = subredditName();

  const facts = [
    me.rank ? `${ordinal(me.rank.position)} of ${me.rank.total}` : null,
    streak >= 1 ? `🔥 ${streak}-day streak` : null,
    stats.players <= 1
      ? 'first flake today'
      : `${stats.players} played · ${twins} twins`,
  ].filter((fact): fact is string => fact !== null);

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

  const join = async (): Promise<void> => {
    setBusy('join');
    const res = await postJson('/api/join');
    setBusy(null);
    if (res.ok) {
      setJoined(true);
      showToast(`Joined r/${sub}: tomorrow’s flake will be in your feed ❄`);
    } else {
      showToast(res.message || 'Could not join. Try again.');
    }
  };

  return (
    <div className="flex flex-col" style={{ gap: compact ? 5 : 7 }}>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className="tf-result-title"
          style={{ fontSize: compact ? 26 : 32 }}
        >
          {twinIn ? (
            <>
              Twin <span className="tf-muted">in</span> {twinIn}
            </>
          ) : (
            'No twin today'
          )}
        </span>
        {!compact && (
          <span className="tf-muted text-[12px] font-semibold whitespace-nowrap">
            {twinIn ? 'Today’s flake, grown' : 'The frost has thawed'}
          </span>
        )}
      </div>
      <div className="tf-result-facts truncate">{facts.join(' · ')}</div>
      <div className="flex items-center gap-2">
        {me.loggedIn ? (
          <>
            <button
              type="button"
              className="tf-btn tf-btn-primary flex-1 whitespace-nowrap"
              style={{ height: compact ? 38 : 42 }}
              onClick={() => void share()}
              disabled={me.shared || busy !== null}
              aria-label="Share your spoiler-free result as a comment"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.5-5.4A8.5 8.5 0 1 1 21 12z" />
              </svg>
              {me.shared
                ? 'Shared ✓'
                : busy === 'share'
                  ? 'Sharing…'
                  : 'Share result'}
            </button>
            {streak >= 1 && (
              <button
                type="button"
                className="tf-btn tf-btn-quiet whitespace-nowrap"
                style={{ height: compact ? 38 : 42, padding: '0 12px' }}
                onClick={() => void flair()}
                disabled={busy !== null}
                aria-label="Wear your streak as user flair in this community"
                title="Wear your streak as flair"
              >
                {busy === 'flair' ? '…' : 'Flair'}
              </button>
            )}
          </>
        ) : (
          <span className="tf-muted text-[12.5px] flex-1">
            Log in to keep a streak and share.
          </span>
        )}
        {me.why && me.why.length > 0 && (
          <button
            type="button"
            className="tf-btn tf-btn-quiet whitespace-nowrap"
            style={{ height: compact ? 38 : 42, padding: '0 12px' }}
            onClick={onWhy}
          >
            Why?
          </button>
        )}
      </div>
      {!compact && (
        <div className="tf-next">
          <span className="truncate">
            Next flake in{' '}
            <b className="tf-next-time">{formatWait(untilNextFlake(now))}</b>
          </span>
          {me.loggedIn && (
            <button
              type="button"
              className="tf-link-btn whitespace-nowrap"
              onClick={() => void join()}
              disabled={joined || busy !== null}
            >
              {joined
                ? 'Joined ✓'
                : busy === 'join'
                  ? 'Joining…'
                  : `Join r/${sub}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const ordinal = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
