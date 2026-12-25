import type { Pose } from './rig';

/** Bounces per second, and how quickly the bounce dies down (1 would not bounce at all). */
const SPRINGS = {
  headYaw: [5.5, 0.5], headPitch: [5, 0.45], headRoll: [6, 0.5],
  earLeft: [3.6, 0.22], earRight: [3.6, 0.22],
  stand: [3.4, 0.42], squash: [3.4, 0.3], stretch: [3.4, 0.4], long: [3, 0.42],
  // It is heavy to lift: hardly any bounce, or it would look weightless.
  rear: [2.1, 0.8], flop: [2.8, 0.4], bend: [3, 0.45],
} as const satisfies Partial<Record<keyof Pose, readonly [number, number]>>;
type Springy = keyof typeof SPRINGS;
const KEYS = Object.keys(SPRINGS) as Springy[];

const MOST_WOBBLE = 0.1;

/**
 * The cartoon side of its movements. Each part of a pose is pulled along on a
 * spring instead of set, so it swings a little past where it is going and
 * settles; and the soft belly lags behind whenever the body speeds up or stops.
 */
export function createSprings() {
  let started = false;
  const springs = Object.fromEntries(KEYS.map((key) => [key, { value: 0, speed: 0 }])) as Record<Springy, { value: number; speed: number }>;
  const belly = [{ value: 0, speed: 0 }, { value: 0, speed: 0 }];
  let height = 0;
  let climb = 0;
  let pace = 0;

  /** `forward` is how fast it is going, in units per second. The pose is changed in place. */
  return (dt: number, pose: Pose, forward: number) => {
    // How high the body is, whatever lifts it there.
    const running = Math.hypot(pose.boundSin, pose.boundCos);
    const now = pose.hop + 0.26 * pose.stand + 0.15 * (pose.boundCos * -0.81 + pose.boundSin * -0.59) * (running > 0 ? 1 : 0);
    if (!started) {
      for (const key of KEYS) springs[key].value = pose[key];
      [height, pace, started] = [now, forward, true];
    }
    if (dt > 0) {
      const rising = Math.min(5, Math.max(-5, (now - height) / dt));
      // A sudden stop throws the belly on, the end of a jump throws it down.
      belly[0].speed -= Math.min(4, Math.max(-4, rising - climb)) * 0.6;
      belly[1].speed -= Math.min(2, Math.max(-2, forward - pace)) * 0.5;
      [height, climb, pace] = [now, rising, forward];

      const target: Pick<Pose, Springy> = { ...pose };
      // Drawn out tall on its way up or down; let go on landing, it springs back flat.
      target.squash -= Math.min(1.1, 0.4 * Math.abs(pose.hop > 0 ? rising : 0));
      target.earLeft += 0.13 * rising;
      target.earRight += 0.13 * rising;

      // Small steps keep the springs steady when a frame is slow.
      const steps = Math.ceil(dt * 240);
      const step = dt / steps;
      for (let i = 0; i < steps; i++) {
        for (const key of KEYS) {
          const [rate, damping] = SPRINGS[key];
          const pull = rate * Math.PI * 2;
          const spring = springs[key];
          spring.speed += (pull * pull * (target[key] - spring.value) - 2 * damping * pull * spring.speed) * step;
          spring.value += spring.speed * step;
        }
        for (const spring of belly) {
          spring.speed += (-620 * spring.value - 9 * spring.speed) * step;
          spring.value += spring.speed * step;
        }
      }
    }
    for (const key of KEYS) pose[key] = springs[key].value;
    const [up, along] = belly.map(({ value }) => Math.min(MOST_WOBBLE, Math.max(-MOST_WOBBLE, value)));
    return { up, along };
  };
}
