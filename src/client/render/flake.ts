/**
 * Canvas 2D renderer for a six-fold Twinflake crystal.
 *
 * One arm is drawn along the +x axis and repeated six times. Each ring is a
 * slice of the arm, drawn according to its glyph:
 *   plate  a flat hexagonal plate around the spine
 *   branch a long pair of side branches at ±60° (parallel to the neighbour arms)
 *   fern   two short pairs of fern ticks
 *   cap    the tip is sealed by a small hexagonal facet
 * Rime bands are drawn as frosted, textured blocks over the arms.
 */

import type { Glyph } from '../../shared/puzzle/model.ts';

export type FlakeTheme = {
  ice: string;
  iceSoft: string;
  rime: string;
  rimeEdge: string;
  seed: string;
  /** Rings the player decided (thawed frost). */
  accent: string;
  accentSoft: string;
};

export const NIGHT_THEME: FlakeTheme = {
  ice: '#eef7ff',
  iceSoft: 'rgba(196, 228, 247, 0.32)',
  rime: 'rgba(112, 140, 160, 0.62)',
  rimeEdge: 'rgba(226, 238, 246, 0.9)',
  seed: '#ffffff',
  accent: '#7cc8ff',
  accentSoft: 'rgba(124, 200, 255, 0.3)',
};

export const DAY_THEME: FlakeTheme = {
  ice: '#1d3b52',
  iceSoft: 'rgba(38, 92, 128, 0.2)',
  rime: 'rgba(126, 146, 160, 0.85)',
  rimeEdge: 'rgba(60, 80, 96, 0.9)',
  seed: '#14293a',
  accent: '#1667b5',
  accentSoft: 'rgba(22, 103, 181, 0.22)',
};

export type FlakeRing = Glyph | 'rime';

export type FlakeDrawOptions = {
  rings: readonly FlakeRing[];
  /** Total ring slots (sets the ring width even when fewer rings are grown). */
  slots: number;
  cx: number;
  cy: number;
  radius: number;
  rotation?: number;
  /** Growth of the animated ring, 0..1 (bloom animation). */
  lastGrowth?: number;
  /** Ring that blooms (defaults to the last ring). */
  growRing?: number;
  /** Rime band counts to label, keyed by the band's first ring. */
  rimeLabels?: ReadonlyArray<{ from: number; to: number; label: string }>;
  /** Rings drawn in the accent colour (the player's own choices). */
  accentRings?: ReadonlySet<number>;
  theme: FlakeTheme;
};

const ARMS = 6;
const SIDE_ANGLE = Math.PI / 3;

const hexagon = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void => {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    const px = x + r * Math.cos(a);
    const py = y + r * Math.sin(a);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
};

