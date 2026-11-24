import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import type { TryFeedback } from '../../shared/puzzle/feedback.ts';
import { glyphOf, type Air, type Glyph } from '../../shared/puzzle/model.ts';
import { clueText } from '../../shared/puzzle/rules.ts';
import type { PublicFlake } from '../../shared/puzzle/types.ts';
import { DAY_THEME, NIGHT_THEME, drawFlake, prepareCanvas, type FlakeRing } from '../render/flake.ts';
import { GlyphIcon } from './GlyphIcon.tsx';
import { GLYPH_LABEL } from './glyphLabels.ts';

export type TryResult = {
  feedback: TryFeedback;
  /** The answer, sent by the server only once the game is over. */
  answer: Air[] | null;
};

export type GameProps = {
  flake: PublicFlake;
  title: string;
  subtitle: string;
  maxTries?: number;
  submit: (attempt: Air[]) => Promise<TryResult>;
};

type PastTry = { attempt: Air[]; feedback: TryFeedback };

const BAND_NAMES = ['A', 'B', 'C', 'D'];
const BLOOM_MS = 260;
const INLINE_HEIGHT = 320;

const glyphsOfAttempt = (attempt: readonly Air[]): Glyph[] =>
  attempt.map((air, i) => glyphOf(i === 0 ? 0 : (attempt[i - 1] ?? 0), air));

const useWidth = (): [RefObject<HTMLDivElement | null>, number] => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
};

