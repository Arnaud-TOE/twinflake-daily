import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

import type { TryFeedback } from '../../shared/puzzle/feedback.ts';
import {
  GLYPH_AIRS,
  glyphOf,
  type Air,
  type Glyph,
} from '../../shared/puzzle/model.ts';
import { clueText } from '../../shared/puzzle/rules.ts';
import type { PublicFlake } from '../../shared/puzzle/types.ts';
import {
  DAY_THEME,
  NIGHT_THEME,
  drawFlake,
  prepareCanvas,
  type FlakeRing,
} from '../render/flake.ts';
import { GlyphIcon } from './GlyphIcon.tsx';
import { HelpPanel } from './HelpPanel.tsx';
import { GLYPH_LABEL } from './glyphLabels.ts';

export type TryResult = {
  feedback: TryFeedback;
  /** The answer, sent by the server only once the game is over. */
  answer: Air[] | null;
};

export type PastTry = { attempt: Air[]; feedback: TryFeedback };

export type SubmitMeta = { elapsedMs: number; tryNumber: number };

/** A guided-step hint (tutorial seed): a line of text and a button to pulse. */
export type GameHint = {
  text: string;
  highlight: 'dry' | 'humid' | 'grow' | null;
};

export type GameProps = {
  flake: PublicFlake;
  title: string;
  subtitle: string;
  maxTries?: number;
  /** Total height in CSS pixels (defaults to 320, the inline post height). */
  height?: number;
  initialTries?: PastTry[];
  initialAnswer?: Air[] | null;
  /** Shown instead of the controls once the game is over (stats, rank, buttons). */
  footer?: ReactNode;
  /** Shown over the board (e.g. the "why" explanation). */
  overlay?: ReactNode;
  hint?: GameHint | null;
  /** Full attempt, with null for frosted rings not decided yet. */
  onAttemptChange?: (attempt: Array<Air | null>) => void;
  onTry?: (result: TryResult, tries: PastTry[]) => void;
  submit: (attempt: Air[], meta: SubmitMeta) => Promise<TryResult>;
};

const BAND_NAMES = ['A', 'B', 'C', 'D'];
const BLOOM_MS = 260;

type Cell = Glyph | 'rime' | 'empty';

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
  if (fb.twin)
    return `Twin! Grown in ${tryNumber} ${tryNumber === 1 ? 'try' : 'tries'}.`;
  const parts = fb.bands.map((band, b) =>
    band.wrong === 0
      ? `${BAND_NAMES[b]} ✓`
      : `${BAND_NAMES[b]}: ${band.wrong} wrong`
  );
  if (fb.clearMisreads > 0) {
    parts.push(
      `${fb.clearMisreads} clear ring${fb.clearMisreads === 1 ? '' : 's'} misread`
    );
  }
  return `Try ${tryNumber}: ${parts.join(' · ')}`;
};

/** Glyphs of a (possibly partial) flake; a visible ring whose previous ring is undecided keeps today's glyph. */
const glyphsOf = (
  attempt: ReadonlyArray<Air | null>,
  target: ReadonlyArray<Glyph | null>
): Cell[] =>
  attempt.map((cur, i) => {
    if (cur === null) return 'rime';
    const prev = i === 0 ? 0 : attempt[i - 1];
    if (prev === null || prev === undefined) return target[i] ?? 'empty';
    return glyphOf(prev, cur);
  });

