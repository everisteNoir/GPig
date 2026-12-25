# Cavia

A small interactive 3D guinea pig that lives on a web page, in a garden, a snow camp or an empty swimming pool. Built with TypeScript, Vite and Three.js (WebGL).

## Run

```bash
npm install
npm run dev      # development server
npm test         # model, rig, body shape, coat, outfit, petting, soft body, springs, pen, behaviour, sound and quality tests
npm run build    # type-check and build into dist/
npm run preview  # serve the production build
npm run build:model  # rebuild the 3D model (only after changing its shape; about 35 s)
```

Stroke or tap the guinea pig to pet it, with a mouse or a finger. Drag around it to look, and scroll or pinch to zoom. The camera follows it, and whatever comes in between dissolves.

The list in the toolbar takes it to another space. The **Garden** has a house, hay, a water bottle and a tunnel. In the **Snow camp** at dusk it warms itself by a fire that nobody is sitting at, and sleeps in the tent. In the **Empty pool** it runs laps round the water, watched by a very large rubber duck.

**Snap lettuce** calls it: it hears the snap wherever it is, pricks up its ears, whistles, runs over and eats the leaf. **Carrot** and **Treat** offer it something where it is.

Left alone it gets on with its day. It walks about and runs laps, jumping whatever lies in the way, and uses what the space has to offer: it grazes, eats hay, drinks from the bottle, warms itself, and hides or sleeps in its house. In between it looks around, sniffs, freezes, sits up on its haunches, stretches, scratches, grooms, washes, struts, popcorns and lies flat out with its hind legs kicked back. Resting, it spreads out and its coat covers most of its feet; moving, its body draws out long and slim.

| Touch | Reaction |
|---|---|
| Head and ears | closes its eyes, lowers and tilts its head |
| Cheek | turns towards your hand and squints |
| Nose | sniffs and twitches its nose |
| Back and sides | breathes slowly and squints |
| Belly and paws | squirms and looks down |

The back and belly give under your hand and spring back, and the hairs under it lie down. **Squishy touch** in Settings turns this off.

**Body** opens sliders for body fullness, body length, belly, width, height, cheeks and neck, with reset. 50% is the default guinea pig.

**Appearance** has things to wear: hats (from a Santa hat to a fried egg), a hooded hamster cape, silly glasses, a scarf, a donut ring and angel wings. It also has the coat editor: patterns, colours, fur length and density, your own image (PNG, JPEG or WebP up to 10 MB), a random coat and reset.

**Settings** has the sound, the picture quality and squishy touch. Automatic quality starts at Medium and steps down when the page runs slowly. The guinea pig whistles for food, munches it, purrs when stroked and squeaks when it jumps, all in the voices of real guinea pigs; browsers keep it silent until your first click or tap.

Choices are saved in the browser (LocalStorage, and IndexedDB for the image).

Add `?debug` to the address for rig sliders, a frame counter and the name of the touched region. Buttons there start any behaviour. `&angle=90` turns the camera, and `&length=0.4` tries out another body length. `&quality=low` sets the picture quality.

## How it works

- `scripts/build-model.ts` builds `cavia.glb`, the model the app loads. It keeps the head of a downloaded model, with its photo texture, and models a new body, jointed legs, toes and claws from rounded volumes. It sews the two together and works out the bone weights.
- `src/character/bodyShape.ts` reshapes the model for the sliders, always from its original vertices. The hind soles stay on the floor. `bodySettings.ts` maps slider positions to a shape.
- `src/character/rig.ts` builds the skeleton, refits it when the shape changes, and bends each leg so that its paw stays where it is put. It also holds the timing of a running bound, read off slow-motion film.
- `src/character/eyes.ts` paints the eyes and eyelids in the coat shader, with a glint that always faces the viewer, so they look alive on every coat.
- `src/character/softBody.ts` presses a few damped springs into the surface; the vertex shader spreads each dent smoothly over the torso, keeping the face and feet firm. It also lets the flanks sag over the feet at rest.
- `src/character/fur.ts` draws shell fur; `whiskers.ts` adds whiskers.
- `src/character/coat.ts` paints patterns from each point's position on the model. The default coat is the photo texture on the head, continued by paint on the body; `coatSettings.ts` holds the choices.
- `src/character/springs.ts` pulls each part of the pose along on a spring, so that movements swing a little past their end, and lets the belly wobble.
- `src/character/accessories.ts` models what it can wear, and `outfit.ts` puts it on: loose parts hang on springs. The cape is the body's own surface drawn once more, further out, so it stretches and moves with it.
- `src/interaction/` handles petting: `regions.ts` names body parts by their place on the original model, `petting.ts` tells a stroke from a camera drag, and `reactions.ts` turns touches into poses.
- `src/behavior/` decides what it does next, matches its steps to its speed, and draws the food. `pen.ts` takes the layout of a space and finds the way round everything in it.
- `src/spaces/` has one file for each space, with its layout, its light and haze, and what it is built of: mostly a single painted mesh. `build.ts` holds the shared tools. To add a space, write another file like `poolHall.ts` and list it in `index.ts`; the tests then check that the guinea pig can live there.
- `src/sound/` works out which sounds its movements make (`cues.ts`) and plays them with Web Audio (`sounds.ts`): recordings for its voice and its chewing, synthesised noise for its steps, its sniffing and the snap of the lettuce.
- `src/scene/quality.ts` defines the quality levels and the automatic step down.
- `src/character/guineaPigConfig.ts` holds the landmarks and leg joints shared by the app and the model script.

## Deploy

`.github/workflows/deploy.yml` tests, builds and publishes the site to GitHub Pages on every push to `main`. Choose **GitHub Actions** as the source under Settings → Pages first. Pages needs a public repository, or a paid plan for a private one.

## Assets

The head and colour texture come from a guinea pig model by [Mint](https://mint.gg/free-3d-models/guinea-pig), CC0 1.0. See `src/assets/guinea-pig/LICENSE.txt`.

The sounds are cut from three recordings on Freesound, all CC0 1.0: the wheeks from [Close Hungry Guinea Pig](https://freesound.org/people/craigsmith/sounds/479607/) by craigsmith, the purr from [Purring Guinea Pig](https://freesound.org/people/Breviceps/sounds/583077/) by Breviceps and the chewing from [Guinea pig eating cucumber](https://freesound.org/people/Karola3206/sounds/460092/) by Karola3206. See `src/assets/sounds/LICENSE.txt`.

## Known limitations

- The mouth is closed geometry: it chews, but does not open.
- When washing, the front paws do not reach the face.
- The feet are rigid: the toes do not bend as it pushes off.
- The dent is gentle and hard to see on a black coat, except at the outline.
- A pinch that starts with a finger on the guinea pig pets it instead of zooming.
- Touch input has been checked with simulated pointer events, not on a touch screen.
- An uploaded image is projected from three sides, so it blurs where two projections meet and looks mirrored across the body.
- On an Intel Core i5-8265U (UHD 620) at 1920×950, the default coat ran at 23 fps on High, 40 on Medium, 54 on Low and 59 on Lowest. In an 890×576 window High ran at 37 fps and Medium at 60. Medium draws at one pixel per CSS pixel, so it looks a little softer than High on a scaled display. While a body slider is being dragged the rate drops, because the mesh is rebuilt on the CPU.
