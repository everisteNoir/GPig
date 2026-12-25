import { COLOR_SLOTS, PATTERN_NAMES, PATTERNS, randomCoat, SWATCHES, type CoatSettings, type Pattern } from '../character/coatSettings';
import type { GuineaPig } from '../character/loadGuineaPig';
import { clearCoat, saveCoat } from '../storage/settingsStore';
import { deleteImage, loadImage, saveImage } from '../storage/textureStore';
import { prepareImage } from './coatImage';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Connects the appearance panel to the guinea pig and to local storage. */
export async function setupAppearancePanel(pig: GuineaPig, initial: CoatSettings): Promise<void> {
  let coat = initial;
  let hasImage = false;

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

  async function showImage(blob: Blob | undefined) {
    URL.revokeObjectURL(preview.src);
    hasImage = blob !== undefined;
    preview.hidden = !blob;
    if (blob) preview.src = URL.createObjectURL(blob);
    else preview.removeAttribute('src');
    pig.setCoatImage(blob ? await createImageBitmap(blob) : null);
  }

  function renderColors() {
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

  function update(text: string) {
    pig.setCoat(coat);
    pattern.value = coat.pattern;
    length.value = coat.furLength;
    density.value = coat.furDensity;
    renderColors();
    say(saveCoat(coat) ? text : `${text} (this browser will not remember it)`);
  }

  function setColor(slot: number, hex: string, text: string) {
    coat.colors[slot] = hex;
    update(text);
  }

  pattern.addEventListener('change', () => {
    const chosen = pattern.value as Pattern;
    if (chosen === 'custom' && !hasImage) {
      pattern.value = coat.pattern;
      upload.click();
      return;
    }
    coat.pattern = chosen;
    update(`Pattern: ${PATTERN_NAMES[chosen]}`);
  });
  length.addEventListener('change', () => {
    coat.furLength = length.value as CoatSettings['furLength'];
    update(`Fur length: ${length.value}`);
  });
  density.addEventListener('change', () => {
    coat.furDensity = density.value as CoatSettings['furDensity'];
    update(`Fur density: ${density.value}`);
  });

  upload.addEventListener('change', async () => {
    const file = upload.files?.[0];
    upload.value = '';
    if (!file) return;
    try {
      const image = await prepareImage(file);
      await showImage(image);
      coat.pattern = 'custom';
      const stored = await saveImage(image).then(
        () => true,
        () => false,
      );
      update(stored ? 'Your image is on the coat.' : 'Your image is on the coat, but could not be saved.');
    } catch (error) {
      say((error as Error).message);
    }
  });

  element('randomize').addEventListener('click', () => {
    coat = randomCoat(coat);
    update(`New coat: ${PATTERN_NAMES[coat.pattern]}`);
  });

  element('reset').addEventListener('click', async () => {
    await deleteImage().catch(() => {});
    await showImage(undefined);
    coat = clearCoat();
    update('Back to the original coat.');
  });

  await showImage(await loadImage().catch(() => undefined)).catch(() => {});
  if (coat.pattern === 'custom' && !hasImage) coat.pattern = 'original';
  update('');
  toggle.disabled = false;
}