export const Game = ({
  flake,
  title,
  subtitle,
  maxTries = 3,
  height = 320,
  initialTries = [],
  initialAnswer = null,
  footer,
  overlay,
  hint = null,
  onAttemptChange,
  onTry,
  submit,
}: GameProps) => {
  const [rootRef, width] = useWidth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstTapAt = useRef<number | null>(null);
  const dark = useDarkMode();
  const n = flake.n;

  /** Rings under frost: the only decisions the player makes. */
  const hidden = useMemo(
    () => flake.rings.flatMap((glyph, i) => (glyph === null ? [i] : [])),
    [flake]
  );
  /** Visible rings show their own air: they are filled in for the player. */
  const known = useMemo(
    () =>
      flake.rings.map((glyph): Air | null =>
        glyph === null ? null : GLYPH_AIRS[glyph].cur
      ),
    [flake]
  );

  const lastInitial = initialTries[initialTries.length - 1];
  const [choices, setChoices] = useState<Array<Air | null>>(() =>
    hidden.map((ring) => lastInitial?.attempt[ring] ?? null)
  );
  const [cursor, setCursor] = useState(() => {
    const first = choices.findIndex((c) => c === null);
    return first === -1 ? 0 : first;
  });
  const [tries, setTries] = useState<PastTry[]>(initialTries);
  const [answer, setAnswer] = useState<Air[] | null>(initialAnswer);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bloom, setBloom] = useState<{ ring: number; at: number } | null>(null);
  /** True after tapping a frosted ring to change it while the flake is complete. */
  const [editing, setEditing] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [now, setNow] = useState(0);

  const lastTry = tries[tries.length - 1];
  const won = lastTry?.feedback.twin === true;
  const over = won || tries.length >= maxTries || answer !== null;
  const full = choices.every((c) => c !== null);
  const changedSinceTry =
    !lastTry || hidden.some((ring, k) => choices[k] !== lastTry.attempt[ring]);

  const attempt = useMemo(
    () =>
      known.map((value, i) => {
        if (value !== null) return value;
        const k = hidden.indexOf(i);
        return choices[k] ?? null;
      }),
    [known, hidden, choices]
  );

  useEffect(() => {
    onAttemptChange?.(attempt);
  }, [attempt, onAttemptChange]);

  // ---------- Actions ----------
  const choose = useCallback(
    (air: Air) => {
      if (over || busy || hidden.length === 0) return;
      if (firstTapAt.current === null) firstTapAt.current = performance.now();
      const k = Math.min(cursor, hidden.length - 1);
      const next = choices.map((c, j) => (j === k ? air : c));
      setChoices(next);
      setEditing(false);
      setBloom({ ring: hidden[k] ?? 0, at: performance.now() });
      const after = next.findIndex((c, j) => j > k && c === null);
      const anyEmpty = next.findIndex((c) => c === null);
      setCursor(
        after !== -1
          ? after
          : anyEmpty !== -1
            ? anyEmpty
            : Math.min(k + 1, hidden.length - 1)
      );
    },
    [over, busy, hidden, cursor, choices]
  );

  const undo = useCallback(() => {
    if (over || busy) return;
    let k = -1;
    for (let j = choices.length - 1; j >= 0; j -= 1) {
      if (choices[j] !== null) {
        k = j;
        break;
      }
    }
    if (k === -1) return;
    setChoices(choices.map((c, j) => (j === k ? null : c)));
    setCursor(k);
  }, [over, busy, choices]);

  const submitTry = useCallback(async () => {
    if (over || busy || !full || !changedSinceTry) return;
    const full_attempt = attempt.map((a): Air => a ?? 0);
    setBusy(true);
    setFailed(false);
    try {
      const elapsedMs =
        firstTapAt.current === null
          ? 0
          : performance.now() - firstTapAt.current;
      const result = await submit(full_attempt, {
        elapsedMs,
        tryNumber: tries.length + 1,
      });
      const nextTries = [
        ...tries,
        { attempt: full_attempt, feedback: result.feedback },
      ];
      setTries(nextTries);
      if (result.answer) setAnswer(result.answer);
      onTry?.(result, nextTries);
    } catch (err) {
      console.error('Try failed', err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [over, busy, full, changedSinceTry, attempt, submit, tries, onTry]);

  // Keyboard: H = humid, D = dry, Backspace = undo, Enter = grow.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key === 'h') choose(1);
      else if (key === 'd') choose(0);
      else if (key === 'backspace') undo();
      else if (key === 'enter') void submitTry();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, undo, submitTry]);

  // Bloom animation clock.
  useEffect(() => {
    if (!bloom) return;
    let frame = 0;
    const tick = (t: number): void => {
      setNow(t);
      if (t - bloom.at < BLOOM_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bloom]);

  // ---------- Layout ----------
  const padding = 12;
  const labelWidth = width < 340 ? 36 : 46;
  const cell = Math.max(
    14,
    Math.min(30, Math.floor((width - padding * 2 - labelWidth) / n) - 2)
  );
  // One line per weather-log clue (at least one line for the hint).
  const infoLines = hint ? 1 : Math.max(1, flake.clues.length);
  const fixed =
    16 + 22 + 12 + 2 * (cell + 6) + 18 * infoLines + 18 + 48 + 7 * 4;
  const canvasHeight = Math.max(64, Math.min(440, height - fixed));

  const answerGlyphs = answer ? glyphsOf(answer, flake.rings) : null;
  const targetCells: Cell[] = flake.rings.map((glyph, i) =>
    answerGlyphs ? (answerGlyphs[i] ?? 'empty') : (glyph ?? 'rime')
  );
  const mineCells: Cell[] = glyphsOf(attempt, flake.rings);
  const activeRing =
    !over && hidden.length > 0 && (!full || editing)
      ? hidden[Math.min(cursor, hidden.length - 1)]
      : undefined;

  // One label format for every band, chosen so the narrowest band still fits.
  const narrowestBand = Math.min(
    ...flake.bands.map((band) => band.to - band.from + 1)
  );
  const fullBandLabels = (narrowestBand + 1) * (cell + 2) >= 74;
  const bandLabel = (b: number, count: number | null): string => {
    const name = BAND_NAMES[b] ?? '?';
    const value = count === null ? '?' : String(count);
    return fullBandLabels
      ? `❄ ${name} · ${value} humid`
      : `❄ ${name} · ${value}`;
  };

  // ---------- Canvas ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cssWidth = width - padding * 2;
    const ctx = prepareCanvas(canvas, cssWidth, canvasHeight);
    if (!ctx) return;
    const theme = dark ? NIGHT_THEME : DAY_THEME;
    const growth = bloom
      ? Math.min(1, Math.max(0.05, (now - bloom.at) / BLOOM_MS))
      : 1;
    const eased = 1 - (1 - growth) ** 3;
    const toRings = (cells: Cell[]): FlakeRing[] =>
      cells.map((c) => (c === 'empty' ? 'rime' : c));
    const decided = new Set(hidden.filter((_, k) => choices[k] !== null));
    const label = (
      text: string,
      x: number,
      y: number,
      align: CanvasTextAlign,
      color: string
    ): void => {
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.75;
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = align;
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    // Narrow boards (phones): one big flake. The clear rings are the same in
    // both flakes, so today's flake is drawn once and your choices thaw its frost.
    if (cssWidth < 520) {
      const radius = Math.max(
        24,
        Math.min(canvasHeight / 2 - 6, cssWidth / 2 - 6)
      );
      drawFlake(ctx, {
        rings: toRings(answer ? targetCells : mineCells),
        slots: n,
        cx: cssWidth / 2,
        cy: canvasHeight / 2,
        radius,
        lastGrowth: eased,
        growRing: bloom && !answer ? bloom.ring : -1,
        ...(answer ? {} : { accentRings: decided }),
        theme,
      });
      label('TODAY', 0, 8, 'left', theme.ice);
      if (!answer && decided.size > 0)
        label('● YOUR CHOICES', cssWidth, 8, 'right', theme.accent);
      return;
    }

    // Wide boards: today's flake and yours, side by side.
    const radius = Math.max(
      20,
      Math.min((canvasHeight - 14) / 2 - 4, cssWidth / 4 - 8)
    );
    const cy = (canvasHeight - 14) / 2;
    drawFlake(ctx, {
      rings: toRings(targetCells),
      slots: n,
      cx: cssWidth / 4,
      cy,
      radius,
      theme,
    });
    drawFlake(ctx, {
      rings: toRings(mineCells),
      slots: n,
      cx: (cssWidth * 3) / 4,
      cy,
      radius,
      lastGrowth: eased,
      growRing: bloom ? bloom.ring : -1,
      ...(answer ? {} : { accentRings: decided }),
      theme,
    });
    label('TODAY', cssWidth / 4, canvasHeight - 6, 'center', theme.ice);
    label('YOURS', (cssWidth * 3) / 4, canvasHeight - 6, 'center', theme.ice);
  });

  // ---------- Render ----------
  const stripRow = (
    label: string,
    cells: Cell[],
    aria: string,
    options: { mine: boolean }
  ) => (
    <div
      className="flex items-center"
      style={{ height: cell + 6 }}
      aria-label={aria}
    >
      <span
        className="uppercase opacity-60 shrink-0"
        style={{
          width: labelWidth,
          fontSize: labelWidth < 46 ? 9 : 11,
          letterSpacing: '0.06em',
        }}
      >
        {label}
      </span>
      <div className="flex" style={{ gap: 2 }}>
        {cells.map((c, i) => {
          const wasFrost = flake.rings[i] === null;
          const selectable = options.mine && wasFrost && !over;
          const active = options.mine && i === activeRing;
          const classes = [
            'tf-cell',
            wasFrost && (answer || options.mine) ? 'tf-cell-frost' : '',
            active ? 'tf-cell-active' : '',
            selectable ? 'tf-cell-pick' : '',
          ].join(' ');
          const titleText =
            c === 'rime'
              ? 'hidden under frost'
              : c === 'empty'
                ? 'not grown yet'
                : GLYPH_LABEL[c];
          return (
            <span
              key={i}
              className={classes}
              style={{ width: cell, height: cell }}
              title={titleText}
              role={selectable ? 'button' : undefined}
              aria-label={selectable ? `Choose ring ${i + 1}` : undefined}
              onClick={
                selectable
                  ? () => {
                      setCursor(hidden.indexOf(i));
                      setEditing(true);
                    }
                  : undefined
              }
            >
              <GlyphIcon glyph={c} size={cell} />
            </span>
          );
        })}
      </div>
    </div>
  );

  const status = failed
    ? 'Could not reach the server. Tap Grow again.'
    : lastTry
      ? describeFeedback(lastTry.feedback, tries.length)
      : '';
  const finalLine =
    over && !won
      ? 'Out of tries. The frost has thawed: see the real flake.'
      : '';
  const editTip =
    lastTry && !over && !changedSinceTry && !editing
      ? ' Tap a frosted ring to change it.'
      : '';
  const logLines = hint
    ? [hint.text]
    : flake.clues.length > 0
      ? flake.clues.map((clue) => `☁ ${clueText(clue)}`)
      : [
          'Clear rings are filled in for you. The ring after the frost gives it away.',
        ];
  const pulse = (which: GameHint['highlight']): string =>
    hint?.highlight === which ? ' tf-pulse' : '';
  const growLabel = busy
    ? 'Growing…'
    : !changedSinceTry
      ? 'Change a ring'
      : 'Grow ❄';

  return (
    <div
      ref={rootRef}
      className="tf-root relative flex flex-col select-none"
      style={{ height, padding: `8px ${padding}px`, gap: 4 }}
    >
      <header
        className="flex items-baseline justify-between"
        style={{ height: 22 }}
      >
        <div className="truncate">
          <span className="font-semibold tracking-wide">{title}</span>
          <span className="opacity-60 ml-2 text-sm">{subtitle}</span>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex gap-1"
            aria-label={`${Math.max(0, maxTries - tries.length)} tries left`}
          >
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
          <button
            type="button"
            className="tf-help-btn"
            onClick={() => setShowHelp(true)}
            aria-label="How to play"
            title="How to play"
          >
            ?
          </button>
        </div>
      </header>

      <canvas
        ref={canvasRef}
        className={busy ? 'tf-breathe' : undefined}
        aria-label="Today's flake on the left, yours on the right"
      />

      <div
        className="flex items-center text-[11px] opacity-80"
        style={{ height: 12, paddingLeft: labelWidth }}
      >
        <div className="relative" style={{ width: (cell + 2) * n, height: 12 }}>
          {!answer &&
            flake.bands.map((band, b) => (
              <span
                key={b}
                className="absolute text-center whitespace-nowrap"
                style={{
                  // A label may spill half a cell into the clear ring beside its band.
                  left: band.from * (cell + 2) - (cell + 2) / 2,
                  width: (band.to - band.from + 2) * (cell + 2) - 2,
                }}
              >
                {bandLabel(b, band.count)}
              </span>
            ))}
        </div>
      </div>
      {stripRow('Today', targetCells, "Today's flake, ring by ring", {
        mine: false,
      })}
      {stripRow('Yours', mineCells, 'Your flake, ring by ring', { mine: true })}

      <div
        className={`text-[12px]${hint ? ' font-medium' : ' opacity-80'}`}
        style={{ height: 18 * infoLines }}
        aria-label="Weather log"
      >
        {logLines.map((line, i) => (
          <div key={i} className="truncate" style={{ height: 18 }}>
            {line}
          </div>
        ))}
      </div>

      <div
        className="text-[12px] font-medium truncate"
        style={{ height: 18 }}
        aria-live="polite"
      >
        {finalLine || `${status}${editTip}`}
      </div>

      {over && footer ? (
        <div className="mt-auto">{footer}</div>
      ) : (
        <div className="flex items-center gap-2 mt-auto" style={{ height: 48 }}>
          <button
            type="button"
            className="tf-btn tf-btn-quiet"
            onClick={undo}
            disabled={over || busy || choices.every((c) => c === null)}
            aria-label="Undo last choice"
          >
            Undo
          </button>
          {full && !over && !editing ? (
            <button
              type="button"
              className={`tf-btn tf-btn-primary flex-1${pulse('grow')}`}
              onClick={() => void submitTry()}
              disabled={busy || !changedSinceTry}
            >
              {growLabel}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`tf-btn flex-1${pulse('dry')}`}
                onClick={() => choose(0)}
                disabled={over || busy}
                aria-label={`Ring ${(activeRing ?? 0) + 1}: dry`}
              >
                Dry
              </button>
              <button
                type="button"
                className={`tf-btn flex-1${pulse('humid')}`}
                onClick={() => choose(1)}
                disabled={over || busy}
                aria-label={`Ring ${(activeRing ?? 0) + 1}: humid`}
              >
                Humid
              </button>
            </>
          )}
        </div>
      )}

      {showHelp ? (
        <div className="tf-overlay">
          <HelpPanel onClose={() => setShowHelp(false)} />
        </div>
      ) : (
        overlay && <div className="tf-overlay">{overlay}</div>
      )}
    </div>
  );
};
