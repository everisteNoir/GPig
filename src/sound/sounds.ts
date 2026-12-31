import crunchUrl from '../assets/sounds/crunch.wav?url';
import grassUrl from '../assets/sounds/grass.wav?url';
import purrUrl from '../assets/sounds/purr.wav?url';
import wheekUrl from '../assets/sounds/wheek.wav?url';
import type { Show } from '../behavior/fight';
import { MEMES } from '../behavior/memes';
import { isSong } from '../behavior/songs';
import type { Cue, Sound } from './cues';
import { TUNES, type Note } from './tunes';
import { sung } from './whistle';

/** Where each clip lies in its recording: when it starts and how long it is, in seconds. */
type Clip = [start: number, length: number];
const WHEEKS: Clip[] = [[0, 1.96], [1.96, 1.71]];
const SQUEAKS: Clip[] = [[3.69, 0.23], [3.94, 0.23]];
const inARow = (...lengths: number[]) => lengths.map((length, i): Clip => [lengths.slice(0, i).reduce((sum, one) => sum + one, 0), length]);
/** Three stretches of munching, bite by bite in the order they were taken. */
const BITES = inARow(0.17, 0.18, 0.22, 0.12, 0.11, 0.11, 0.12, 0.155, 0.14, 0.13, 0.17, 0.13);
/** Grass is torn off four times, and then chewed. */
const GRASS = inARow(0.15, 0.18, 0.2, 0.24, 0.17, 0.13, 0.11, 0.14, 0.11, 0.1, 0.12, 0.12, 0.13);
const [RIPS, MUNCHES] = [GRASS.slice(0, 4), GRASS.slice(4)];

const loadRecordings = () => Promise.all([wheekUrl, purrUrl, crunchUrl, grassUrl].map(async (url) => (await fetch(url)).arrayBuffer()));

