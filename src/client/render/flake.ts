/**
 * Canvas 2D renderer for a six-fold Twinflake crystal, drawn like a
 * dark-field snow-crystal photograph (Nakaya, Libbrecht): bright ice on a
 * night sky, tapered arms, translucent faceted plates and sparkling tips.
 *
 * One arm is drawn along the +x axis and repeated six times. Each ring is a
 * slice of the arm, drawn according to its glyph:
 *   plate  a broad sectored plate: translucent facets around a bright ridge
 *   branch a pair of tapered side spikes at ±60° with small dendritic ticks
 *   fern   three pairs of fine, feathery side ticks
 *   cap    the tip is sealed by a faceted hexagonal plate
 * The canvas itself gets a CSS drop-shadow glow (GPU), so drawing stays a
 * single cheap pass.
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
  ice: '#f6fbff',
  iceSoft: 'rgba(225, 240, 255, 0.16)',
  halo: 'rgba(150, 205, 245, 0.2)',
  rime: 'rgba(150, 180, 210, 0.2)',
  rimeEdge: 'rgba(234, 242, 251, 0.6)',
  seed: '#ffffff',
  accent: '#8fd6ff',
  accentSoft: 'rgba(110, 195, 245, 0.22)',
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
  /** The ring being chosen: a fine glowing circle at its radius. */
  focusRing?: number;
  /** 0..1: extra glow (celebration). */
  glow?: number;
  /** 0..1 progress of the prismatic sweep along the arms (celebration only). */
  prism?: number;
  theme: FlakeTheme;
};

const ARMS = 6;
const SIDE = Math.PI / 3;
const COS = Math.cos(SIDE);
const SIN = Math.sin(SIDE);

type Ink = { line: string; fill: string; bright: string };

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

/** A tapered spike from (x, y) in direction (dx, dy). */
const spike = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  length: number,
  base: number
): void => {
  const nx = -dy;
  const ny = dx;
  ctx.beginPath();
  ctx.moveTo(x + nx * base, y + ny * base);
  ctx.lineTo(x + dx * length, y + dy * length);
  ctx.lineTo(x - nx * base, y - ny * base);
  ctx.closePath();
  ctx.fill();
};

