import { context, navigateTo, showForm, showToast } from '@devvit/web/client';
import { useEffect, useState } from 'react';

import type { DayStats, MyDay } from '../../shared/api.ts';
import {
  CRACK_CHIP,
  CRACK_KEYS,
  CRACK_PHRASE,
  isCrackKey,
  topCrack,
  type CrackCounts,
  type CrackKey,
} from '../../shared/cracked.ts';
import { troubleSpot } from '../../shared/snowfall.ts';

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
  /** Whether today's flake had weather notes (else that answer is hidden). */
  hasNotes?: boolean;
  onWhy: () => void;
  onShared: () => void;
};

const postJson = async (
  url: string,
  body: unknown = {}
): Promise<{ ok: boolean; message: string; data: unknown }> => {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data: unknown = await res.json();
    const message = isErrorBody(data) ? data.message : '';
    return { ok: res.ok, message, data };
  } catch {
    return { ok: false, message: 'No connection. Try again.', data: null };
  }
};

/** True when /api/join really subscribed the player. */
const joinedNow = (data: unknown): boolean =>
  typeof data === 'object' &&
  data !== null &&
  'joined' in data &&
  data.joined === true;

/** Reads the community counts out of a /api/cracked answer. */
const countsOf = (data: unknown): CrackCounts | null => {
  if (typeof data !== 'object' || data === null || !('stats' in data))
    return null;
  const stats = data.stats;
  if (typeof stats !== 'object' || stats === null || !('cracked' in stats))
    return null;
  const cracked = stats.cracked;
  if (typeof cracked !== 'object' || cracked === null) return null;
  const read = (key: CrackKey): number => {
    const value: unknown = key in cracked ? Reflect.get(cracked, key) : 0;
    return typeof value === 'number' ? value : 0;
  };
  return {
    leak: read('leak'),
    count: read('count'),
    note: read('note'),
    luck: read('luck'),
  };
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
  hasNotes = true,
  onWhy,
  onShared,
}: FooterProps) => {
  const [busy, setBusy] = useState<'share' | 'flair' | 'join' | 'crack' | null>(
    null
  );
  const [joined, setJoined] = useState(false);
  const [crack, setCrack] = useState<CrackKey | null>(me.cracked);
  const [counts, setCounts] = useState<CrackCounts>(stats.cracked);
  const now = useClock(30_000);
  const last = me.tries[me.tries.length - 1];
  const twinIn = last?.feedback.twin ? me.tries.length : null;
  const twins = stats.twins.reduce((a, b) => a + b, 0);
  const streak = me.streak?.current ?? 0;
  const sub = subredditName();

  // Small crowds read as "nobody plays": counts appear from 10 players on.
  const crowd = stats.players >= 10;
  const facts = [
    crowd && me.rank
      ? `${ordinal(me.rank.position)} of ${me.rank.total}`
      : null,
    streak >= 1 ? `🔥 ${streak}-day streak` : null,
    crowd
      ? `${stats.players} played · ${twins} twins`
      : twinIn
        ? 'one of today’s first twins'
        : 'one of today’s first players',
  ].filter((fact): fact is string => fact !== null);

  const crackKeys = CRACK_KEYS.filter((key) => key !== 'note' || hasNotes);
  // The day's trouble spot, once enough people tried (a talking point).
  const trouble = troubleSpot(stats, 5);
  const others = Math.max(0, stats.players - 1);
  const top = topCrack(counts);

  const answer = async (key: CrackKey): Promise<void> => {
    setBusy('crack');
    setCrack(key);
    const res = await postJson('/api/cracked', { key });
    setBusy(null);
    const next = countsOf(res.data);
    if (res.ok && next) {
      setCounts(next);
      const chosen =
        typeof res.data === 'object' &&
        res.data !== null &&
        'cracked' in res.data &&
        isCrackKey(res.data.cracked)
          ? res.data.cracked
          : key;
      setCrack(chosen);
    } else {
      setCrack(null);
      showToast(res.message || 'Could not save your answer.');
    }
  };

  /**
   * Reddit's own form asks for an optional line on how the player solved it:
   * the comment then starts a conversation, not just a score.
   */
  const askNote = async (): Promise<string | null | 'cancel'> => {
    try {
      const res = await showForm({
        title: 'Share your flake',
        description:
          'Your spoiler-free grid goes under today’s snowfall. Add one line on how you solved it, if you like.',
        acceptLabel: 'Share',
        fields: [
          {
            type: 'string',
            name: 'note',
            label: 'How did you crack it? (optional)',
            helpText:
              'Shown as a spoiler. Example: the cap after band A gave it away.',
          },
        ],
      });
      if (res.action === 'CANCELED') return 'cancel';
      const value: unknown = res.values.note;
      return typeof value === 'string' ? value : null;
    } catch {
      // No form outside Reddit (local bench): share without a note.
      return null;
    }
  };

  const share = async (): Promise<void> => {
    const note = await askNote();
    if (note === 'cancel') return;
    setBusy('share');
    const res = await postJson('/api/share', { note });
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
    if (res.ok && joinedNow(res.data)) {
      setJoined(true);
      showToast(`Joined r/${sub}: tomorrow’s flake will be in your feed ❄`);
    } else if (res.ok) {
      // Reddit did not let the app subscribe for the player: open the
      // community, where Reddit's own Join button does it in one tap.
      showToast(`Tap Join on r/${sub} to get tomorrow’s flake ❄`);
      navigateTo(`https://www.reddit.com/r/${sub}/`);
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
            {others > 0
              ? `❄ you + ${others} in today’s sky`
              : 'First crystal in today’s sky'}
          </span>
        )}
      </div>
      <div className="tf-result-facts truncate">{facts.join(' · ')}</div>
      {trouble && !compact && (
        <div className="tf-result-trouble truncate">
          Band {trouble.band} tripped up {trouble.percent}% of players on their
          first try.
        </div>
      )}
      {me.loggedIn && !compact && (
        <div className="tf-cracked" aria-label="What cracked it?">
          {crack === null ? (
            <>
              <span className="tf-cracked-q">What cracked it?</span>
              <div className="tf-cracked-grid">
                {crackKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="tf-crack-chip"
                    onClick={() => void answer(key)}
                    disabled={busy !== null}
                  >
                    {CRACK_CHIP[key]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <span className="tf-cracked-line">
              {top && top.total >= 3
                ? `${top.percent}% cracked it with ${CRACK_PHRASE[top.key]}`
                : `You cracked it with ${CRACK_PHRASE[crack]}`}
              {top && top.total >= 3 && top.key !== crack
                ? ` · you: ${CRACK_PHRASE[crack]}`
                : ''}
            </span>
          )}
        </div>
      )}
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