/** Its voice and its chewing are recordings of real guinea pigs; the other small noises are made here. */
async function createVoice(context: AudioContext, recordings: Promise<ArrayBuffer[]>) {
  const [wheek, purr, crunch, grass] = await Promise.all((await recordings).map((data) => context.decodeAudioData(data)));
  const master = new GainNode(context, { gain: 0.6 });
  master.connect(context.destination);
  const rate = context.sampleRate;
  const vary = (value: number, by: number) => value * (1 + by * (Math.random() * 2 - 1));

  const noise = context.createBuffer(1, rate, rate);
  noise.getChannelData(0).forEach((_, i, data) => (data[i] = Math.random() * 2 - 1));

  const any = (clips: Clip[]) => clips[Math.floor(Math.random() * clips.length)];
  /** Plays a clip, never quite the same way twice. */
  function play(recording: AudioBuffer, clip: Clip, volume: number, pitch = 1) {
    const source = new AudioBufferSourceNode(context, { buffer: recording, playbackRate: pitch * vary(1, 0.05) });
    source.connect(new GainNode(context, { gain: volume })).connect(master);
    source.start(0, ...clip);
  }
  let bite = 0;

  const purrGain = new GainNode(context, { gain: 0 });
  purrGain.connect(master);
  let purring: AudioBufferSourceNode | null = null;

  function puff(type: BiquadFilterType, frequency: number, volume: number, length: number, after = 0) {
    const start = context.currentTime + after;
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(master);
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    source.connect(new BiquadFilterNode(context, { type, frequency: vary(frequency, 0.15), Q: 0.9 })).connect(gain);
    source.start(start, Math.random() * 0.8);
    source.stop(start + length);
  }

  /** A tone that glides from one frequency to another as it dies away. */
  function tone(band: AudioNode, type: OscillatorType, [from, to]: [number, number], volume: number, start: number, length: number) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    const source = new OscillatorNode(context, { type, frequency: from });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + Math.min(length, 0.25));
    source.connect(gain).connect(band);
    source.start(start);
    source.stop(start + length);
  }
  function hiss(band: AudioNode, type: BiquadFilterType, frequency: number, volume: number, start: number, length: number) {
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(new BiquadFilterNode(context, { type, frequency })).connect(gain).connect(band);
    source.start(start, 0.1, length);
  }
  const notes: Record<Note['sound'], (band: AudioNode, pitch: number, volume: number, start: number, length?: number) => void> = {
    sing(band, pitch, volume, start) {
      const source = new AudioBufferSourceNode(context, { buffer: wheek, playbackRate: 2 ** (pitch / 12) });
      source.connect(new GainNode(context, { gain: 0.45 * volume })).connect(band);
      source.start(start, ...SQUEAKS[0]);
    },
    wheek(band, pitch, volume, start, wished = 0.4) {
      const { from, length, rates, gains } = sung(pitch, wished);
      const source = new AudioBufferSourceNode(context, { buffer: wheek });
      const gain = new GainNode(context, { gain: 0 });
      source.playbackRate.setValueCurveAtTime(rates, start, length);
      gain.gain.setValueCurveAtTime(gains.map((value) => value * volume), start, length);
      source.connect(gain).connect(band);
      source.start(start, from);
      source.stop(start + length);
    },
    kick: (band, _, volume, start) => tone(band, 'sine', [130, 45], 0.5 * volume, start, 0.16),
    hat: (band, _, volume, start) => hiss(band, 'highpass', 7000, 0.12 * volume, start, 0.05),
    bell: (band, _, volume, start) => [1870, 2790, 4210].forEach((frequency, i) => tone(band, 'sine', [frequency, frequency], (0.2 * volume) / (i + 1), start, 0.7)),
    // A hollow head, a fist, an open hand and a spring.
    bonk(band, pitch, volume, start) {
      const high = 2 ** (pitch / 12);
      tone(band, 'sine', [620 * high, 330 * high], 0.7 * volume, start, 0.2);
      tone(band, 'triangle', [1500 * high, 900 * high], 0.25 * volume, start, 0.07);
    },
    punch(band, _, volume, start) {
      tone(band, 'sine', [210, 48], 0.9 * volume, start, 0.22);
      hiss(band, 'lowpass', 900, 0.8 * volume, start, 0.09);
    },
    slap(band, _, volume, start) {
      hiss(band, 'bandpass', 1900, 1.1 * volume, start, 0.07);
      hiss(band, 'highpass', 4200, 0.4 * volume, start, 0.03);
    },
    boing(band, pitch, volume, start) {
      const [gain, source] = [new GainNode(context, { gain: 0 }), new OscillatorNode(context, { type: 'triangle' })];
      const low = 150 * 2 ** (pitch / 12);
      // It wobbles about a rising note.
      for (let i = 0; i <= 24; i++) source.frequency.setValueAtTime(low * (1 + i / 14) * (1 + 0.22 * Math.sin(i * 1.9)), start + i * 0.025);
      gain.gain.setValueAtTime(0.45 * volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      source.connect(gain).connect(band);
      source.start(start);
      source.stop(start + 0.6);
    },
    chuff: (band, _, volume, start) => hiss(band, 'bandpass', 1300, 0.55 * volume, start, 0.13),
    boom: (band, _, volume, start) => tone(band, 'sine', [95, 36], 0.8 * volume, start, 1.3),
    // Bowed: it swells, and trembles more and more.
    violin(band, pitch, volume, start) {
      const [length, frequency] = [0.95, 587 * 2 ** (pitch / 12)];
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.13 * volume, start + 0.14);
      gain.gain.linearRampToValueAtTime(0.09 * volume, start + 0.6);
      gain.gain.linearRampToValueAtTime(0, start + length);
      const source = new OscillatorNode(context, { type: 'sawtooth', frequency });
      const [tremble, depth] = [new OscillatorNode(context, { frequency: 5.6 }), new GainNode(context, { gain: 0 })];
      depth.gain.setValueAtTime(0, start);
      depth.gain.linearRampToValueAtTime(26, start + 0.5);
      tremble.connect(depth).connect(source.detune);
      source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 2600 })).connect(new BiquadFilterNode(context, { type: 'peaking', frequency: 1100, gain: 6 })).connect(gain).connect(band);
      for (const one of [source, tremble]) {
        one.start(start);
        one.stop(start + length);
      }
    },
    // A soft electric piano.
    keys(band, pitch, volume, start) {
      const frequency = 262 * 2 ** (pitch / 12);
      tone(band, 'sine', [frequency, frequency], 0.2 * volume, start, 1.1);
      tone(band, 'triangle', [frequency * 2, frequency * 2], 0.05 * volume, start, 0.45);
    },
  };
  /** The tune that is playing, on a volume knob of its own. */
  let band: { name: Show; gain: GainNode } | null = null;

  const sounds: Record<Sound, (volume: number, pitch: number) => void> = {
    // One loud crack, then the crisp rib tearing.
    snap(volume) {
      puff('highpass', 2600, 0.7 * volume, 0.035);
      puff('bandpass', 1500, 0.8 * volume, 0.06);
      for (let i = 0; i < 6; i++) puff('bandpass', 3400, vary(0.24, 0.5) * volume, 0.025, 0.05 + i * 0.022);
    },
    wheek: (volume, pitch) => play(wheek, any(WHEEKS), 0.8 * volume, pitch),
    squeak: (volume, pitch) => play(wheek, any(SQUEAKS), 0.35 * volume, pitch),
    crunch: (volume) => play(crunch, BITES[bite++ % BITES.length], 0.7 * volume),
    munch: (volume) => play(grass, MUNCHES[bite++ % MUNCHES.length], 0.45 * volume),
    // It rustles, with a small bloop.
    sprout(volume) {
      tone(master, 'sine', [240, 620], 0.16 * volume, context.currentTime, 0.14);
      for (let i = 0; i < 5; i++) puff('bandpass', 5200, vary(0.1, 0.4) * volume, 0.05, i * 0.03);
    },
    rip: (volume) => play(grass, any(RIPS), 0.6 * volume),
    // The mirror goes up and comes down again.
    shutter(volume) {
      for (const after of [0, 0.075]) {
        puff('highpass', 3800, 0.5 * volume, 0.022, after);
        puff('bandpass', 1100, 0.6 * volume, 0.04, after + 0.004);
      }
    },
    // A ball full of air, and something small and round.
    bounce(volume) {
      tone(master, 'sine', [vary(250, 0.1), 105], 0.4 * volume, context.currentTime, 0.16);
      puff('lowpass', 700, 0.25 * volume, 0.05);
    },
    plop: (volume, pitch) => tone(master, 'sine', [vary(330, 0.08) * pitch, 170 * pitch], 0.32 * volume, context.currentTime, 0.1),
    sniff: (volume) => puff('bandpass', 4200, 0.035 * volume, 0.07),
    step: (volume) => puff('lowpass', 380, 0.3 * volume, 0.06),
  };

  return {
    play({ sound, volume, pitch = 1 }: Cue) {
      sounds[sound](volume, pitch);
    },
    /**
     * Plays what goes with a dance or a fight that has been going on for `shown` seconds. It
     * stops when they do. When they sing `together`, there is a second voice, a shade lower.
     */
    accompany(name: Show | null, shown: number, together: boolean) {
      if (name === (band?.name ?? null)) return;
      if (band) {
        const { gain } = band;
        gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
        setTimeout(() => gain.disconnect(), 400);
      }
      band = name && { name, gain: new GainNode(context, { gain: 1 }) };
      if (!band || !name) return;
      band.gain.connect(master);
      const start = context.currentTime - shown;
      const knob = band.gain;
      const sound = ({ at, sound, pitch, volume, length }: Note) => at >= shown - 0.05 && notes[sound](knob, pitch, volume, Math.max(context.currentTime, start + at), length);
      TUNES[name].forEach(sound);
      if (!together || !isSong(name)) return;
      const later = MEMES[name].offbeat + 0.02;
      for (const note of TUNES[name]) if (note.sound === 'wheek') sound({ ...note, at: note.at + later, pitch: note.pitch - 0.12, volume: 0.7 });
    },
    setPurr(amount: number) {
      // Each purr starts from its beginning, so that it answers the hand at once.
      if (amount > 0.02 && !purring) {
        purring = new AudioBufferSourceNode(context, { buffer: purr, loop: true });
        purring.connect(purrGain);
        purring.start();
      } else if (amount < 0.01 && purring) {
        purring.stop();
        purring = null;
      }
      purrGain.gain.setTargetAtTime(0.6 * amount, context.currentTime, 0.08);
    },
  };
}

