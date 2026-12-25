import { COLOR_SLOTS, PATTERN_NAMES, PATTERNS, randomCoat, SWATCHES, type CoatSettings, type Pattern } from '../character/coatSettings';
import type { Pet } from '../pet';
import { clearCoat, saveCoat } from '../storage/settingsStore';
import { deleteImage, loadImage, saveImage } from '../storage/textureStore';
import { prepareImage } from './coatImage';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * Dresses the guinea pigs in their saved coats, and connects the appearance panel to local
 * storage and to one of them: the first, until another is given to the function it returns.
 */
export async function setupAppearancePanel(pets: Pet[]): Promise<(next: Pet) => void> {
  let [pet] = pets;
  const images = new Map<Pet, Blob>();

  const toggle = element<HTMLButtonElement>('appearance-toggle');
  const pattern = element<HTMLSelectElement>('pattern');
  const colors = element('colors');
  const length = element<HTMLSelectElement>('fur-length');
  const density = element<HTMLSelectElement>('fur-density');
  const upload = element<HTMLInputElement>('upload');
  const preview = element<HTMLImageElement>('preview');
  const message = element<HTMLOutputElement>('message');

  const say = (text: string) => (message.textContent = text);

  for (const value of PATTERNS) pattern.add(new Option(PATTERN_NAMES[value], value));

  async function setImage(owner: Pet, blob: Blob | undefined) {
    if (blob) images.set(owner, blob);
    else images.delete(owner);
    owner.pig.setCoatImage(blob ? await createImageBitmap(blob) : null);
  }

  function renderPreview() {
    const blob = images.get(pet);
    URL.revokeObjectURL(preview.src);
    preview.hidden = !blob;
    if (blob) preview.src = URL.createObjectURL(blob);
    else preview.removeAttribute('src');
  }

  function renderColors() {
    const { coat, pig } = pet;
    colors.replaceChildren(
      ...COLOR_SLOTS[coat.pattern].map((name, slot) => {
        const row = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = name;
        row.append(legend);

        const current = coat.colors[slot].toLowerCase();
        for (const swatch of SWATCHES) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'swatch';
          button.style.background = swatch.hex;
          button.title = swatch.name;
          button.setAttribute('aria-label', `${name}: ${swatch.name}`);
          button.setAttribute('aria-pressed', String(current === swatch.hex));
          button.addEventListener('click', () => setColor(slot, swatch.hex, `${name}: ${swatch.name}`));
          row.append(button);
        }

        const custom = document.createElement('input');
        custom.type = 'color';
        custom.value = current;
        custom.title = 'Custom colour';
        custom.setAttribute('aria-label', `${name}: custom colour`);
        // Repaint while the picker is open; rebuild the rows only once it closes.
        custom.addEventListener('input', () => {
          coat.colors[slot] = custom.value;
          pig.setCoat(coat);
        });
        custom.addEventListener('change', () => setColor(slot, custom.value, `${name}: custom colour`));
        row.append(custom);
        return row;
      }),
    );
  }

  function render() {
    pattern.value = pet.coat.pattern;
    length.value = pet.coat.furLength;
    density.value = pet.coat.furDensity;
    renderColors();
    renderPreview();
  }

  function update(text: string, owner = pet) {
    owner.pig.setCoat(owner.coat);
    render();
    say(saveCoat(owner.name, owner.coat) ? text : `${text} (this browser will not remember it)`);
  }

  function setColor(slot: number, hex: string, text: string) {
    pet.coat.colors[slot] = hex;
    update(text);
  }

  pattern.addEventListener('change', () => {
    const chosen = pattern.value as Pattern;
    if (chosen === 'custom' && !images.has(pet)) {
      pattern.value = pet.coat.pattern;
      upload.click();
      return;
    }
    pet.coat.pattern = chosen;
    update(`Pattern: ${PATTERN_NAMES[chosen]}`);
  });
  length.addEventListener('change', () => {
    pet.coat.furLength = length.value as CoatSettings['furLength'];
    update(`Fur length: ${length.value}`);
  });
  density.addEventListener('change', () => {
    pet.coat.furDensity = density.value as CoatSettings['furDensity'];
    update(`Fur density: ${density.value}`);
  });

  upload.addEventListener('change', async () => {
    const file = upload.files?.[0];
    upload.value = '';
    if (!file) return;
    const owner = pet;
    try {
      const image = await prepareImage(file);
      await setImage(owner, image);
      owner.coat.pattern = 'custom';
      const stored = await saveImage(owner.name, image).then(
        () => true,
        () => false,
      );
      update(stored ? 'Your image is on the coat.' : 'Your image is on the coat, but could not be saved.', owner);
    } catch (error) {
      say((error as Error).message);
    }
  });

  element('randomize').addEventListener('click', () => {
    pet.coat = randomCoat(pet.coat);
    update(`New coat: ${PATTERN_NAMES[pet.coat.pattern]}`);
  });

  element('reset').addEventListener('click', async () => {
    const owner = pet;
    await deleteImage(owner.name).catch(() => {});
    await setImage(owner, undefined);
    owner.coat = clearCoat(owner.name);
    update('Back to the original coat.', owner);
  });

  await Promise.all(
    pets.map(async (owner) => {
      await setImage(owner, await loadImage(owner.name).catch(() => undefined)).catch(() => images.delete(owner));
      if (owner.coat.pattern === 'custom' && !images.has(owner)) owner.coat.pattern = 'original';
      owner.pig.setCoat(owner.coat);
    }),
  );
  render();
  toggle.disabled = false;
  return (next) => {
    pet = next;
    render();
    say('');
  };
}
