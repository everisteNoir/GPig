import { BEHAVIORS, type Behavior } from '../behavior/behavior';
import { REST_POSE, type Pose } from '../character/rig';

/** Sliders for checking the rig; only shown with `?debug` in the address. */
export function createDebugPanel(play: (name: Behavior) => void) {
  const pose: Pose & { blink: number } = { ...REST_POSE, blink: 0 };
  const panel = document.createElement('div');
  panel.className = 'panel debug';

  const ranges: [keyof typeof pose, number, number][] = [
    ['breath', 0, 1], ['headYaw', -0.45, 0.45], ['headPitch', -0.3, 0.3], ['headRoll', -0.3, 0.3],
    ['earLeft', -0.5, 0.5], ['earRight', -0.5, 0.5], ['pawLift', 0, 1], ['blink', 0, 1], ['wiggle', -0.08, 0.08], ['nose', -1, 1],
    ['pawLiftRight', 0, 1], ['chew', -1, 1], ['hop', 0, 0.45], ['turn', -0.8, 0.8],
    ['rear', 0, 1.2], ['stretch', 0, 1], ['squash', -1, 1], ['gaitSin', -1, 1], ['gaitCos', -1, 1], ['scratch', 0, 1], ['stand', -0.5, 1],
    ['long', 0, 1], ['boundSin', -1, 1], ['boundCos', -1, 1], ['bend', -0.4, 0.4],
    ['pitch', -0.4, 0.5], ['fly', 0, 1], ['flop', -1, 1], ['flip', 0, 6.28],
  ];
  for (const [key, min, max] of ranges) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: String(min), max: String(max), step: '0.01', value: '0' });
    input.addEventListener('input', () => (pose[key] = Number(input.value)));
    label.append(key, input);
    panel.append(label);
  }

  const buttons = document.createElement('div');
  for (const name of BEHAVIORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => play(name));
    buttons.append(button);
  }

  const fps = document.createElement('output');
  const region = document.createElement('output');
  const behavior = document.createElement('output');
  panel.append(buttons, fps, region, behavior);
  document.body.append(panel);

  return {
    pose,
    showFps: (value: number) => (fps.textContent = `${value.toFixed(0)} fps`),
    showTouch: (name = '') => (region.textContent = name),
    showBehavior: (name: string) => (behavior.textContent = name),
  };
}