/** Draw one ring of one arm, in arm space (spine along +x). */
const drawRing = (
  ctx: CanvasRenderingContext2D,
  glyph: Glyph,
  a: number,
  w: number,
  growth: number,
  taperIn: number,
  taperOut: number,
  ink: Ink
): void => {
  const b = a + w * growth;
  const hIn = Math.max(0.7, w * 0.12 * taperIn);
  const hOut = Math.max(0.5, w * 0.12 * taperOut);

  // Tapered spine of the arm.
  ctx.fillStyle = ink.line;
  ctx.beginPath();
  ctx.moveTo(a, -hIn);
  ctx.lineTo(b, -hOut);
  ctx.lineTo(b, hOut);
  ctx.lineTo(a, hIn);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = ink.line;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'plate': {
      // A sectored plate: translucent facets around a bright central ridge.
      const h = w * 0.58 * growth;
      const inset = (b - a) * 0.26;
      const facets = ctx.createLinearGradient(0, -h, 0, h);
      facets.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
      facets.addColorStop(0.5, ink.fill);
      facets.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
      ctx.fillStyle = facets;
      ctx.beginPath();
      ctx.moveTo(a, 0);
      ctx.lineTo(a + inset, h);
      ctx.lineTo(b - inset, h);
      ctx.lineTo(b, 0);
      ctx.lineTo(b - inset, -h);
      ctx.lineTo(a + inset, -h);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(0.7, w * 0.045);
      ctx.stroke();
      // Sector ridges from the middle to the corners.
      const mid = (a + b) / 2;
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.moveTo(mid, 0);
      ctx.lineTo(a + inset, h);
      ctx.moveTo(mid, 0);
      ctx.lineTo(a + inset, -h);
      ctx.moveTo(mid, 0);
      ctx.lineTo(b - inset, h);
      ctx.moveTo(mid, 0);
      ctx.lineTo(b - inset, -h);
      ctx.stroke();
      ctx.globalAlpha /= 0.45;
      break;
    }
    case 'branch': {
      // Two tapered side spikes, each with small dendritic ticks.
      const from = a + w * 0.28;
      const length = w * 1.55 * growth;
      const base = Math.max(0.6, hIn * 0.85);
      ctx.fillStyle = ink.line;
      for (const sign of [1, -1]) {
        spike(ctx, from, 0, COS, sign * SIN, length, base);
        // Ticks halfway along the spike, pointing outward.
        const tx = from + COS * length * 0.55;
        const ty = sign * SIN * length * 0.55;
        ctx.lineWidth = Math.max(0.5, base * 0.6);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + w * 0.34 * growth, ty);
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - w * 0.17 * growth, ty + sign * w * 0.3 * growth);
        ctx.stroke();
      }
      break;
    }
    case 'fern': {
      // Feathery: three pairs of fine ticks, shorter towards the tip.
      ctx.lineWidth = Math.max(0.5, w * 0.05);
      const ticks: ReadonlyArray<[number, number]> = [
        [0.18, 0.9],
        [0.48, 0.72],
        [0.78, 0.54],
      ];
      for (const [at, len] of ticks) {
        const x = a + w * at;
        const l = w * len * growth;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + l * COS, l * SIN);
        ctx.moveTo(x, 0);
        ctx.lineTo(x + l * COS, -l * SIN);
        ctx.stroke();
      }
      break;
    }
    case 'cap': {
      // A faceted hexagonal plate sealing the tip.
      const r = w * 0.44 * growth;
      const x = b - r * 0.55;
      const shine = ctx.createRadialGradient(x, 0, 0, x, 0, r);
      shine.addColorStop(0, ink.bright);
      shine.addColorStop(1, ink.fill);
      ctx.fillStyle = shine;
      hexagon(ctx, x, 0, r);
      ctx.fill();
      ctx.lineWidth = Math.max(0.7, w * 0.05);
      ctx.stroke();
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      for (let k = 0; k < 3; k += 1) {
        const t = (Math.PI / 3) * k + Math.PI / 6;
        ctx.moveTo(x - Math.cos(t) * r, -Math.sin(t) * r);
        ctx.lineTo(x + Math.cos(t) * r, Math.sin(t) * r);
      }
      ctx.stroke();
      ctx.globalAlpha /= 0.5;
      break;
    }
  }
};

/** Frosted rime over hidden rings: soft gradient, dashed edge, speckles. */
const drawRime = (
  ctx: CanvasRenderingContext2D,
  a: number,
  b: number,
  w: number,
  theme: FlakeTheme,
  seed: number
): void => {
  const h = w * 0.6;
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
  frost.addColorStop(0, 'rgba(205, 225, 245, 0.3)');
  frost.addColorStop(1, theme.rime);
  ctx.fillStyle = frost;
  shape();
  ctx.fill();
  ctx.strokeStyle = theme.rimeEdge;
  ctx.lineWidth = Math.max(0.7, w * 0.05);
  ctx.setLineDash([Math.max(2, w * 0.16), Math.max(2, w * 0.12)]);
  shape();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  let s = seed;
  const count = Math.round(((b - a) / w) * 6);
  for (let k = 0; k < count; k += 1) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const x = a + w * 0.3 + ((s % 1000) / 1000) * (b - a - w * 0.6);
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const y = (((s % 1000) / 1000) * 2 - 1) * h * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.5, w * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
};

