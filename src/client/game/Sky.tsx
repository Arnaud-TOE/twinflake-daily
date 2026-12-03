import { useEffect, useRef } from 'react';

import { CROWD_MAX_CRYSTALS, subscribeCrowd } from './crowd.ts';

type Flake = {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
};

const COUNT = 36;

/** One of today's players: a small six-armed crystal drifting down. */
type Crystal = {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  spin: number;
};

/**
 * The night sky behind the game: a CSS gradient with a faint aurora and grain,
 * plus a light canvas snowfall. Every player who finished today's flake also
 * drifts by as a small crystal. The snow pauses when the page is hidden and is
 * static for players who prefer reduced motion.
 */
export const Sky = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    let width = 0;
    let height = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = (): void => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const flakes: Flake[] = Array.from({ length: COUNT }, () => ({
      x: rand() * width,
      y: rand() * height,
      r: 0.6 + rand() * 1.8,
      speed: 6 + rand() * 16,
      drift: 4 + rand() * 10,
      phase: rand() * Math.PI * 2,
    }));

    // Today's players: one crystal each (capped), slower than the snow.
    const crystals: Crystal[] = [];
    const makeCrystal = (): Crystal => ({
      x: rand() * width,
      y: rand() * height,
      size: 3 + rand() * 2.5,
      speed: 4 + rand() * 6,
      drift: 6 + rand() * 12,
      phase: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.4,
    });
    const drawCrystal = (c: Crystal, t: number): void => {
      const x = c.x + Math.sin(t / 3000 + c.phase) * c.drift;
      const angle = c.phase + (t / 1000) * c.spin;
      ctx.save();
      ctx.translate(x, c.y);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(214, 236, 255, 0.72)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const a = (k * Math.PI) / 3;
        const ex = Math.cos(a) * c.size;
        const ey = Math.sin(a) * c.size;
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        // A small twig on each arm, so it reads as a crystal, not a dot.
        const bx = Math.cos(a) * c.size * 0.55;
        const by = Math.sin(a) * c.size * 0.55;
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(a + 0.7) * c.size * 0.35,
          by + Math.sin(a + 0.7) * c.size * 0.35
        );
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(a - 0.7) * c.size * 0.35,
          by + Math.sin(a - 0.7) * c.size * 0.35
        );
      }
      ctx.stroke();
      ctx.restore();
    };

    // Faint stars that twinkle, mostly in the upper sky.
    const stars = Array.from({ length: 70 }, () => ({
      x: rand(),
      y: rand() ** 1.6,
      r: 0.35 + rand() * 0.75,
      speed: 0.6 + rand() * 1.6,
      phase: rand() * Math.PI * 2,
    }));

    const draw = (t: number): void => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        const twinkle =
          0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t / 1000) * s.speed + s.phase));
        ctx.fillStyle = `rgba(220, 235, 255, ${0.55 * twinkle})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const f of flakes) {
        const x = f.x + Math.sin(t / 2400 + f.phase) * f.drift;
        const alpha = 0.25 + (f.r / 2.4) * 0.5;
        ctx.fillStyle = `rgba(234, 242, 251, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const c of crystals) drawCrystal(c, t);
    };

    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (const f of flakes) {
        f.y += f.speed * dt;
        if (f.y > height + 4) {
          f.y = -4;
          f.x = rand() * width;
        }
      }
      for (const c of crystals) {
        c.y += c.speed * dt;
        if (c.y > height + 8) {
          c.y = -8;
          c.x = rand() * width;
        }
      }
      draw(now);
      frame = requestAnimationFrame(tick);
    };

    const start = (): void => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (reduced) draw(0);
      else frame = requestAnimationFrame(tick);
    };
    const onVisibility = (): void => {
      if (document.hidden) cancelAnimationFrame(frame);
      else start();
    };
    const unsubscribe = subscribeCrowd((count) => {
      const wanted = Math.min(CROWD_MAX_CRYSTALS, count);
      while (crystals.length < wanted) crystals.push(makeCrystal());
      crystals.length = wanted;
      if (reduced) draw(0);
    });
    start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <>
      <div className="tf-sky" aria-hidden="true" />
      <canvas ref={canvasRef} className="tf-snow" aria-hidden="true" />
    </>
  );
};
