# Cavia

Two small interactive 3D guinea pigs that live together on a web page, in a garden, a snow camp or on a quiet beach. Built with TypeScript, Vite and Three.js (WebGL).

## Run

```bash
npm install
npm run dev      # development server
npm test         # model, rig, body shape, coat, outfit, petting, soft body, springs, pen, behaviour, herd, games, photo, sound and quality tests
npm run build    # type-check and build into dist/
npm run preview  # serve the production build
npm run build:model  # rebuild the 3D model (only after changing its shape; about 35 s)
```

Stroke or tap a guinea pig to pet it, with a mouse or a finger. The camera follows the one you touched last, and **Body** and **Appearance** are about that one. Drag around it to look, and scroll or pinch to zoom. Whatever comes in between dissolves.

One of them is calm and orange. The other, after a guinea pig from Thailand called Apo, is a fat butter-coloured loaf with a slightly lost look on its face.

The list in the toolbar takes it to another space. The **Garden** has a house, hay, a water bottle and a tunnel. In the **Snow camp** at dusk it warms itself by a fire that nobody is sitting at, and sleeps in the tent. On the **Quiet beach** at sundown there is nobody but the two of them, a drinks machine and a very large rubber duck out at sea. Each space has several storeys, like a real guinea pig's home: ramps lead up to platforms where they look around, rest and sleep.

**Snap lettuce** calls them: they hear the snap wherever they are, prick up their ears, whistle, run over and eat a leaf each, side by side. **Treat** offers them a carrot or a strawberry where they are. With **For one** instead of **For both**, only the one you touched last gets something; an arrow shows which one that is. The other one comes to stand next to it and glares, and quite often picks a fight when the food is gone.

**Dance…** has eight moves after the animals that got famous for them: a UIA spin, a chipi dance, a happy bounce, "Huh?", a sad hamster, a dragon bop, a backflip and a very chill guy. They come together, face you and dance with some room between them, each on its own beat. Once in a while one of them does it of its own accord.

**Sing…** has five old tunes, from Happy Birthday to Jingle Bells, whistled in the voice of a real guinea pig. Together they sing in two voices, and Frère Jacques in a round.

**Play…** has five games:

- **Tug of war**: a tuft of grass comes up between them and both want it. They gobble it up from both sides until each holds one end of the last blade, and pull. The winner makes off with it; the loser rolls over backwards, sees stars and goes after the thief.
- **Choo-choo train**: they go round the track nose to tail, with a whistle, puffs of smoke and a leap over every log.
- **Dangle some grass**: a stalk of timothy grass hangs from the mouse or finger. They follow it, and beg on their hind legs when it is held up high. When both get hold of it, it turns into a tug of war.
- **Throw a ball**: grab the ball and flick it. They chase it and nudge it on with their noses, often to each other.
- **Stack oranges**: every tap puts another orange on a head, which bears it without moving a muscle, until it has had enough. The oranges stay on for a **Photo**.

With **For one**, only the one you touched last goes after the stalk or the ball. **Put away** ends the last three. Every few minutes they start a tug of war or a train of their own accord.

They look for each other's company: they touch noses, lie down side by side and run laps after one another. Every so often saying hello goes wrong, and there is a short cartoon squabble with a cloud of dust, stars and all the noises that belong to it. Nobody gets hurt, they make up straight away, and a hand on one of them ends it.

Now and then a tuft of grass sprouts out of nowhere. Whoever is there sniffs at it and nibbles it down, bite by bite, until nothing is left.

Left alone each gets on with its day. It walks about and runs laps, jumping whatever lies in the way, and uses what the space has to offer: it grazes, eats hay, drinks from the bottle, warms itself, and hides or sleeps in its house. In between it looks around, sniffs, freezes, sits up on its haunches, stretches, scratches, grooms, washes, struts, popcorns and lies flat out with its hind legs kicked back. Before it goes to sleep it always yawns, the way real ones do: the mouth opens tall and narrow, with the long front teeth and the pink tongue. Resting, it spreads out and its coat covers most of its feet; moving, its body draws out long and slim.

| Touch | Reaction |
|---|---|
| Head and ears | closes its eyes, lowers and tilts its head |
| Cheek | turns towards your hand and squints |
| Nose | sniffs and twitches its nose |
| Back and sides | breathes slowly and squints |
| Belly and paws | squirms and looks down |