/** A four-point sparkle at the tip of an arm. */
const sparkle = (
  ctx: CanvasRenderingContext2D,
  x: number,
  size: number,
  color: string
): void => {
  const glow = ctx.createRadialGradient(x, 0, 0, x, 0, size * 1.6);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, 0, size * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - size * 1.8, 0);
  ctx.lineTo(x, -size * 0.32);
  ctx.lineTo(x + size * 1.8, 0);
  ctx.lineTo(x, size * 0.32);
  ctx.closePath();
  ctx.moveTo(x, -size * 1.8);
  ctx.lineTo(x + size * 0.32, 0);
  ctx.lineTo(x, size * 1.8);
  ctx.lineTo(x - size * 0.32, 0);
  ctx.closePath();
  ctx.fill();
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
  const glow = options.glow ?? 0;
  const prism = options.prism ?? 0;
  const taper = (i: number): number => 1 - 0.55 * (i / Math.max(1, slots));
  let tip = -1;
  rings.forEach((ring, i) => {
    if (ring !== 'rime') tip = i;
  });

  ctx.save();
  ctx.translate(cx, cy);

  // Light behind the crystal.
  const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.1);
  aura.addColorStop(0, `rgba(160, 210, 248, ${0.2 + glow * 0.25})`);
  aura.addColorStop(0.4, `rgba(86, 180, 233, ${0.07 + glow * 0.12})`);
  aura.addColorStop(1, 'rgba(86, 180, 233, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
  ctx.fill();

  const inkFor = (i: number, arm: number): Ink => {
    const accent = options.accentRings?.has(i) ?? false;
    let line = accent ? theme.accent : theme.ice;
    if (prism > 0) {
      // A prismatic sweep travelling outward: light refracted by the crystal.
      const front = prism * (slots + 4);
      const distance = Math.abs(i - front);
      if (distance < 3) {
        const hue = (arm * 60 + i * 24 + prism * 300) % 360;
        line = `hsl(${hue}, 95%, ${84 - distance * 6}%)`;
      }
    }
    return {
      line,
      fill: accent ? theme.accentSoft : theme.iceSoft,
      bright: accent ? 'rgba(170, 225, 255, 0.55)' : 'rgba(255, 255, 255, 0.5)',
    };
  };

  for (let arm = 0; arm < ARMS; arm += 1) {
    ctx.save();
    ctx.rotate(rotation + (arm * Math.PI) / 3);
    rings.forEach((ring, i) => {
      if (ring === 'rime') return;
      const growth =
        i === (options.growRing ?? rings.length - 1) ? lastGrowth : 1;
      // Outer rings slightly dimmer: reads as growth rings.
      ctx.globalAlpha = Math.min(
        1,
        1 - 0.22 * (i / Math.max(1, slots - 1)) + glow * 0.2
      );
      drawRing(
        ctx,
        ring,
        seedRadius + i * w,
        w,
        growth,
        taper(i),
        taper(i + 1),
        inkFor(i, arm)
      );
    });
    ctx.globalAlpha = 1;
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
    // A sparkle at the tip of each arm.
    if (tip >= 0 && rings[tip] !== 'rime') {
      sparkle(
        ctx,
        seedRadius + (tip + 1) * w,
        Math.max(1.2, w * 0.32) * (1 + glow * 0.6),
        theme.seed
      );
    }
    ctx.restore();
  }

  // The ring the player is choosing: a crisp reticle around the crystal.
  if (options.focusRing !== undefined && options.focusRing >= 0) {
    const r = seedRadius + (options.focusRing + 0.55) * w;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(105, 188, 235, 0.95)';
    ctx.shadowBlur = 8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Seed: a bright hexagonal plate with inner facets.
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, seedRadius * 2.6);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  core.addColorStop(1, 'rgba(160, 210, 248, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, seedRadius * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(rotation);
  ctx.fillStyle = theme.seed;
  hexagon(ctx, 0, 0, seedRadius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 180, 230, 0.55)';
  ctx.lineWidth = Math.max(0.6, seedRadius * 0.08);
  hexagon(ctx, 0, 0, seedRadius * 0.62);
  ctx.stroke();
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
