/** The shapes a picture can have, and how wide each is for its height. */
export const SHAPES = { square: 1, tall: 4 / 5, wide: 3 / 2 } as const;
export type Shape = keyof typeof SHAPES;
export type Style = 'plain' | 'polaroid' | 'meme';

/** How long the longer side of a finished picture is, in pixels. */
export const LONG_SIDE = 1600;

/** A finished picture, in its own pixels: how large it is, and which part of it the camera sees. */
export interface Print {
  width: number;
  height: number;
  picture: { x: number; y: number; width: number; height: number };
}

/** A polaroid has a white border all round, and room to write below. */
const [BORDER, BELOW] = [0.06, 0.21];

export function layOut(shape: Shape, style: Style): Print {
  const [wide, tall] = [SHAPES[shape], 1];
  const border = style === 'polaroid' ? BORDER * Math.min(wide, tall) : 0;
  const below = style === 'polaroid' ? BELOW * Math.min(wide, tall) : 0;
  const scale = LONG_SIDE / Math.max(wide + 2 * border, tall + border + below);
  const [width, height] = [(wide + 2 * border) * scale, (tall + border + below) * scale].map(Math.round);
  const edge = Math.round(border * scale);
  return { width, height, picture: { x: edge, y: edge, width: width - 2 * edge, height: height - edge - Math.round(below * scale) } };
}

/** Breaks a text into lines no wider than `most`. A word that is wider than that by itself is broken too. */
export function wrap(text: string, widthOf: (line: string) => number, most: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.trim().split(/\s+/).filter(Boolean)) {
    if (line && widthOf(`${line} ${word}`) <= most) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (widthOf(word) > most && word.length > 1) {
      let fits = word.length - 1;
      while (fits > 1 && widthOf(word.slice(0, fits)) > most) fits--;
      lines.push(word.slice(0, fits));
      word = word.slice(fits);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}

/** Writes a text as large as it can be, up to `size`, in at most `rows` lines. */
function fitted(paint: CanvasRenderingContext2D, text: string, font: FontName, size: number, most: number, rows: number) {
  for (; ; size *= 0.92) {
    paint.font = fontAt(font, size);
    const lines = wrap(text, (line) => paint.measureText(line).width, most);
    if (lines.length <= rows || size < 12) return { lines, size };
  }
}

/** What the words can be written in; the files are in styles.css. A letter that a font does not have comes from the device. */
export const FONTS = {
  mali: 'Mali',
  patrick: 'Patrick Hand',
  caveat: 'Caveat',
  pacifico: 'Pacifico',
  anton: 'Anton',
  bangers: 'Bangers',
  pixel: 'Press Start 2P',
} as const;
export type FontName = keyof typeof FONTS;

export interface Words {
  top: string;
  bottom: string;
  /** The font for each style. */
  fonts: Record<Style, FontName>;
  /** 1 is the usual size. */
  size: number;
}

/** Some fonts are much larger or smaller than others of the same size. */
const LARGER: Partial<Record<FontName, number>> = { caveat: 1.3, patrick: 1.15, pixel: 0.62 };

/** A font as a canvas wants it. */
export const fontAt = (font: FontName, size: number) => `${size * (LARGER[font] ?? 1)}px "${FONTS[font]}", sans-serif`;

/** Everything that goes round and over a picture, which is `print.width` wide on this canvas; what the camera sees is left open. */
export function decorate(paint: CanvasRenderingContext2D, { width, height, picture }: Print, style: Style, words: Words): void {
  const font = words.fonts[style];
  paint.textAlign = 'center';
  if (style === 'polaroid') {
    paint.beginPath();
    paint.rect(0, 0, width, height);
    paint.rect(picture.x, picture.y, picture.width, picture.height);
    paint.fillStyle = '#fbf9f4';
    paint.fill('evenodd');
    paint.strokeStyle = 'rgb(0 0 0 / 14%)';
    paint.lineWidth = 2;
    paint.strokeRect(picture.x, picture.y, picture.width, picture.height);
    const room = height - picture.y - picture.height;
    const inOne = fitted(paint, words.bottom, font, Math.min(room * 0.42 * words.size, room * 0.7), picture.width, 1);
    // A long text is easier to read in two lines.
    const { lines, size } = inOne.size < room * 0.2 ? fitted(paint, words.bottom, font, room * 0.29 * words.size, picture.width, 2) : inOne;
    paint.fillStyle = '#3b3a40';
    paint.textBaseline = 'middle';
    lines.forEach((line, i) => paint.fillText(line, width / 2, height - room / 2 + size * (0.05 + 1.15 * (i - (lines.length - 1) / 2))));
  }
  if (style === 'meme') {
    paint.textBaseline = 'alphabetic';
    paint.lineJoin = 'round';
    for (const [text, below] of [[words.top, false], [words.bottom, true]] as const) {
      const { lines, size } = fitted(paint, text.toUpperCase(), font, Math.min(width, height) * 0.115 * words.size, width * 0.92, 3);
      const step = size * 1.16;
      lines.forEach((line, i) => {
        // Capitals with marks on top need more room above.
        const y = below ? height - size * 0.42 - (lines.length - 1 - i) * step : size * 1.28 + i * step;
        paint.lineWidth = size * 0.2;
        paint.strokeStyle = '#000000';
        paint.strokeText(line, width / 2, y);
        paint.fillStyle = '#ffffff';
        paint.fillText(line, width / 2, y);
      });
    }
  }
}