The back and belly give under your hand and spring back, and the hairs under it lie down. Belly, rump and cheeks also jiggle by themselves when it runs, jumps and lands. **Squishy touch** in Settings turns this off.

**Body** opens sliders for body fullness, body length, belly, width, height, cheeks and neck, with reset. 50% is the default guinea pig.

**Photo** stops the time to take a picture. They hold one of 24 poses, from a head tilt to a superhero and playing dead; three of them take both. You can look from any side and come much closer than usual. **Picture** has the poses, who is in the picture, the face or the whole body, the space or a studio wall in any colour, the shape (1:1, 4:5 or 3:2, with a dashed circle where a round profile picture is cut), and the style: plain, a polaroid or a meme, with your own words in one of seven fonts and any size. **Take photo** makes a JPEG of 1600 pixels to save or share, and **Done** lets them go on with what they were doing.

**Appearance** has things to wear: hats (from a Santa hat, a crown and a graduation cap to a fried egg and a flashing alarm light), glasses (scholarly, round, cat-eye, pixelated and more), a hooded hamster cape, a scarf, a tie, a bow, a gold chain, pearls, a donut ring and angel wings, and a rose, a lollipop or a straw for the mouth. It also has the coat editor: patterns, colours, fur length and density, your own image (PNG, JPEG or WebP up to 10 MB), a random coat and reset.

**Settings** has the sound, the picture quality and squishy touch. Automatic quality starts at Medium and steps down when the page runs slowly. The guinea pig whistles for food, munches it, purrs when stroked and squeaks when it jumps, all in the voices of real guinea pigs; browsers keep it silent until your first click or tap.

Choices are saved in the browser, for each of them separately (LocalStorage, and IndexedDB for the images).

Add `?debug` to the address for rig sliders, a frame counter and the name of the touched region. Buttons there start any behaviour of the one that was touched last. `&angle=90` turns the camera, and `&length=0.4` tries out another body length. `&quality=low` sets the picture quality.

## How it works

- `scripts/build-model.ts` builds `cavia.glb`, the model the app loads. It keeps the head of a downloaded model, with its photo texture, and models a new body, jointed legs, toes and claws from rounded volumes. It sews the two together and works out the bone weights.
- `src/character/bodyShape.ts` reshapes the model for the sliders, always from its original vertices. The hind soles stay on the floor. `bodySettings.ts` maps slider positions to a shape.
- `src/character/breeds.ts` says what makes one guinea pig different from the other. Both are made from the same model: the silly face is one more reshaping in `bodyShape.ts`, so a second animal needs no second download.
- `src/pet.ts` ties together everything that belongs to one guinea pig.
- `src/character/rig.ts` builds the skeleton, refits it when the shape changes, and bends each leg so that its paw stays where it is put. It also holds the timing of a running bound, read off slow-motion film.
- The mouth is cut into the model by the script, along the line of the lips, with a throat, teeth and a tongue behind it. Closed, both edges are in the same place; the jaw is a bone.
- `src/character/eyes.ts` paints the eyes and eyelids in the coat shader, with a glint that always faces the viewer, so they look alive on every coat.
- `src/character/softBody.ts` presses a few damped springs into the surface; the vertex shader spreads each dent smoothly over the torso, keeping the face and feet firm. The fat on belly, rump and jowls hangs on springs of its own that follow the bones. It also lets the flanks sag over the feet at rest.
- `src/character/fur.ts` draws shell fur; `whiskers.ts` adds whiskers.
- `src/character/coat.ts` paints patterns from each point's position on the model. The default coat is the photo texture on the head, continued by paint on the body; `coatSettings.ts` holds the choices.
- `src/character/springs.ts` pulls each part of the pose along on a spring, so that movements swing a little past their end.
- `src/character/accessories.ts` models what it can wear, and `outfit.ts` puts it on: loose parts hang on springs. The cape is the body's own surface drawn once more, further out, so it stretches and moves with it.
- `src/interaction/` handles petting: `regions.ts` names body parts by their place on the original model, `petting.ts` tells a stroke from a camera drag, and `reactions.ts` turns touches into poses.
- `src/behavior/` decides what it does next, matches its steps to its speed, and draws the food. `pen.ts` takes the layout of a space and finds the way round everything in it and up its ramps. `herd.ts` is for what they do together, `memes.ts` has the dances, `songs.ts` the songs and `fight.ts` the squabble, which `src/scene/brawl.ts` hides in flat dust. `play.ts` has the timing and the poses of the games, and `ball.ts` rolls whatever is round.
- `src/interaction/toybox.ts` puts the toys into the user's hand, and `src/scene/toys.ts` draws them.
- `src/photo/` takes the pictures. `postures.ts` lists the poses; `arrange.ts` finds the places for them and compares the two bodies, so that they touch but never run into each other, however fat they are; `print.ts` lays out the picture and draws what goes round it, for the viewfinder and for the finished picture alike; `photoMode.ts` ties it together. The sky is the page's background, so `src/scene/sky.ts` can also paint it into a picture.
- `src/spaces/` has one file for each space, with its layout, its light and haze, and what it is built of: mostly a single painted mesh. `build.ts` holds the shared tools. To add a space, write another file like `beach.ts` and list it in `index.ts`; the tests then check that the guinea pig can live there.
- `src/sound/` works out which sounds its movements make (`cues.ts`) and plays them with Web Audio (`sounds.ts`): recordings for its voice and its chewing, synthesised noise for its steps, its sniffing and the snap of the lettuce. `tunes.ts` has the notes for the dances, the squabble and the games. For the songs, `whistle.ts` bends a recorded wheek, which slides up all the time, so that it stays on the note.
- `src/scene/quality.ts` defines the quality levels and the automatic step down.
- `src/character/guineaPigConfig.ts` holds the landmarks and leg joints shared by the app and the model script.

