/**
 * Canvas 2D renderer for a six-fold Twinflake crystal, drawn as light on a
 * night sky (after Nakaya's and Libbrecht's dark-field snow photographs).
 *
 * One arm is drawn along the +x axis and repeated six times. Each ring is a
 * slice of the arm, drawn according to its glyph:
 *   plate  a flat, translucent hexagonal plate with bright edges
 *   branch a long pair of side branches at ±60° (parallel to the neighbour arms)
 *   fern   two short pairs of fern ticks
 *   cap    the tip is sealed by a small hexagonal facet
 * Every stroke is drawn twice: a wide, faint halo, then a thin bright core.
 * Glows are strokes, never per-frame shadowBlur, so redraws stay cheap.
 * Rime bands are frosted, textured blocks over the arms.
 */

import type { Glyph } from '../../shared/puzzle/model.ts';

export type FlakeTheme = {
  ice: string;
  iceSoft: string;
  halo: string;
  rime: string;
  rimeEdge: string;
  seed: string;
  /** Rings the player decided (thawed frost). */
  accent: string;
  accentSoft: string;
  accentHalo: string;
};

export const NIGHT_THEME: FlakeTheme = {
  ice: '#f4f9ff',
  iceSoft: 'rgba(234, 242, 251, 0.1)',
  halo: 'rgba(150, 205, 245, 0.2)',
  rime: 'rgba(150, 180, 210, 0.2)',
  rimeEdge: 'rgba(234, 242, 251, 0.72)',
  seed: '#ffffff',
  accent: '#7fcaf2',
  accentSoft: 'rgba(86, 180, 233, 0.16)',
  accentHalo: 'rgba(86, 180, 233, 0.34)',
};

/** The card is always a night sky; kept as an alias for older callers. */
export const DAY_THEME: FlakeTheme = NIGHT_THEME;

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
  /** Rings drawn in the accent colour (the player's own choices). */
  accentRings?: ReadonlySet<number>;
  /** 0..1: extra glow (celebration). */
  glow?: number;
  /** 0..1 progress of the prismatic sweep along the arms (celebration only). */
  prism?: number;
  theme: FlakeTheme;
};

const ARMS = 6;
const SIDE_ANGLE = Math.PI / 3;

type Pen = {
  stroke: string;
  fill: string;
  /** Multiplies line widths (the halo pass is wide). */
  width: number;
  /** Plates and caps are only filled on the core pass. */
  fillShapes: boolean;
};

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
  pen: Pen
): void => {
  const b = a + w * growth;
  const spine = Math.max(1.1, w * 0.13) * pen.width;
  ctx.strokeStyle = pen.stroke;
  ctx.fillStyle = pen.fill;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.lineWidth = glyph === 'fern' ? spine * 1.2 : spine;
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
      ctx.lineWidth = Math.max(0.9, spine * 0.65);
      ctx.beginPath();
      ctx.moveTo(a, 0);
      ctx.lineTo(a + (b - a) * 0.28, h);
      ctx.lineTo(b - (b - a) * 0.28, h);
      ctx.lineTo(b, 0);
      ctx.lineTo(b - (b - a) * 0.28, -h);
      ctx.lineTo(a + (b - a) * 0.28, -h);
      ctx.closePath();
      if (pen.fillShapes) ctx.fill();
      ctx.stroke();
      break;
    }
    case 'branch': {
      sideLine(a + w * 0.3, w * 1.45 * growth, spine * 0.85);
      break;
    }
    case 'fern': {
      sideLine(a + w * 0.25, w * 0.75 * growth, spine * 0.7);
      sideLine(a + w * 0.65, w * 0.55 * growth, spine * 0.6);
      break;
    }
    case 'cap': {
      const r = w * 0.36 * growth;
      ctx.lineWidth = Math.max(0.9, spine * 0.7);
      hexagon(ctx, b - r * 0.6, 0, r);
      if (pen.fillShapes) ctx.fill();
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
  const shape = (): void => {
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(a + w * 0.3, h);
    ctx.lineTo(b - w * 0.3, h);
    ctx.lineTo(b, 0);
    ctx.lineTo(b - w * 0.3, -h);
    ctx.lineTo(a + w * 0.3, -h);
    ctx.closePath();
  };
  const frost = ctx.createLinearGradient(a, -h, b, h);
  frost.addColorStop(0, 'rgba(190, 215, 240, 0.28)');
  frost.addColorStop(1, theme.rime);
  ctx.fillStyle = frost;
  shape();
  ctx.fill();
  ctx.strokeStyle = theme.rimeEdge;
  ctx.lineWidth = Math.max(0.8, w * 0.06);
  ctx.setLineDash([Math.max(2, w * 0.18), Math.max(2, w * 0.12)]);
  shape();
  ctx.stroke();
  ctx.setLineDash([]);
  // Speckles (texture as well as colour, for colour-blind players).
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  let s = seed;
  const count = Math.round(((b - a) / w) * 6);
  for (let k = 0; k < count; k += 1) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const x = a + w * 0.3 + ((s % 1000) / 1000) * (b - a - w * 0.6);
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const y = (((s % 1000) / 1000) * 2 - 1) * h * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, w * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
};

