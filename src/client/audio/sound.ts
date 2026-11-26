/**
 * Glass-bell sounds synthesised with Web Audio (no audio files, a few KB).
 *
 * - One key: every note comes from a D-major pentatonic scale, so any order
 *   of Humid/Dry plays a consonant melody as the flake grows.
 * - Bell timbre: two-operator FM with an inharmonic 1:1.4 ratio and a
 *   decaying modulation index; one shared generated reverb; a compressor.
 * - Audio starts only after a user gesture, has a mute switch, and is
 *   suspended when the post is hidden.
 */

const PENTATONIC = [
  587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0,
  1975.53, 2349.32, 2637.02, 2959.96, 3520.0, 3951.07,
];

const MUTE_KEY = 'tf:muted';

let audio: AudioContext | null = null;
let bus: GainNode | null = null;
let muted = ((): boolean => {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

const impulse = (ctx: AudioContext, seconds: number): AudioBuffer => {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
  }
  return buffer;
};

const setup = (): AudioContext | null => {
  if (audio) return audio;
  const Ctor = window.AudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  const master = ctx.createGain();
  master.gain.value = 0.55;
  compressor.connect(master).connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 0.8;
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 1.8);
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  const input = ctx.createGain();
  input.connect(dry).connect(compressor);
  input.connect(reverb).connect(wet).connect(compressor);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx.suspend();
    else if (!muted) void ctx.resume();
  });
  audio = ctx;
  bus = input;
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

const bell = (
  frequency: number,
  when: number,
  options: { gain: number; bright: number; decay: number }
): void => {
  if (!audio || !bus || muted) return;
  const ctx = audio;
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
  carrier.connect(amp).connect(bus);
  modulator.start(when);
  carrier.start(when);
  modulator.stop(when + options.decay + 0.05);
  carrier.stop(when + options.decay + 0.05);
};

const now = (): number => (audio ? audio.currentTime : 0);

/** A tap: ring i plays scale step i; humid rings are brighter than dry ones. */
export const playRing = (ring: number, humid: boolean): void => {
  const f = PENTATONIC[Math.min(ring, PENTATONIC.length - 1)] ?? 880;
  bell(
    f,
    now() + 0.005,
    humid
      ? { gain: 0.22, bright: 3.2, decay: 1.3 }
      : { gain: 0.16, bright: 1.2, decay: 0.9 }
  );
};

/** Not a twin yet: two soft descending notes, never a buzzer. */
export const playMiss = (): void => {
  const t = now() + 0.01;
  bell(PENTATONIC[4] ?? 987, t, { gain: 0.12, bright: 1, decay: 0.7 });
  bell(PENTATONIC[2] ?? 740, t + 0.16, { gain: 0.1, bright: 1, decay: 0.9 });
};

/** Twin!: a six-note arpeggio, one note per arm, then a shimmer. */
export const playTwin = (): void => {
  const t = now() + 0.08;
  [5, 6, 7, 8, 9, 11].forEach((step, k) => {
    bell(PENTATONIC[step] ?? 1760, t + k * 0.085, {
      gain: 0.2,
      bright: 2.6,
      decay: 1.8,
    });
  });
  bell(PENTATONIC[8] ?? 1760, t + 0.6, { gain: 0.08, bright: 0.6, decay: 2.4 });
  bell(PENTATONIC[11] ?? 2637, t + 0.62, {
    gain: 0.06,
    bright: 0.6,
    decay: 2.4,
  });
};
