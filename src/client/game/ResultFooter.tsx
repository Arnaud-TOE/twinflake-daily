import { showToast } from '@devvit/web/client';
import { useState } from 'react';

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

export const ResultFooter = ({ me, stats, onWhy, onShared }: FooterProps) => {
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
    <div className="flex flex-col gap-2" style={{ minHeight: 80 }}>
      <div className="flex items-center justify-between gap-2">
        <span className="tf-result-title">
          {twinIn ? (
            <>
              Twin <span className="tf-muted">in</span> {twinIn}
            </>
          ) : (
            'No twin today'
          )}
        </span>
        <div className="flex items-center gap-1 min-w-0 overflow-hidden">
          {me.rank && (
            <span className="tf-chip" title="Your rank among today's twins">
              {ordinal(me.rank.position)} of {me.rank.total}
            </span>
          )}
          {streak >= 1 && (
            <span className="tf-chip" title="Daily streak">
              🔥 {streak}
            </span>
          )}
          <span className="tf-chip tf-muted" title="Players today">
            {stats.players <= 1
              ? 'First flake today'
              : `${stats.players} played · ${twins} twins`}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {me.loggedIn ? (
          <>
            <button
              type="button"
              className="tf-btn tf-btn-primary flex-1 whitespace-nowrap"
              style={{ height: 40 }}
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
              {me.shared ? 'Shared ✓' : busy === 'share' ? 'Sharing…' : 'Share'}
            </button>
            {streak >= 1 && (
              <button
                type="button"
                className="tf-btn whitespace-nowrap"
                style={{ height: 40, padding: '0 14px' }}
                onClick={() => void flair()}
                disabled={busy !== null}
                aria-label="Wear your streak as user flair in this community"
                title="Wear your streak as flair"
              >
                {busy === 'flair' ? '…' : `🔥 Flair`}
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
            style={{ height: 40, padding: '0 12px' }}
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
