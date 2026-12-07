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
  NIGHT_THEME,
  drawFlake,
  prepareCanvas,
  type FlakeRing,
} from '../render/flake.ts';
import {
  isMuted,
  playMiss,
  playRing,
  playTwin,
  setMuted,
  unlockAudio,
} from '../audio/sound.ts';
import { AirLegend, DominoFace } from './Domino.tsx';
import { HelpPanel } from './HelpPanel.tsx';
import { GLYPH_LABEL } from './glyphLabels.ts';

export type TryResult = {
  feedback: TryFeedback;
  /** The answer, sent by the server only once the game is over. */
  answer: Air[] | null;
};

export type PastTry = { attempt: Air[]; feedback: TryFeedback };

export type SubmitMeta = { elapsedMs: number; tryNumber: number };

/** A guided-step hint (practice flake): a line of text and what to point at. */
export type GameHint = {
  text: string;
  highlight: 'dry' | 'humid' | 'grow' | null;
  /**
   * A frosted ring (0-based) whose right half touches the left half of the
   * ring after it: the two touching halves get one outline.
   */
  link?: number;
  /**
   * A frosted ring (0-based) that holds a wrong air: the cursor goes back to
   * it, so the next tap on Dry or Humid mends it.
   */
  fix?: number;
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
  /** Status line before the first try (today's invitation). */
  intro?: string;
  /**
   * Show a crack as soon as a frosted ring disagrees with the ring after the
   * frost (tutorial only). Otherwise cracks appear only after Grow.
   */
  liveCracks?: boolean;
  /** Show the "Try 1/3" counter (hidden in the practice flake). */
  showTries?: boolean;
  /**
   * Frosted rings (0-based) in the order the cursor visits them, instead of
   * left to right (practice flake).
   */
  ringOrder?: readonly number[];
  /**
   * First-flake coach: until the first try, the status line names the next
   * idea to use (never an answer), and the cursor visits first the rings that
   * the ring after the frost gives away.
   */
  coach?: boolean;
  /** Full attempt, with null for frosted rings not decided yet. */
  onAttemptChange?: (attempt: Array<Air | null>) => void;
  onTry?: (result: TryResult, tries: PastTry[]) => void;
  submit: (attempt: Air[], meta: SubmitMeta) => Promise<TryResult>;
};

const BAND_NAMES = ['A', 'B', 'C', 'D'];
/** Minimum space between the facing arm tips of the two flakes. */
const FLAKE_GAP = 24;
/** Largest flake radius (168 px across), so wide phones keep their gap. */
const FLAKE_MAX_RADIUS = 84;
/** Vertical room around the flakes: sky above, labels below. */
const FLAKE_FRAME = 36;
const BLOOM_MS = 260;
const CELEBRATE_MS = 1800;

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

const describeFeedback = (fb: TryFeedback, tryNumber: number): string => {
  if (fb.twin)
    return `Twin! Grown in ${tryNumber} ${tryNumber === 1 ? 'try' : 'tries'}.`;
  // Whole words while they fit on two lines; a short code from three bands.
  const word = fb.bands.length <= 2 ? 'Band ' : '';
  const parts = fb.bands.map((band, b) => {
    const name = `${word}${BAND_NAMES[b] ?? '?'}`;
    return band.wrong === 0 ? `${name} ✓` : `${name}: ${band.wrong} wrong`;
  });
  if (fb.clearMisreads > 0) {
    parts.push(
      `${fb.clearMisreads} clear ring${fb.clearMisreads === 1 ? '' : 's'} misread`
    );
  }
  return parts.join(' · ');
};

/** "Preview · Thursday" -> "Preview · Thu" on narrow boards. */
const WEEKDAY = /\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/g;

const shortWeekdays = (text: string): string =>
  text.replace(WEEKDAY, (_, day: string) => day.slice(0, 3));

/**
 * Glyphs of a (possibly partial) flake. A ring's drawing also depends on the
 * ring before it; when that one is not decided yet (filling right to left):
 * a clear ring keeps today's drawing, and a frosted ring shows its own air
 * right away (fern if humid, plate if dry), then adjusts once the ring before
 * it is decided.
 */