const useDarkMode = (): boolean => {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = (): void => setDark(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return dark;
};

const describeFeedback = (fb: TryFeedback, tryNumber: number): string => {
  if (fb.twin) return `Twin! Grown in ${tryNumber} ${tryNumber === 1 ? 'try' : 'tries'}.`;
  const parts = fb.bands.map((band, b) =>
    band.wrong === 0 ? `${BAND_NAMES[b]} ✓` : `${BAND_NAMES[b]} ${band.wrong} wrong`
  );
  if (fb.clearMisreads > 0) {
    parts.push(`${fb.clearMisreads} clear ring${fb.clearMisreads === 1 ? '' : 's'} misread`);
  }
  return `Try ${tryNumber}: ${parts.join(' · ')}`;
};

export const Game = ({ flake, title, subtitle, maxTries = 3, submit }: GameProps) => {
  const [rootRef, width] = useWidth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dark = useDarkMode();
  const [attempt, setAttempt] = useState<Air[]>([]);
  const [tries, setTries] = useState<PastTry[]>([]);
  const [answer, setAnswer] = useState<Air[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [bloomAt, setBloomAt] = useState(0);
  const [now, setNow] = useState(0);

  const n = flake.n;
  const lastTry = tries[tries.length - 1];
  const won = lastTry?.feedback.twin === true;
  const over = won || tries.length >= maxTries;
  const full = attempt.length === n;

  // ---------- Actions ----------
  const grow = useCallback(
    (air: Air) => {
      if (over || busy || attempt.length >= n) return;
      setAttempt((prev) => (prev.length < n ? [...prev, air] : prev));
      setBloomAt(performance.now());
    },
    [over, busy, attempt.length, n]
  );

  const undo = useCallback(() => {
    if (over || busy) return;
    setAttempt((prev) => prev.slice(0, -1));
  }, [over, busy]);

  const submitTry = useCallback(async () => {
    if (over || busy || attempt.length !== n) return;
    setBusy(true);
    try {
      const result = await submit(attempt);
      setTries((prev) => [...prev, { attempt, feedback: result.feedback }]);
      if (result.answer) setAnswer(result.answer);
      if (!result.feedback.twin) setAttempt([]);
    } finally {
      setBusy(false);
    }
  }, [over, busy, attempt, n, submit]);

  // Keyboard: H = humid, D = dry, Backspace = undo, Enter = grow.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase();
      if (key === 'h') grow(1);
      else if (key === 'd') grow(0);
      else if (key === 'backspace') undo();
      else if (key === 'enter') void submitTry();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [grow, undo, submitTry]);

  // Bloom animation clock.
  useEffect(() => {
    if (bloomAt === 0) return;
    let frame = 0;
    const tick = (t: number): void => {
      setNow(t);
      if (t - bloomAt < BLOOM_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bloomAt]);

  // ---------- Layout ----------
  const padding = 12;
  const labelWidth = width < 340 ? 36 : 46;
  const cell = Math.max(14, Math.min(28, Math.floor((width - padding * 2 - labelWidth) / n) - 2));
  const canvasHeight = 104;

  const answerGlyphs = answer ? glyphsOfAttempt(answer) : null;
  const targetRings: FlakeRing[] = flake.rings.map((glyph, i) =>
    answerGlyphs ? (answerGlyphs[i] ?? 'plate') : (glyph ?? 'rime')
  );
  const mine = glyphsOfAttempt(attempt.length > 0 || !lastTry ? attempt : lastTry.attempt);

  // ---------- Canvas ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cssWidth = width - padding * 2;
    const ctx = prepareCanvas(canvas, cssWidth, canvasHeight);
    if (!ctx) return;
    const theme = dark ? NIGHT_THEME : DAY_THEME;
    const radius = Math.min(canvasHeight / 2 - 4, cssWidth / 4 - 8);
    const growth = Math.min(1, Math.max(0.05, (now - bloomAt) / BLOOM_MS));
    const eased = 1 - (1 - growth) ** 3;
    drawFlake(ctx, {
      rings: targetRings,
      slots: n,
      cx: cssWidth / 4,
      cy: canvasHeight / 2,
      radius,
      theme,
    });
    drawFlake(ctx, {
      rings: mine,
      slots: n,
      cx: (cssWidth * 3) / 4,
      cy: canvasHeight / 2,
      radius,
      lastGrowth: attempt.length > 0 ? eased : 1,
      theme,
    });
  });

  // ---------- Render ----------
  const stripRow = (label: string, cells: Array<Glyph | 'rime' | 'empty'>, aria: string) => (
    <div className="flex items-center" style={{ height: cell + 6 }} aria-label={aria}>
      <span
        className="uppercase opacity-60 shrink-0"
        style={{ width: labelWidth, fontSize: labelWidth < 46 ? 9 : 11, letterSpacing: '0.06em' }}
      >
        {label}
      </span>
      <div className="flex" style={{ gap: 2 }}>
        {cells.map((c, i) => (
          <span
            key={i}
            className="flex items-center justify-center"
            style={{ width: cell, height: cell }}
            title={c === 'rime' ? 'hidden under rime' : c === 'empty' ? 'not grown yet' : GLYPH_LABEL[c]}
          >
            <GlyphIcon glyph={c} size={cell} />
          </span>
        ))}
      </div>
    </div>
  );

  const targetCells: Array<Glyph | 'rime' | 'empty'> = targetRings.map((r) => r);
  const mineCells: Array<Glyph | 'rime' | 'empty'> = Array.from(
    { length: n },
    (_, i) => mine[i] ?? 'empty'
  );

  const status = lastTry ? describeFeedback(lastTry.feedback, tries.length) : '';
  const finalLine = over && !won ? 'Out of tries — the frost has thawed. See you tomorrow.' : '';

  return (
    <div
      ref={rootRef}
      className="tf-root flex flex-col select-none"
      style={{ height: INLINE_HEIGHT, padding: `8px ${padding}px`, gap: 4 }}
    >
      <header className="flex items-baseline justify-between" style={{ height: 22 }}>
        <div className="truncate">
          <span className="font-semibold tracking-wide">{title}</span>
          <span className="opacity-60 ml-2 text-sm">{subtitle}</span>
        </div>
        <div className="flex gap-1" aria-label={`${maxTries - tries.length} tries left`}>
          {Array.from({ length: maxTries }, (_, k) => (
            <span
              key={k}
              className="inline-block rounded-full"
              style={{
                width: 8,
                height: 8,
                background: k < tries.length ? 'currentColor' : 'transparent',
                border: '1.5px solid currentColor',
                opacity: 0.7,
              }}
            />
          ))}
        </div>
      </header>

      <canvas ref={canvasRef} aria-label="Today's flake on the left, yours on the right" />

      <div className="flex items-center text-[11px] opacity-80" style={{ height: 12, paddingLeft: labelWidth }}>
        <div className="relative" style={{ width: (cell + 2) * n, height: 12 }}>
          {flake.bands.map((band, b) => (
            <span
              key={b}
              className="absolute text-center whitespace-nowrap"
              style={{ left: band.from * (cell + 2), width: (band.to - band.from + 1) * (cell + 2) - 2 }}
            >
              {(band.to - band.from + 1) * (cell + 2) < 84
                ? `${BAND_NAMES[b]} ❄${band.count ?? '?'}`
                : `❄ ${BAND_NAMES[b]} · ${band.count === null ? '? humid' : `${band.count} humid`}`}
            </span>
          ))}
        </div>
      </div>
      {stripRow('Today', targetCells, "Today's flake, ring by ring")}
      {stripRow('Yours', mineCells, 'Your flake, ring by ring')}

      <div className="text-[12px] opacity-80 truncate" style={{ height: 18 }}>
        {flake.clues.length > 0 ? `☁ ${flake.clues.map(clueText).join(' · ')}` : 'Frost hides rings. The next ring gives them away.'}
      </div>

      <div className="text-[12px] font-medium truncate" style={{ height: 18 }} aria-live="polite">
        {finalLine || status}
      </div>

      <div className="flex items-center gap-2 mt-auto" style={{ height: 48 }}>
        <button
          type="button"
          className="tf-btn tf-btn-quiet"
          onClick={undo}
          disabled={over || busy || attempt.length === 0}
          aria-label="Undo last ring"
        >
          Undo
        </button>
        {full && !over ? (
          <button type="button" className="tf-btn tf-btn-primary flex-1" onClick={() => void submitTry()} disabled={busy}>
            Grow ❄
          </button>
        ) : (
          <>
            <button type="button" className="tf-btn flex-1" onClick={() => grow(0)} disabled={over || busy} aria-label="Dry ring">
              Dry
            </button>
            <button type="button" className="tf-btn flex-1" onClick={() => grow(1)} disabled={over || busy} aria-label="Humid ring">
              Humid
            </button>
          </>
        )}
      </div>
    </div>
  );
};
