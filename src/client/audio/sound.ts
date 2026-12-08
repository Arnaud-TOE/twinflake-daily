/**
 * Glass-bell sounds synthesised with Web Audio (no audio files, a few KB).
 *
 * - One key: every note comes from a D-major pentatonic scale, so any order
 *   of Humid/Dry plays a consonant melody as the flake grows.
 * - Bell timbre: two-operator FM with an inharmonic 1:1.4 ratio and a
 *   decaying modulation index.
 * - Light on purpose: a bell is two oscillators and two gains, and nothing
 *   else runs on the audio thread. A convolution reverb and a compressor
 *   cost about ten times more than the bell itself, and on a low-end phone
 *   the sound dropped out while the canvas was animating.
 * - The Twin! fanfare (eight bells at once) is rendered once in the
 *   background and played back as a single buffer.
 * - Audio starts only after a user gesture, has a mute switch, and is
 *   suspended when the post is hidden.
 */

const PENTATONIC = [
  587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0,
  1975.53, 2349.32, 2637.02, 2959.96, 3520.0, 3951.07,
];

const MUTE_KEY = 'tf:muted';
/** Output level: a single Humid bell peaks near -19 dBFS. */
const MASTER = 0.5;
const TWIN_STEPS = [5, 6, 7, 8, 9, 11];
const TWIN_SECONDS = 3.1;
/** Wait before rendering the fanfare, so it does not compete with the first bell. */
const TWIN_RENDER_DELAY_MS = 600;

type Bell = { gain: number; bright: number; decay: number };

let audio: AudioContext | null = null;
let bus: GainNode | null = null;
let twin: AudioBuffer | null = null;
let muted = ((): boolean => {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

const bell = (
  ctx: BaseAudioContext,
  out: AudioNode,
  frequency: number,
  when: number,
  options: Bell
): void => {
  const carrier = ctx.createOscillator();
  const modulator = ctx.createOscillator();
  const modGain = ctx.createGain();
  const amp = ctx.createGain();
  const detune = (Math.random() - 0.5) * 8;
  carrier.frequency.value = frequency;
  carrier.detune.value = detune;
  modulator.frequency.value = frequency * 1.4;
  modGain.gain.setValueAtTime(frequency * options.bright, when);
  modGain.gain.exponentialRampToValueAtTime(frequency * 0.3 + 1, when + 0.9);
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(options.gain, when + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + options.decay);
  modulator.connect(modGain).connect(carrier.frequency);
  carrier.connect(amp).connect(out);
  modulator.start(when);
  carrier.start(when);
  modulator.stop(when + options.decay + 0.05);
  carrier.stop(when + options.decay + 0.05);
};

/** Twin!: a six-note arpeggio, one note per arm, then a shimmer. */
const twinBells = (ctx: BaseAudioContext, out: AudioNode, t: number): void => {
  TWIN_STEPS.forEach((step, k) => {
    bell(ctx, out, PENTATONIC[step] ?? 1760, t + k * 0.085, {
      gain: 0.2,
      bright: 2.6,
      decay: 1.8,
    });
  });
  bell(ctx, out, PENTATONIC[8] ?? 1760, t + 0.6, {
    gain: 0.08,
    bright: 0.6,
    decay: 2.4,
  });
  bell(ctx, out, PENTATONIC[11] ?? 2637, t + 0.62, {
    gain: 0.06,
    bright: 0.6,
    decay: 2.4,
  });
};

/** Renders the fanfare off the audio thread: playing it then costs one buffer. */
const renderTwin = (sampleRate: number): void => {
  const Offline = window.OfflineAudioContext;
  if (!Offline) return;
  try {
    const offline = new Offline(
      1,
      Math.ceil(sampleRate * TWIN_SECONDS),
      sampleRate
    );
    twinBells(offline, offline.destination, 0);
    offline.startRendering().then(
      (buffer) => {
        twin = buffer;
      },
      () => {
        // The fanfare is then played as live bells.
      }
    );
  } catch {
    // The fanfare is then played as live bells.
  }
};

const setup = (): AudioContext | null => {
  if (audio) return audio;
  const Ctor = window.AudioContext;
  if (!Ctor) return null;
  let ctx: AudioContext;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  const master = ctx.createGain();
  master.gain.value = MASTER;
  master.connect(ctx.destination);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx.suspend();
    else if (!muted) void ctx.resume();
  });
  audio = ctx;
  bus = master;
  window.setTimeout(() => renderTwin(ctx.sampleRate), TWIN_RENDER_DELAY_MS);
  return ctx;
};

/** Call from a user gesture (tap) before playing anything. */
export const unlockAudio = (): void => {
  if (muted) return;
  const ctx = setup();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
};

export const isMuted = (): boolean => muted;

export const setMuted = (value: boolean): void => {
  muted = value;
  try {
    window.localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Preference simply not remembered.
  }
  if (audio) {
    if (value) void audio.suspend();
    else void audio.resume();
  }
};

/** Plays on the live context. A sound that fails is skipped, never thrown. */
const live = (play: (ctx: AudioContext, out: AudioNode) => void): void => {
  if (!audio || !bus || muted) return;
  try {
    play(audio, bus);
  } catch {
    // Sound must never break a tap.
  }
};

/** A tap: ring i plays scale step i; humid rings are brighter than dry ones. */
export const playRing = (ring: number, humid: boolean): void => {
  const f = PENTATONIC[Math.min(ring, PENTATONIC.length - 1)] ?? 880;
  live((ctx, out) => {
    bell(
      ctx,
      out,
      f,
      ctx.currentTime + 0.005,
      humid
        ? { gain: 0.22, bright: 3.2, decay: 1.3 }
        : { gain: 0.16, bright: 1.2, decay: 0.9 }
    );
  });
};

/** Not a twin yet: two soft descending notes, never a buzzer. */
export const playMiss = (): void => {
  live((ctx, out) => {
    const t = ctx.currentTime + 0.01;
    bell(ctx, out, PENTATONIC[4] ?? 987, t, {
      gain: 0.12,
      bright: 1,
      decay: 0.7,
    });
    bell(ctx, out, PENTATONIC[2] ?? 740, t + 0.16, {
      gain: 0.1,
      bright: 1,
      decay: 0.9,
    });
  });
};

/** Twin!: the fanfare, from its rendered buffer when it is ready. */
export const playTwin = (): void => {
  live((ctx, out) => {
    const t = ctx.currentTime + 0.08;
    if (!twin) {
      twinBells(ctx, out, t);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = twin;
    source.connect(out);
    source.start(t);
  });
};
