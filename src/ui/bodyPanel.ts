import { BODY_KEYS, BODY_SLIDERS, DEFAULT_BODY, toShape, type BodySettings } from '../character/bodySettings';
import type { GuineaPig } from '../character/loadGuineaPig';
import { saveBody } from '../storage/settingsStore';

/** Connects the body shape sliders to the guinea pig and to local storage. */
export function setupBodyPanel(pig: GuineaPig, initial: BodySettings): void {
  const body = { ...initial };
  const sliders = document.getElementById('sliders')!;
  const message = document.getElementById('body-message') as HTMLOutputElement;

  // Dragging fires many events; the mesh is rebuilt at most once per frame.
  let pending = false;
  const reshape = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      pig.setShape(toShape(body));
    });
  };
  const save = (text: string) => (message.textContent = saveBody(body) ? text : `${text} (this browser will not remember it)`);

  const inputs = BODY_KEYS.map((key) => {
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = BODY_SLIDERS[key];
    const value = document.createElement('span');
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: '0', max: '100', step: '1' });
    input.setAttribute('aria-label', BODY_SLIDERS[key]);

    const show = () => {
      input.value = String(body[key]);
      value.textContent = `${body[key]}%`;
    };
    input.addEventListener('input', () => {
      body[key] = Number(input.value);
      show();
      reshape();
    });
    input.addEventListener('change', () => save(`${BODY_SLIDERS[key]}: ${body[key]}%`));
    show();
    label.append(name, value, input);
    sliders.append(label);
    return show;
  });

  document.getElementById('reset-body')!.addEventListener('click', () => {
    Object.assign(body, DEFAULT_BODY);
    for (const show of inputs) show();
    reshape();
    save('Back to the default shape.');
  });

  (document.getElementById('body-toggle') as HTMLButtonElement).disabled = false;
}
