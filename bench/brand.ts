// Community art for r/Twinflake, drawn with the game's own crystal renderer:
// a desktop banner (1920×384), a mobile banner (1600×480) and an icon (256×256).
// Open /brand.html on the bench; window.__brand holds the three canvases.
import { drawFlake, NIGHT_THEME } from '../src/client/render/flake.ts';
import { generateDay } from '../src/shared/puzzle/generate.ts';
import { glyphsOf, toMask } from '../src/shared/puzzle/model.ts';

const INK = '#0b1222';

/** The real crystals of the first days, so the art is the game itself. */
const crystal = (date: string) => {
  const { spec } = generateDay(date);
  return { rings: glyphsOf(toMask(spec.seq), spec.n), slots: spec.n };
};

/** Small deterministic random, so every export is identical. */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const sky = (ctx: CanvasRenderingContext2D, w: number, h: number): void => {
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#111a33');
  base.addColorStop(0.55, INK);
  base.addColorStop(1, '#070b16');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // Faint ice-teal aurora, as in the game's sky.
  const glow = (x: number, y: number, r: number, color: string): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  glow(w * 0.3, h * 0.15, Math.max(w, h) * 0.45, 'rgba(86, 233, 200, 0.07)');
  glow(w * 0.7, h * 0.05, Math.max(w, h) * 0.5, 'rgba(86, 180, 233, 0.12)');
  // Falling snow.
  const rand = rng(w * 7 + h);
  const count = Math.round((w * h) / 2600);
  for (let i = 0; i < count; i++) {
    const r = 0.6 + rand() * 1.6;
    ctx.fillStyle = `rgba(234, 242, 251, ${0.12 + rand() * 0.4})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** Humid blue and Dry gold, the two answers of the game. */
const HUMID = '105, 188, 235';
const DRY = '230, 184, 92';

const halo = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb = HUMID,
  alpha = 0.22
): void => {
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.25);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
};

const flake = (
  ctx: CanvasRenderingContext2D,
  date: string,
  x: number,
  y: number,
  radius: number,
  glow = 0
): void => {
  const c = crystal(date);
  drawFlake(ctx, {
    rings: c.rings,
    slots: c.slots,
    cx: x,
    cy: y,
    radius,
    glow,
    theme: NIGHT_THEME,
  });
};

const setup = (id: string, w: number, h: number) => {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  if (!canvas) throw new Error(id);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d');
  return { canvas, ctx };
};

/** A wide night with a pair of twins in the middle and smaller flakes around. */
const banner = (id: string, w: number, h: number): HTMLCanvasElement => {
  const { canvas, ctx } = setup(id, w, h);
  sky(ctx, w, h);
  const cy = h * 0.5;
  const big = h * 0.34;
  // Twins: today's flake and its perfect copy, slightly apart.
  const gap = big * 1.25;
  halo(ctx, w / 2 - gap, cy, big, HUMID);
  halo(ctx, w / 2 + gap, cy, big, DRY, 0.24);
  for (const x of [w / 2 - gap, w / 2 + gap]) {
    flake(ctx, '2026-12-02', x, cy, big, 0.35);
  }
  // Smaller crystals of other days drifting on both sides.
  const side: Array<[string, number, number, number]> = [
    ['2026-12-01', 0.2, 0.42, 0.55],
    ['2026-12-03', 0.8, 0.58, 0.55],
    ['2026-12-05', 0.07, 0.7, 0.3],
    ['2026-12-06', 0.93, 0.3, 0.3],
  ];
  for (const [date, fx, fy, scale] of side) {
    flake(ctx, date, w * fx, h * fy, big * scale);
  }
  return canvas;
};

/** One crystal, centred inside the circle Reddit crops icons to. */
const icon = (id: string, size: number): HTMLCanvasElement => {
  const { canvas, ctx } = setup(id, size, size);
  sky(ctx, size, size);
  halo(ctx, size / 2, size / 2, size * 0.42);
  flake(ctx, '2026-12-02', size / 2, size / 2, size * 0.4, 0.5);
  return canvas;
};

declare global {
  interface Window {
    __brand?: Record<string, HTMLCanvasElement>;
  }
}

window.__brand = {
  'r-twinflake-banner-1920x384.png': banner('banner', 1920, 384),
  'r-twinflake-banner-mobile-1600x480.png': banner('mobile', 1600, 480),
  'r-twinflake-icon-256.png': icon('icon', 256),
};