export function createSounds() {
  let context: AudioContext | null = null;
  let recordings: ReturnType<typeof loadRecordings> | null = null;
  let voice: Awaited<ReturnType<typeof createVoice>> | null = null;
  let on = false;
  /** Calls made while the sound was still starting up, which takes a moment after the first click. */
  let late: Cue[] = [];
  let lateSince = 0;

  /** Browsers only let a page make a sound once the visitor has clicked, tapped or pressed a key. */
  function wake() {
    if (!on || document.hidden || !navigator.userActivation?.hasBeenActive) return;
    if (!context) {
      context = new AudioContext();
      void createVoice(context, (recordings ??= loadRecordings())).then((made) => (voice = made));
    }
    void context.resume();
  }
  for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, wake, true);
  document.addEventListener('visibilitychange', () => (document.hidden ? context?.suspend() : wake()));

  return {
    setOn(next: boolean) {
      on = next;
      if (on) {
        // Fetched ahead, to be there for the first click.
        recordings ??= loadRecordings();
        wake();
      } else void context?.suspend();
    },
    update(cues: Cue[], purr: number, show: Show | null, shown: number, together: boolean) {
      if (!voice || context?.state !== 'running') {
        const calls = cues.filter(({ sound }) => sound === 'snap' || sound === 'wheek');
        if (calls.length) [late, lateSince] = [[...late, ...calls], performance.now()];
        return;
      }
      // After more than a second they would only be confusing.
      if (performance.now() - lateSince < 1000) late.forEach(voice.play);
      late = [];
      cues.forEach(voice.play);
      voice.setPurr(purr);
      voice.accompany(show, shown, together);
    },
  };
}
