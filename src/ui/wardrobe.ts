import type { GuineaPig } from '../character/loadGuineaPig';
import { EXTRAS, GLASSES, HATS, type Outfit } from '../character/outfit';
import { saveOutfit } from '../storage/settingsStore';

/** Connects the clothes in the appearance panel. */
export function setupWardrobe(pig: GuineaPig, outfit: Outfit): void {
  const message = document.querySelector<HTMLOutputElement>('#message')!;
  const worn = { ...outfit };
  pig.wear(worn);
  for (const [part, names] of Object.entries({ hat: HATS, glasses: GLASSES, extra: EXTRAS })) {
    const select = document.querySelector<HTMLSelectElement>(`#${part}`)!;
    for (const [value, name] of Object.entries(names)) select.add(new Option(name, value));
    select.value = outfit[part as keyof Outfit];
    select.addEventListener('change', () => {
      Object.assign(worn, { [part]: select.value });
      pig.wear(worn);
      const text = select.value === 'none' ? 'Taken off' : `Wearing: ${select.selectedOptions[0].text}`;
      message.textContent = saveOutfit(worn) ? text : `${text} (this browser will not remember it)`;
    });
  }
}
