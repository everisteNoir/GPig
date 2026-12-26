import { POSTURES, type PostureName } from '../photo/postures';
import { FONTS, type FontName, type Shape, type Style, type Words } from '../photo/print';

/** What the next picture will be like. */
export interface PhotoSettings extends Words {
  /** What they do, or null for whatever they were doing. */
  posture: PostureName | null;
  who: 'both' | 'one';
  frameOn: 'face' | 'body';
  /** The colour of the studio, or null for the space they are in. */
  backdrop: string | null;
  shape: Shape;
  style: Style;
}

const BACKDROPS = [
  ['White', '#ffffff'], ['Cream', '#f6e8cf'], ['Pink', '#f7c6d0'], ['ID photo blue', '#2f7fd0'],
  ['Mint', '#bfe6d2'], ['Lilac', '#cfc0ea'], ['Yellow', '#ffd95c'], ['Grey', '#a9adb3'],
] as const;

/** A row of buttons of which one is pressed. Returns how to press another one. */
function choices<T extends string | null>(row: HTMLElement, options: readonly (readonly [value: T, name: string])[], pick: (value: T) => void) {
  const buttons = options.map(([value, name]) => {
    const button = document.createElement('button');
    Object.assign(button, { type: 'button', className: 'pill', textContent: name });
    button.addEventListener('click', () => pick(value));
    row.append(button);
    return { value, button };
  });
  return (current: T) => buttons.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(value === current)));
}

/** Connects the picture panel. `change` is called with which of the settings has just been picked, and `show` shows them as they are. */
export function setupPhotoPanel(change: (picked: keyof PhotoSettings | 'other') => void): { settings: PhotoSettings; show: () => void } {
  const settings: PhotoSettings = { posture: null, who: 'both', frameOn: 'body', backdrop: null, shape: 'square', style: 'plain', top: '', bottom: '', fonts: { plain: 'mali', polaroid: 'mali', meme: 'anton' }, size: 1 };
  const row = (parent: string, title: string) => {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = title;
    fieldset.append(legend);
    document.getElementById(parent)!.append(fieldset);
    return fieldset;
  };
  const pick = <K extends keyof PhotoSettings>(key: K) => (value: PhotoSettings[K]) => {
    settings[key] = value;
    change(key);
    show();
  };

  const names = Object.keys(POSTURES) as PostureName[];
  const poses = [
    choices<PostureName | null>(row('poses', 'Pose'), [[null, 'As it is']], pick('posture')),
    ...(['Cute', 'Funny', 'Both of them'] as const).map((group) =>
      choices<PostureName | null>(row('poses', group), names.filter((name) => POSTURES[name].group === group).map((name) => [name, POSTURES[name].title] as const), pick('posture')),
    ),
  ];
  const whoRow = row('framing', 'Who');
  const who = choices(whoRow, [['both', 'Both'], ['one', 'Only one']], pick('who'));
  const other = document.createElement('button');
  Object.assign(other, { type: 'button', className: 'pill', textContent: 'The other one' });
  other.addEventListener('click', () => change('other'));
  whoRow.append(other);
  const frameOn = choices(row('framing', 'Frame'), [['body', 'Whole body'], ['face', 'Face']], pick('frameOn'));

  const wall = row('framing', 'Backdrop');
  const scenery = choices<string | null>(wall, [[null, 'The space']], pick('backdrop'));
  const swatches = BACKDROPS.map(([name, colour]) => {
    const button = document.createElement('button');
    Object.assign(button, { type: 'button', className: 'swatch', title: name });
    button.style.background = colour;
    button.setAttribute('aria-label', `Backdrop: ${name}`);
    button.addEventListener('click', () => pick('backdrop')(colour));
    wall.append(button);
    return { colour, button };
  });
  const custom = document.createElement('input');
  Object.assign(custom, { type: 'color', value: '#e8a0b4', title: 'Custom colour' });
  custom.setAttribute('aria-label', 'Backdrop: custom colour');
  custom.addEventListener('input', () => pick('backdrop')(custom.value));
  wall.append(custom);

  const shape = choices(row('framing', 'Shape'), [['square', '1:1'], ['tall', '4:5'], ['wide', '3:2']], pick('shape'));
  const style = choices(row('framing', 'Style'), [['plain', 'Plain'], ['polaroid', 'Polaroid'], ['meme', 'Meme']], pick('style'));
  const words = document.getElementById('words')!;
  const font = document.getElementById('font') as HTMLSelectElement;
  for (const [name, title] of Object.entries(FONTS)) font.add(new Option(title, name));
  font.addEventListener('change', () => {
    settings.fonts[settings.style] = font.value as FontName;
    change('fonts');
  });
  const size = document.getElementById('words-size') as HTMLInputElement;
  size.addEventListener('input', () => {
    settings.size = Number(size.value) / 100;
    change('size');
  });
  const lines = (['top', 'bottom'] as const).map((key) => {
    const input = document.getElementById(`words-${key}`) as HTMLInputElement;
    input.addEventListener('input', () => {
      settings[key] = input.value;
      change(key);
    });
    return { key, input };
  });

  function show() {
    for (const press of poses) press(settings.posture);
    who(settings.who);
    other.hidden = settings.who === 'both';
    frameOn(settings.frameOn);
    scenery(settings.backdrop);
    for (const { colour, button } of swatches) button.setAttribute('aria-pressed', String(colour === settings.backdrop));
    shape(settings.shape);
    style(settings.style);
    words.hidden = settings.style === 'plain';
    font.value = settings.fonts[settings.style];
    for (const { key, input } of lines) {
      input.hidden = settings.style === 'polaroid' && key === 'top';
      input.placeholder = settings.style === 'polaroid' ? 'Write something' : key === 'top' ? 'Text at the top' : 'Text at the bottom';
    }
  }
  show();
  return { settings, show };
}