/** Draw one ring of one arm, in arm space (spine along +x). */
const drawRing = (
  ctx: CanvasRenderingContext2D,
  glyph: Glyph,
  a: number,
  w: number,
  growth: number,
  theme: FlakeTheme,
  accent = false
): void => {
  const b = a + w * growth;
  const spineWidth = Math.max(1.2, w * 0.16);
  ctx.strokeStyle = accent ? theme.accent : theme.ice;
  ctx.fillStyle = accent ? theme.accentSoft : theme.iceSoft;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Spine through the ring.
  ctx.lineWidth = glyph === 'fern' ? spineWidth * 1.25 : spineWidth;
  ctx.beginPath();
  ctx.moveTo(a, 0);
  ctx.lineTo(b, 0);
  ctx.stroke();

  const sideLine = (from: number, length: number, width: number): void => {
    ctx.lineWidth = width;
    for (const sign of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(from, 0);
      ctx.lineTo(
        from + length * Math.cos(SIDE_ANGLE),
        sign * length * Math.sin(SIDE_ANGLE)
      );
      ctx.stroke();
    }
  };

  switch (glyph) {
    case 'plate': {
      const h = w * 0.5 * growth;
      ctx.lineWidth = Math.max(1, spineWidth * 0.7);
      ctx.beginPath();
      ctx.moveTo(a, 0);
      ctx.lineTo(a + (b - a) * 0.28, h);
      ctx.lineTo(b - (b - a) * 0.28, h);
      ctx.lineTo(b, 0);
      ctx.lineTo(b - (b - a) * 0.28, -h);
      ctx.lineTo(a + (b - a) * 0.28, -h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'branch': {
      sideLine(a + w * 0.3, w * 1.45 * growth, spineWidth * 0.9);
      break;
    }
    case 'fern': {
      sideLine(a + w * 0.25, w * 0.75 * growth, spineWidth * 0.7);
      sideLine(a + w * 0.65, w * 0.55 * growth, spineWidth * 0.6);
      break;
    }
    case 'cap': {
      const r = w * 0.36 * growth;
      ctx.lineWidth = Math.max(1, spineWidth * 0.75);
      hexagon(ctx, b - r * 0.6, 0, r);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
};

/** Frost texture: deterministic speckles so the rime never flickers. */
const drawRime = (
  ctx: CanvasRenderingContext2D,
  a: number,
  b: number,
  w: number,
  theme: FlakeTheme,
  seed: number
): void => {
  const h = w * 0.62;
  ctx.fillStyle = theme.rime;
  ctx.strokeStyle = theme.rimeEdge;
  ctx.lineWidth = Math.max(1, w * 0.08);
  ctx.beginPath();
  ctx.moveTo(a, 0);
  ctx.lineTo(a + w * 0.3, h);
  ctx.lineTo(b - w * 0.3, h);
  ctx.lineTo(b, 0);
  ctx.lineTo(b - w * 0.3, -h);
  ctx.lineTo(a + w * 0.3, -h);
  ctx.closePath();
  ctx.fill();
  ctx.setLineDash([Math.max(2, w * 0.18), Math.max(2, w * 0.12)]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Speckles (texture as well as colour, for colour-blind players).
  ctx.fillStyle = theme.rimeEdge;
  let s = seed;
  const count = Math.round(((b - a) / w) * 5);
  for (let k = 0; k < count; k += 1) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const x = a + w * 0.3 + ((s % 1000) / 1000) * (b - a - w * 0.6);
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const y = (((s % 1000) / 1000) * 2 - 1) * h * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.8, w * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
};

export const drawFlake = (
  ctx: CanvasRenderingContext2D,
  options: FlakeDrawOptions
): void => {
  const { rings, slots, cx, cy, radius, theme } = options;
  const rotation = options.rotation ?? -Math.PI / 2;
  const seedRadius = radius * 0.12;
  const w = (radius - seedRadius) / Math.max(1, slots);
  const lastGrowth = options.lastGrowth ?? 1;

  ctx.save();
  ctx.translate(cx, cy);

  for (let arm = 0; arm < ARMS; arm += 1) {
    ctx.save();
    ctx.rotate(rotation + (arm * Math.PI) / 3);
    // Pass 1: ice rings.
    rings.forEach((ring, i) => {
      if (ring === 'rime') return;
      const growth =
        i === (options.growRing ?? rings.length - 1) ? lastGrowth : 1;
      drawRing(
        ctx,
        ring,
        seedRadius + i * w,
        w,
        growth,
        theme,
        options.accentRings?.has(i) ?? false
      );
    });
    // Pass 2: rime over contiguous hidden runs.
    let i = 0;
    while (i < rings.length) {
      if (rings[i] !== 'rime') {
        i += 1;
        continue;
      }
      const from = i;
      while (i < rings.length && rings[i] === 'rime') i += 1;
      drawRime(
        ctx,
        seedRadius + from * w,
        seedRadius + i * w,
        w,
        theme,
        from * 7 + arm * 131 + 1
      );
    }
    ctx.restore();
  }

  // Seed: a small hexagonal plate.
  ctx.fillStyle = theme.seed;
  ctx.rotate(rotation);
  hexagon(ctx, 0, 0, seedRadius);
  ctx.fill();
  ctx.restore();

  // Rime labels, drawn upright on the top arm.
  if (options.rimeLabels) {
    ctx.save();
    ctx.font = `600 ${Math.max(10, Math.round(w * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const label of options.rimeLabels) {
      const mid = seedRadius + ((label.from + label.to + 1) / 2) * w;
      const x = cx + Math.cos(rotation) * mid + w * 0.9;
      const y = cy + Math.sin(rotation) * mid;
      ctx.fillStyle = theme.ice;
      ctx.fillText(label.label, x, y);
    }
    ctx.restore();
  }
};

/** Size a canvas for crisp drawing (device pixel ratio capped at 2). */
export const prepareCanvas = (
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number
): CanvasRenderingContext2D | null => {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(cssWidth * dpr);
  const height = Math.round(cssHeight * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  return ctx;
};
