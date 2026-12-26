import { EXTRAS, GLASSES, HATS, MOUTHS, type Outfit } from '../character/outfit';
import type { Pet } from '../pet';
import { saveOutfit } from '../storage/settingsStore';

/** Connects the clothes in the appearance panel to a guinea pig: the one that was last given to the function it returns. */
export function setupWardrobe(pet: Pet): (next: Pet) => void {
  const message = document.querySelector<HTMLOutputElement>('#message')!;
  const shows = Object.entries({ hat: HATS, glasses: GLASSES, extra: EXTRAS, mouth: MOUTHS }).map(([part, names]) => {
    const select = document.querySelector<HTMLSelectElement>(`#${part}`)!;
    for (const [value, name] of Object.entries(names)) select.add(new Option(name, value));
    const show = () => (select.value = pet.outfit[part as keyof Outfit]);
    select.addEventListener('change', () => {
      Object.assign(pet.outfit, { [part]: select.value });
      pet.pig.wear(pet.outfit);
      const text = select.value === 'none' ? 'Taken off' : `Wearing: ${select.selectedOptions[0].text}`;
      message.textContent = saveOutfit(pet.name, pet.outfit) ? text : `${text} (this browser will not remember it)`;
    });
    show();
    return show;
  });
  return (next) => {
    pet = next;
    for (const show of shows) show();
  };
}
