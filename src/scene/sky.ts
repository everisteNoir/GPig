/** The colours of a sky from the top down. Each is so far above the horizon, in hundredths of the window's height; without a number, at the top of the window. */
export type Sky = readonly (readonly [colour: string, above?: number])[];

/** Where the colours are, from 0 at the top of the window to 1 at the bottom, when the horizon is at `horizon`. */
export function skyStops(sky: Sky, horizon: number): { colour: string; at: number }[] {
  let last = -Infinity;
  // As in a gradient in CSS, none of them can come before the one above it.
  return sky.map(([colour, above]) => ({ colour, at: (last = Math.max(last, above === undefined ? 0 : horizon - above / 100)) }));
}

export const skyCss = (sky: Sky, horizon: number): string =>
  `linear-gradient(${skyStops(sky, horizon).map(({ colour, at }) => `${colour} ${(at * 100).toFixed(2)}%`).join(', ')})`;

/** Paints the same sky on a canvas, on which the window reaches from `top` over `height` pixels. */
export function paintSky(paint: CanvasRenderingContext2D, sky: Sky, horizon: number, top: number, height: number): void {
  const stops = skyStops(sky, horizon);
  const [first, last] = [stops[0].at, stops.at(-1)!.at];
  if (last - first < 1e-4) paint.fillStyle = stops.at(-1)!.colour;
  else {
    const gradient = paint.createLinearGradient(0, top + first * height, 0, top + last * height);
    for (const { colour, at } of stops) gradient.addColorStop((at - first) / (last - first), colour);
    paint.fillStyle = gradient;
  }
  paint.fillRect(0, 0, paint.canvas.width, paint.canvas.height);
}