const glyphsOf = (
  attempt: ReadonlyArray<Air | null>,
  target: ReadonlyArray<Glyph | null>
): Cell[] =>
  attempt.map((cur, i) => {
    if (cur === null) return 'rime';
    const prev = i === 0 ? 0 : attempt[i - 1];
    if (prev === null || prev === undefined)
      return target[i] ?? glyphOf(cur, cur);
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
  intro = '',
  liveCracks = false,
  showTries = true,
  ringOrder,
  coach = false,
  onAttemptChange,
  onTry,
  submit,
}: GameProps) => {
  const [rootRef, width] = useWidth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstTapAt = useRef<number | null>(null);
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
  /**
   * Frosted rings given away by the clear ring right after them: its left
   * half is their air. This is public: anyone can read it off the board.
   */
  const leaks = useMemo(
    () =>
      flake.rings.flatMap((glyph, i) => {
        const next = flake.rings[i + 1];
        return glyph === null && next !== null && next !== undefined
          ? [{ ring: i, air: GLYPH_AIRS[next].prev }]
          : [];
      }),
    [flake]
  );

  const lastInitial = initialTries[initialTries.length - 1];
  const [choices, setChoices] = useState<Array<Air | null>>(() =>
    hidden.map((ring) => lastInitial?.attempt[ring] ?? null)
  );
  /**
   * Guided play (practice flake, first-flake coach): the cursor walks the
   * rings in the order they can be deduced. Indices into `hidden`.
   */
  const guided = ringOrder !== undefined || coach;
  const visitOrder = useMemo(() => {
    const preferred = (ringOrder ?? leaks.map((leak) => leak.ring))
      .map((ring) => hidden.indexOf(ring))
      .filter((k) => k !== -1);
    const rest = hidden.map((_, k) => k).filter((k) => !preferred.includes(k));
    return [...preferred, ...rest];
  }, [ringOrder, leaks, hidden]);
  const [cursor, setCursor] = useState(() => {
    const first = guided
      ? visitOrder.find((k) => choices[k] === null)
      : choices.findIndex((c) => c === null);
    return first === undefined || first === -1 ? 0 : first;
  });
  const [tries, setTries] = useState<PastTry[]>(initialTries);
  const [answer, setAnswer] = useState<Air[] | null>(initialAnswer);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bloom, setBloom] = useState<{ ring: number; at: number } | null>(null);
  /** True after tapping a frosted ring to change it while the flake is complete. */
  const [picked, setPicked] = useState(false);
  // Practice flake: a ring that holds a wrong air takes the cursor back, so
  // the next tap on Dry or Humid mends it.
  const fixAt = hint?.fix === undefined ? -1 : hidden.indexOf(hint.fix);
  const at = fixAt !== -1 ? fixAt : cursor;
  const editing = picked || fixAt !== -1;
  const [showHelp, setShowHelp] = useState(false);
  const [muted, setMutedState] = useState(isMuted);
  /** Start time of the Twin! celebration. */
  const [celebrate, setCelebrate] = useState<number | null>(null);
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
      const k = Math.min(at, hidden.length - 1);
      const next = choices.map((c, j) => (j === k ? air : c));
      setChoices(next);
      setPicked(false);
      unlockAudio();
      playRing(hidden[k] ?? 0, air === 1);
      try {
        navigator.vibrate?.(air === 1 ? 12 : 7);
      } catch {
        // Haptics are optional (unsupported on iOS).
      }
      setBloom({ ring: hidden[k] ?? 0, at: performance.now() });
      const after = next.findIndex((c, j) => j > k && c === null);
      const anyEmpty = next.findIndex((c) => c === null);
      const guidedNext = guided
        ? visitOrder.find((j) => next[j] === null)
        : undefined;
      setCursor(
        guidedNext !== undefined
          ? guidedNext
          : after !== -1
            ? after
            : anyEmpty !== -1
              ? anyEmpty
              : Math.min(k + 1, hidden.length - 1)
      );
    },
    [over, busy, hidden, at, choices, guided, visitOrder]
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
    unlockAudio();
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
      setPicked(false);
      if (result.answer) setAnswer(result.answer);
      if (result.feedback.twin) {
        playTwin();
        setCelebrate(performance.now());
      } else {
        playMiss();
      }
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

  // Animation clock for the ring bloom and the Twin! celebration.
  useEffect(() => {
    if (!bloom && celebrate === null) return;
    let frame = 0;
    const tick = (t: number): void => {
      setNow(t);
      const blooming = bloom !== null && t - bloom.at < BLOOM_MS;
      const celebrating = celebrate !== null && t - celebrate < CELEBRATE_MS;
      if (blooming || celebrating) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bloom, celebrate]);

  // The result card's real height (it grows once "What cracked it?" shows).
  const footerRef = useRef<HTMLDivElement | null>(null);
  const [footerMeasured, setFooterMeasured] = useState(0);
  const footerShown = over && footer !== undefined;
  useLayoutEffect(() => {
    const el = footerRef.current;
    if (!el) {
      setFooterMeasured(0);
      return;
    }
    setFooterMeasured(el.offsetHeight);
    const observer = new ResizeObserver(() =>
      setFooterMeasured(el.offsetHeight)
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [footerShown]);

  // ---------- Layout ----------
  // Designed for the tall inline post (about 512 px); still works at 320.
  const padding = 12;
  const panelPad = 8;
  const gap = 3;
  const roomy = height >= 420;
  const cell = Math.max(
    14,
    Math.min(
      34,
      Math.floor((width - padding * 2 - panelPad * 2 + gap) / n) - gap
    )
  );
  const unit = cell + gap;
  const showFooter = over && footer !== undefined;
  // While playing: colour key and weather notes. Once over: the result card.
  const showLegend = !showFooter;
  const noteLines = showFooter ? 0 : flake.clues.length;
  const hintHeight = showFooter || !hint ? 0 : 40 + (noteLines > 0 ? 2 : 0);
  const statusHeight = roomy ? 34 : 18;
  const footerHeight = showFooter ? footerMeasured || (roomy ? 180 : 96) : 48;
  const rows =
    4 +
    (showLegend ? 1 : 0) +
    (noteLines > 0 || hintHeight > 0 ? 1 : 0) +
    (showFooter ? 0 : 1);
  const content =
    16 +
    26 +
    (showLegend ? 16 : 0) +
    (16 + cell + panelPad * 2 - 1) +
    (24 * noteLines + hintHeight) +
    (showFooter ? 0 : statusHeight) +
    footerHeight;
  // Flakes sit side by side. With the top arm vertical, a flake spans about
  // 0.93 × its radius sideways; keep at least FLAKE_GAP px between the facing
  // tips and cap the size so wide phones do not crowd them.
  const cssWidth = width - padding * 2;
  const widthRadius = Math.min(
    FLAKE_MAX_RADIUS,
    (cssWidth / 4 - FLAKE_GAP / 2) / 0.93
  );
  // Flakes + labels, snug: 12 px of sky above, labels 6 px under the tips.
  const canvasWanted = Math.round(widthRadius * 2 + FLAKE_FRAME);
  // Spare height (tall posts on narrow phones) loosens the rows evenly
  // instead of leaving one empty band.
  const baseGap = roomy ? 7 : 4;
  const spare = height - content - canvasWanted - baseGap * (rows - 1);
  const rowGap = roomy
    ? Math.min(13, baseGap + Math.max(0, Math.floor(spare / (rows + 1))))
    : baseGap;
  const fixed = content + rowGap * (rows - 1);
  const canvasHeight = Math.max(
    64,
    Math.min(canvasWanted, 460, height - fixed)
  );
  // The same geometry is used by the canvas and the "Twin!" mark.
  const flakeRadius = Math.max(
    20,
    Math.min((canvasHeight - FLAKE_FRAME) / 2, widthRadius)
  );
  // Centred block: 12 px of sky, the flakes, then their labels.
  const flakeCy =
    Math.max(0, (canvasHeight - (2 * flakeRadius + FLAKE_FRAME)) / 2) +
    12 +
    flakeRadius;

  const answerGlyphs = answer ? glyphsOf(answer, flake.rings) : null;
  const targetCells: Cell[] = flake.rings.map((glyph, i) =>
    answerGlyphs ? (answerGlyphs[i] ?? 'empty') : (glyph ?? 'rime')
  );
  const mineCells: Cell[] = glyphsOf(attempt, flake.rings);
  const activeRing =
    !over && hidden.length > 0 && (!full || editing)
      ? hidden[Math.min(at, hidden.length - 1)]
      : undefined;

  /** The chain: one domino per ring (left = air before, right = own air). */
  const chain = flake.rings.map((glyph, i) => {
    if (answer) {
      const right: Air = answer[i] ?? 0;
      const left: Air = i === 0 ? 0 : (answer[i - 1] ?? 0);
      return {
        left,
        right,
        glyph: glyphOf(left, right),
        frost: glyph === null,
      };
    }
    if (glyph !== null) {
      const airs = GLYPH_AIRS[glyph];
      return { left: airs.prev, right: airs.cur, glyph, frost: false };
    }
    const right = attempt[i] ?? null;
    const left: Air | null = i === 0 ? 0 : (attempt[i - 1] ?? null);
    return { left, right, glyph: mineCells[i] ?? 'rime', frost: true };
  });

  /**
   * Seams where the last frosted ring disagrees with the ring after the frost.
   * They crack after Grow (or at once in the tutorial).
   */
  const cracks = answer
    ? []
    : flake.rings.flatMap((glyph, i) => {
        const next = flake.rings[i + 1];
        const mine = attempt[i];
        if (glyph !== null || next === null || next === undefined) return [];
        if (mine === null || mine === undefined) return [];
        if (mine === GLYPH_AIRS[next].prev) return [];
        const afterGrow = lastTry !== undefined && lastTry.attempt[i] === mine;
        return liveCracks || afterGrow ? [i] : [];
      });

  // One label format for every band, chosen so the narrowest band still fits.
  const narrowestBand = Math.min(
    ...flake.bands.map((band) => band.to - band.from + 1)
  );
  const fullBandLabels = (narrowestBand + 1) * unit >= 84;
  /**
   * Right after Grow, each band shows its own result until a ring changes.
   * Once the game is over the last result stays: it is the only place the
   * final try is read back.
   */
  const showBandResults =
    lastTry !== undefined && !changedSinceTry && (over || !editing);
  /**
   * A band label counts as you fill: "A · 1/2 humid" is 1 humid ring placed
   * out of the 2 the band hides. Green when the count is met, red when it
   * cannot be met any more. It only compares your flake with the count that
   * is printed anyway, so it gives nothing away.
   */
  const bandLabel = (
    b: number
  ): { text: string; tone: 'plain' | 'ok' | 'bad' } => {
    const name = BAND_NAMES[b] ?? '?';
    const band = flake.bands[b];
    if (!band) return { text: name, tone: 'plain' };
    if (showBandResults) {
      const wrong = lastTry?.feedback.bands[b]?.wrong ?? 0;
      if (wrong === 0) return { text: `${name} ✓`, tone: 'ok' };
      return {
        text: fullBandLabels
          ? `${name} · ${wrong} wrong`
          : `${name} · ${wrong} ✗`,
        tone: 'bad',
      };
    }
    if (band.count === null)
      return {
        text: fullBandLabels ? `${name} · ? humid` : `${name} · ?`,
        tone: 'plain',
      };
    let placed = 0;
    let open = 0;
    for (let i = band.from; i <= band.to; i += 1) {
      const air = attempt[i];
      if (air === 1) placed += 1;
      else if (air === null || air === undefined) open += 1;
    }
    const tone =
      placed > band.count || placed + open < band.count
        ? 'bad'
        : placed === band.count
          ? 'ok'
          : 'plain';
    return {
      text: fullBandLabels
        ? `${name} · ${placed}/${band.count} humid`
        : `${name} · ${placed}/${band.count}`,
      tone,
    };
  };

  // First-flake coach: which idea to use next, never which air to pick.
  const coaching = coach && lastTry === undefined && !over;
  const leakActive =
    coaching &&
    activeRing !== undefined &&
    leaks.some(
      (leak) =>
        leak.ring === activeRing &&
        (attempt[leak.ring] === null || attempt[leak.ring] === undefined)
    );
  const coachLine = !coaching
    ? ''
    : leakActive
      ? 'Start here: touching halves always match. Look at the next ring.'
      : !full
        ? flake.clues.length > 0
          ? 'Next: a band count says how many humid rings it hides. Then the ☁ note.'
          : 'Next: a band count says how many humid rings that band hides.'
        : 'All hidden rings are set. Tap Grow to check. You have 3 tries.';
  /**
   * Seams to mark with "=": the right half of this frosted ring must match
   * the left half of the ring after it. A cracked seam shows the crack only.
   */
  const links = (
    hint?.link !== undefined
      ? [hint.link]
      : leakActive && activeRing !== undefined
        ? [activeRing]
        : []
  ).filter((i) => !cracks.includes(i));

  // ---------- Canvas ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = prepareCanvas(canvas, cssWidth, canvasHeight);
    if (!ctx) return;
    const theme = NIGHT_THEME;
    const p =
      celebrate === null ? 1 : Math.min(1, (now - celebrate) / CELEBRATE_MS);
    const celebrating = celebrate !== null && p < 1;
    const glow = celebrating
      ? Math.sin(Math.PI * Math.min(1, p * 1.25))
      : won
        ? 0.25
        : 0;
    const prism = celebrating && p < 0.7 ? p / 0.7 : 0;
    /** Crystals burst along the six axes, then drift down like snow. */
    const sparkles = (cx: number, cy: number, radius: number): void => {
      if (!celebrating) return;
      ctx.save();
      for (let k = 0; k < 42; k += 1) {
        const arm = k % 6;
        const lane = Math.floor(k / 6);
        const angle = -Math.PI / 2 + (arm * Math.PI) / 3 + (lane - 3) * 0.07;
        const reach = radius * (0.35 + p * (0.9 + lane * 0.06));
        const x = cx + Math.cos(angle) * reach;
        const y = cy + Math.sin(angle) * reach + p * p * 46;
        const size = 2.8 * (1 - p) + 0.6;
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = lane % 2 === 0 ? '#ffffff' : theme.accent;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - size, y);
        ctx.lineTo(x + size, y);
        ctx.moveTo(x, y - size);
        ctx.lineTo(x, y + size);
        ctx.stroke();
      }
      ctx.restore();
    };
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
      ctx.globalAlpha = 0.9;
      ctx.font = '700 10.5px "Figtree Variable", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = align;
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    // Today's flake and yours, side by side on every screen (see layout).
    const radius = flakeRadius;
    const cy = flakeCy;
    drawFlake(ctx, {
      rings: toRings(targetCells),
      slots: n,
      cx: cssWidth / 4,
      cy,
      radius,
      glow,
      prism,
      theme,
    });
    if (!over) {
      // A soft halo: your flake is the one still growing.
      const halo = ctx.createRadialGradient(
        (cssWidth * 3) / 4,
        cy,
        radius * 0.2,
        (cssWidth * 3) / 4,
        cy,
        radius * 1.15
      );
      halo.addColorStop(0, 'rgba(105, 188, 235, 0.16)');
      halo.addColorStop(1, 'rgba(105, 188, 235, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(cssWidth / 2, 0, cssWidth / 2, canvasHeight);
    }
    drawFlake(ctx, {
      rings: toRings(mineCells),
      slots: n,
      cx: (cssWidth * 3) / 4,
      cy,
      radius,
      lastGrowth: eased,
      growRing: bloom ? bloom.ring : -1,
      ...(answer ? {} : { accentRings: decided }),
      ...(activeRing === undefined ? {} : { focusRing: activeRing }),
      glow,
      prism,
      theme,
    });
    sparkles((cssWidth * 3) / 4, cy, radius);
    const labelY = Math.min(canvasHeight - 6, cy + radius + 12);
    label('TODAY', cssWidth / 4, labelY, 'center', theme.ice);
    label('YOURS', (cssWidth * 3) / 4, labelY, 'center', theme.ice);
  });

  // ---------- Render ----------
  const chainRow = (
    <div
      className="relative flex"
      style={{ gap, height: cell }}
      aria-label="Your flake, ring by ring"
    >
      {chain.map((ring, i) => {
        const selectable = ring.frost && !over;
        const decided = ring.frost && ring.right !== null;
        const classes = [
          'tf-domino',
          ring.frost ? 'tf-domino-frost' : '',
          ring.frost && ring.right === null ? 'tf-domino-open' : '',
          selectable ? 'tf-domino-pick' : '',
          i === activeRing ? 'tf-domino-active' : '',
          decided && bloom?.ring === i ? 'tf-domino-pop' : '',
        ].join(' ');
        const titleText =
          ring.glyph === 'rime'
            ? 'Hidden under frost: choose Humid or Dry'
            : ring.glyph === 'empty'
              ? 'not grown yet'
              : GLYPH_LABEL[ring.glyph];
        return (
          <span
            key={`${i}-${ring.glyph}-${ring.left}-${ring.right}`}
            className={classes}
            style={{ width: cell, height: cell }}
            title={titleText}
            role={selectable ? 'button' : undefined}
            aria-label={selectable ? `Choose ring ${i + 1}` : titleText}
            onClick={
              selectable
                ? () => {
                    setCursor(hidden.indexOf(i));
                    setPicked(true);
                  }
                : undefined
            }
          >
            <DominoFace
              left={ring.left}
              right={ring.right}
              glyph={ring.glyph}
              size={cell}
            />
          </span>
        );
      })}
      {links.map((i) => (
        <span
          key={`link-${i}`}
          className="tf-link"
          style={{ left: (i + 1) * unit - gap / 2 }}
          aria-hidden="true"
        >
          =
        </span>
      ))}
      {cracks.map((i) => (
        <span
          key={`crack-${i}`}
          className="tf-crack"
          style={{ left: (i + 1) * unit - gap / 2 }}
          aria-hidden="true"
        />
      ))}
    </div>
  );

  const status = failed
    ? 'Could not reach the server. Tap Grow again.'
    : lastTry
      ? describeFeedback(lastTry.feedback, tries.length)
      : coachLine || intro;
  const finalLine =
    over && !won
      ? 'Out of tries. The frost has thawed: see the real flake.'
      : '';
  const editTip =
    lastTry && !over && !changedSinceTry && !editing
      ? cracks.length > 0
        ? '. Red line: those two halves must match.'
        : '. Tap a hidden ring to change it.'
      : '';
  const notes = flake.clues.map((clue) => clueText(clue));
  const pulse = (which: GameHint['highlight']): string =>
    hint?.highlight === which ? ' tf-pulse' : '';
  const growLabel = busy
    ? 'Growing…'
    : !changedSinceTry
      ? 'Change a ring'
      : 'Grow ❄';

  const celebrating = celebrate !== null && now - celebrate < CELEBRATE_MS;
  const toggleMute = (): void => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) unlockAudio();
  };

  return (
    <div
      ref={rootRef}
      className="tf-root relative flex flex-col select-none"
      style={{ height, padding: `8px ${padding}px`, gap: rowGap }}
    >
      <header
        className="flex items-center justify-between"
        style={{ height: 26 }}
      >
        <div className="flex items-baseline gap-2 min-w-0">
          <span
            className="tf-display truncate"
            style={{ fontSize: width < 360 ? 20 : 22, lineHeight: 1 }}
          >
            {title}
          </span>
          <span className="tf-muted text-[11px] font-semibold uppercase tracking-[0.1em] shrink-0 whitespace-nowrap">
            {width < 420 ? shortWeekdays(subtitle) : subtitle}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!over && showTries && (
            <span
              className="tf-tries"
              aria-label={`Try ${Math.min(tries.length + 1, maxTries)} of ${maxTries}`}
            >
              Try {Math.min(tries.length + 1, maxTries)}/{maxTries}
            </span>
          )}
          <button
            type="button"
            className="tf-icon-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            title={muted ? 'Sound off' : 'Sound on'}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 9h4l5-4v14l-5-4H4z" />
              {muted ? (
                <path d="M17 9l5 6M22 9l-5 6" />
              ) : (
                <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
              )}
            </svg>
          </button>
          <button
            type="button"
            className="tf-icon-btn"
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
        className={`tf-crystal${busy ? ' tf-breathe' : ''}`}
        aria-label="Today's flake and your flake"
      />

      {showLegend && (
        <div style={{ height: 16 }}>
          <AirLegend compact={width < 350} />
        </div>
      )}

      <div
        className="tf-glass flex flex-col items-center"
        style={{ padding: `${panelPad - 3}px ${panelPad}px ${panelPad}px` }}
      >
        <div className="relative" style={{ width: unit * n - gap, height: 16 }}>
          {!answer &&
            flake.bands.map((band, b) => {
              const label = bandLabel(b);
              return (
                <span
                  key={b}
                  className={`tf-band-label tf-band-${label.tone} absolute text-center whitespace-nowrap`}
                  style={{
                    // A label may spill half a cell into the clear ring beside its band.
                    left: band.from * unit - unit / 2,
                    width: (band.to - band.from + 2) * unit - gap,
                    lineHeight: '16px',
                  }}
                >
                  {label.text}
                </span>
              );
            })}
        </div>
        {chainRow}
      </div>

      {!showFooter && (hint || notes.length > 0) && (
        <div
          className="flex flex-col"
          style={{ gap: 2 }}
          aria-label="Weather log"
        >
          {notes.map((line, i) => (
            <div key={i} className="tf-note">
              <span aria-hidden="true">☁</span>
              <span className="truncate">{line}</span>
            </div>
          ))}
          {hint && <div className="tf-note tf-note-hint">{hint.text}</div>}
        </div>
      )}

      {!(over && footer) && (
        <div
          className={`tf-status text-[13px] font-semibold${roomy ? '' : ' truncate'}`}
          style={{ height: statusHeight, color: 'var(--tf-text-strong)' }}
          aria-live="polite"
        >
          {finalLine || `${status}${editTip}`}
        </div>
      )}

      {over && footer ? (
        <div className="mt-auto" ref={footerRef}>
          {footer}
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-auto" style={{ height: 48 }}>
          <button
            type="button"
            className="tf-btn tf-btn-quiet"
            onClick={undo}
            disabled={over || busy || choices.every((c) => c === null)}
            aria-label="Undo last choice"
            title="Undo"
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
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
            </svg>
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
                className={`tf-btn tf-btn-dry flex-1${pulse('dry')}`}
                onClick={() => choose(0)}
                disabled={over || busy}
                aria-label={`Ring ${(activeRing ?? 0) + 1}: dry`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" />
                </svg>
                Dry
              </button>
              <button
                type="button"
                className={`tf-btn tf-btn-humid flex-1${pulse('humid')}`}
                onClick={() => choose(1)}
                disabled={over || busy}
                aria-label={`Ring ${(activeRing ?? 0) + 1}: humid`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 21V3" />
                  <path d="M12 9l-5-4M12 9l5-4M12 15l-5-4M12 15l5-4" />
                </svg>
                Humid
              </button>
            </>
          )}
        </div>
      )}

      {celebrating && (
        <div
          className="tf-twin-mark"
          style={{
            top: 8 + 26 + rowGap + flakeCy - 24,
            fontSize: 40,
            lineHeight: '48px',
          }}
          aria-hidden="true"
        >
          Twin!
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
