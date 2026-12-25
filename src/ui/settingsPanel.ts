import { LEVELS, type Quality } from '../scene/quality';
import { saveOptions, type Options } from '../storage/settingsStore';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const QUALITY_NAMES: Record<Quality, string> = { auto: 'Automatic', high: 'High', medium: 'Medium', low: 'Low', lowest: 'Lowest (no fur)' };

/** Connects the settings panel. `apply` is called with the options at once, and again whenever one changes. */
export function setupSettingsPanel(options: Options, apply: (options: Options) => void): void {
  const sound = element<HTMLInputElement>('sound');
  const quality = element<HTMLSelectElement>('quality');
  const squish = element<HTMLInputElement>('squish');
  const message = element<HTMLOutputElement>('settings-message');
  for (const value of ['auto', ...Object.keys(LEVELS)] as Quality[]) quality.add(new Option(QUALITY_NAMES[value], value));

  sound.checked = options.sound;
  quality.value = options.quality;
  squish.checked = options.squish;
  apply(options);

  function change(text: string) {
    apply(options);
    message.textContent = saveOptions(options) ? text : `${text} (this browser will not remember it)`;
  }
  sound.addEventListener('change', () => {
    options.sound = sound.checked;
    change(`Sound: ${options.sound ? 'on' : 'off'}`);
  });
  quality.addEventListener('change', () => {
    options.quality = quality.value as Quality;
    change(`Picture quality: ${QUALITY_NAMES[options.quality].toLowerCase()}`);
  });
  squish.addEventListener('change', () => {
    options.squish = squish.checked;
    change(`Squishy touch: ${options.squish ? 'on' : 'off'}`);
  });
  element<HTMLButtonElement>('settings-toggle').disabled = false;
}
