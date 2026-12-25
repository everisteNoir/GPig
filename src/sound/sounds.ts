import crunchUrl from '../assets/sounds/crunch.wav?url';
import purrUrl from '../assets/sounds/purr.wav?url';
import wheekUrl from '../assets/sounds/wheek.wav?url';
import type { Cue, Sound } from './cues';

/** Where each clip lies in its recording: when it starts and how long it is, in seconds. */
type Clip = [start: number, length: number];
const WHEEKS: Clip[] = [[0, 1.96], [1.96, 1.71]];
const SQUEAKS: Clip[] = [[3.69, 0.23], [3.94, 0.23]];
/** Three stretches of munching, bite by bite in the order they were taken. */
const BITES: Clip[] = [0.17, 0.18, 0.22, 0.12, 0.11, 0.11, 0.12, 0.155, 0.14, 0.13, 0.17, 0.13].map((length, i, all) => [all.slice(0, i).reduce((sum, one) => sum + one, 0), length]);

const loadRecordings = () => Promise.all([wheekUrl, purrUrl, crunchUrl].map(async (url) => (await fetch(url)).arrayBuffer()));

/** Its voice and its chewing are recordings of real guinea pigs; the other small noises are made here. */
async function createVoice(context: AudioContext, recordings: Promise<ArrayBuffer[]>) {
  const [wheek, purr, crunch] = await Promise.all((await recordings).map((data) => context.decodeAudioData(data)));
  const master = new GainNode(context, { gain: 0.6 });
  master.connect(context.destination);
  const rate = context.sampleRate;
  const vary = (value: number, by: number) => value * (1 + by * (Math.random() * 2 - 1));

  const noise = context.createBuffer(1, rate, rate);
  noise.getChannelData(0).forEach((_, i, data) => (data[i] = Math.random() * 2 - 1));

  const any = (clips: Clip[]) => clips[Math.floor(Math.random() * clips.length)];
  /** Plays a clip, never quite the same way twice. */
  function play(recording: AudioBuffer, clip: Clip, volume: number) {
    const source = new AudioBufferSourceNode(context, { buffer: recording, playbackRate: vary(1, 0.05) });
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

  const sounds: Record<Sound, (volume: number) => void> = {
    // One loud crack, then the crisp rib tearing.
    snap(volume) {
      puff('highpass', 2600, 0.7 * volume, 0.035);
      puff('bandpass', 1500, 0.8 * volume, 0.06);
      for (let i = 0; i < 6; i++) puff('bandpass', 3400, vary(0.24, 0.5) * volume, 0.025, 0.05 + i * 0.022);
    },
    wheek: (volume) => play(wheek, any(WHEEKS), 0.8 * volume),
    squeak: (volume) => play(wheek, any(SQUEAKS), 0.35 * volume),
    crunch: (volume) => play(crunch, BITES[bite++ % BITES.length], 0.7 * volume),
    sniff: (volume) => puff('bandpass', 4200, 0.035 * volume, 0.07),
    step: (volume) => puff('lowpass', 380, 0.3 * volume, 0.06),
  };

  return {
    play({ sound, volume }: Cue) {
      sounds[sound](volume);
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
    update(cues: Cue[], purr: number) {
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
    },
  };
}
