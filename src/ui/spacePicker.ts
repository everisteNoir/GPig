import { SPACES, type SpaceName } from '../spaces';
import { saveSpace } from '../storage/settingsStore';

/** As long as the picture takes to fade, in `styles.css`. */
const FADE = 300;

/** The list of spaces in the toolbar. The picture fades out while the guinea pig moves house. */
export function setupSpacePicker(current: SpaceName, enter: (name: SpaceName) => void): void {
  const picker = document.querySelector<HTMLSelectElement>('#space')!;
  const picture = document.querySelector<HTMLElement>('#scene')!;
  for (const [value, { name }] of Object.entries(SPACES)) picker.add(new Option(name, value));
  picker.value = current;
  picker.disabled = false;
  let timer = 0;
  picker.addEventListener('change', () => {
    saveSpace(picker.value as SpaceName);
    picture.classList.add('leaving');
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      enter(picker.value as SpaceName);
      picture.classList.remove('leaving');
    }, FADE);
  });
}