## Deploy

`.github/workflows/deploy.yml` tests, builds and publishes the site to GitHub Pages on every push to `main`. Choose **GitHub Actions** as the source under Settings → Pages first. Pages needs a public repository, or a paid plan for a private one.

## Assets

The head and colour texture come from a guinea pig model by [Mint](https://mint.gg/free-3d-models/guinea-pig), CC0 1.0. See `src/assets/guinea-pig/LICENSE.txt`.

The sounds are cut from four recordings on Freesound, all CC0 1.0: the wheeks from [Close Hungry Guinea Pig](https://freesound.org/people/craigsmith/sounds/479607/) by craigsmith, the purr from [Purring Guinea Pig](https://freesound.org/people/Breviceps/sounds/583077/) by Breviceps, the chewing from [Guinea pig eating cucumber](https://freesound.org/people/Karola3206/sounds/460092/) by Karola3206, and the tearing and chewing of grass from [Guinea pig](https://freesound.org/people/BeeProductive/sounds/430055/) by BeeProductive. See `src/assets/sounds/LICENSE.txt`.

The fonts for the words in a picture are Mali, Patrick Hand, Caveat, Pacifico, Anton, Bangers and Press Start 2P from [Google Fonts](https://fonts.google.com), under the SIL Open Font License 1.1. They are served with the site, and the browser fetches one only when it is used. See `src/assets/fonts/LICENSE.txt`.

## Known limitations

- When washing, the front paws do not reach the face.
- The feet are rigid: the toes do not bend as it pushes off.
- The dent is gentle and hard to see on a black coat, except at the outline.
- A pinch that starts with a finger on the guinea pig pets it instead of zooming.
- Touch input has been checked with simulated pointer events, not on a touch screen.
- Caveat and Press Start 2P lack some Vietnamese letters, which then come from a font of the device.
- An uploaded image is projected from three sides, so it blurs where two projections meet and looks mirrored across the body.
- Two guinea pigs in view cost more than one. On an Intel Core i5-8265U (UHD 620) at 1280×960 pixels, the graphics chip needed about 20 ms per frame on Medium instead of 15, and 33 instead of 22 on High.
- With a single guinea pig on the same computer at 1920×950, the default coat ran at 23 fps on High, 40 on Medium, 54 on Low and 59 on Lowest. In an 890×576 window High ran at 37 fps and Medium at 60. Medium draws at one pixel per CSS pixel, so it looks a little softer than High on a scaled display. While a body slider is being dragged the rate drops, because the mesh is rebuilt on the CPU.
