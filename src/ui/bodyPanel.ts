import { BODY_KEYS, BODY_SLIDERS, toShape } from '../character/bodySettings';
import { BREEDS } from '../character/breeds';
import type { Pet } from '../pet';
import { saveBody } from '../storage/settingsStore';

/** Connects the body shape sliders to local storage and to a guinea pig: the one that was last given to the function it returns. */
export function setupBodyPanel(pet: Pet): (next: Pet) => void {
  const sliders = document.getElementById('sliders')!;
  const message = document.getElementById('body-message') as HTMLOutputElement;

  // Dragging fires many events; the mesh is rebuilt at most once per frame.
  let pending = false;
  const reshape = () => {
    if (pending) return;
    pending = true;
    const { name, pig, body } = pet;
    requestAnimationFrame(() => {
      pending = false;
      pig.setShape(toShape(body, BREEDS[name].face));
    });
  };
  const save = (text: string) => (message.textContent = saveBody(pet.name, pet.body) ? text : `${text} (this browser will not remember it)`);

  const inputs = BODY_KEYS.map((key) => {
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = BODY_SLIDERS[key];
    const value = document.createElement('span');
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: '0', max: '100', step: '1' });
    input.setAttribute('aria-label', BODY_SLIDERS[key]);

    const show = () => {
      input.value = String(pet.body[key]);
      value.textContent = `${pet.body[key]}%`;
    };
    input.addEventListener('input', () => {
      pet.body[key] = Number(input.value);
      show();
      reshape();
    });
    input.addEventListener('change', () => save(`${BODY_SLIDERS[key]}: ${pet.body[key]}%`));
    show();
    label.append(name, value, input);
    sliders.append(label);
    return show;
  });

  document.getElementById('reset-body')!.addEventListener('click', () => {
    Object.assign(pet.body, BREEDS[pet.name].body);
    for (const show of inputs) show();
    reshape();
    save('Back to the default shape.');
  });

  (document.getElementById('body-toggle') as HTMLButtonElement).disabled = false;
  return (next) => {
    pet = next;
    message.textContent = '';
    for (const show of inputs) show();
  };
}