export const drawFlake = (
  ctx: CanvasRenderingContext2D,
  options: FlakeDrawOptions
): void => {
  const { rings, slots, cx, cy, radius, theme } = options;
  const rotation = options.rotation ?? -Math.PI / 2;
  const seedRadius = radius * 0.11;
  const w = (radius - seedRadius) / Math.max(1, slots);
  const lastGrowth = options.lastGrowth ?? 1;
  const glow = options.glow ?? 0;
  const prism = options.prism ?? 0;

  ctx.save();
  ctx.translate(cx, cy);

  // Soft light behind the crystal.
  const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.05);
  aura.addColorStop(0, `rgba(150, 205, 245, ${0.16 + glow * 0.22})`);
  aura.addColorStop(0.45, `rgba(86, 180, 233, ${0.05 + glow * 0.1})`);
  aura.addColorStop(1, 'rgba(86, 180, 233, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.05, 0, Math.PI * 2);
  ctx.fill();

  const ringPen = (i: number, arm: number, pass: 'halo' | 'core'): Pen => {
    const accent = options.accentRings?.has(i) ?? false;
    if (pass === 'halo') {
      return {
        stroke: accent ? theme.accentHalo : theme.halo,
        fill: 'transparent',
        width: 3.6 + glow * 2.5,
        fillShapes: false,
      };
    }
    let stroke = accent ? theme.accent : theme.ice;
    if (prism > 0) {
      // A prismatic sweep travelling outward: light refracted by the crystal.
      const front = prism * (slots + 4);
      const distance = Math.abs(i - front);
      if (distance < 3) {
        const hue = (arm * 60 + i * 24 + prism * 300) % 360;
        stroke = `hsl(${hue}, 95%, ${82 - distance * 6}%)`;
      }
    }
    return {
      stroke,
      fill: accent ? theme.accentSoft : theme.iceSoft,
      width: 1,
      fillShapes: true,
    };
  };

  for (const pass of ['halo', 'core'] as const) {
    for (let arm = 0; arm < ARMS; arm += 1) {
      ctx.save();
      ctx.rotate(rotation + (arm * Math.PI) / 3);
      rings.forEach((ring, i) => {
        if (ring === 'rime') return;
        const growth =
          i === (options.growRing ?? rings.length - 1) ? lastGrowth : 1;
        // Outer rings slightly dimmer: reads as growth rings.
        ctx.globalAlpha =
          pass === 'core' ? 1 - 0.28 * (i / Math.max(1, slots - 1)) : 1;
        drawRing(
          ctx,
          ring,
          seedRadius + i * w,
          w,
          growth,
          ringPen(i, arm, pass)
        );
      });
      ctx.globalAlpha = 1;
      if (pass === 'core') {
        // Rime over contiguous hidden runs.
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
      }
      ctx.restore();
    }
  }

  // Seed: a bright hexagonal plate with a glow.
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, seedRadius * 2.4);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  core.addColorStop(1, 'rgba(150, 205, 245, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, seedRadius * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(rotation);
  ctx.fillStyle = theme.seed;
  hexagon(ctx, 0, 0, seedRadius);
  ctx.fill();
  ctx.restore();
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
