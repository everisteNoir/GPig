# Cavia — Interactive 3D Guinea Pig Companion

> **Project goal:** Create a cute, interactive virtual guinea pig that lives in a web page. The user should be able to pet it, touch it, feed it, watch it react, customize its coat, and adjust how chubby it looks.
>
> **This is not a biological simulator, anatomy viewer, or conventional pet-management game.** The priority is the feeling of having a tiny, adorable guinea pig companion on screen.

---

## 1. Product Vision

Cavia should feel like a small, cozy space on the Internet where a guinea pig is always there to interact with. The animal is the main attraction; the interface should stay quiet and unobtrusive.

The experience should combine:

- The approachable pet interactions of a virtual-pet game.
- The tactile, direct manipulation demonstrated by soft-body experiments such as Sndwich Soft Lab and Meat-Mesh.
- The freedom to change the guinea pig's fur appearance and body shape.
- Gentle, autonomous behaviors that make the animal feel present even when the user is not interacting with it.

### Design principles

1. **Cute first:** prioritize appealing proportions, expressive eyes, soft-looking fur, and charming reactions.
2. **Interaction over menus:** the user should spend most of their time looking at and touching the guinea pig, not navigating UI panels.
3. **Natural, not rubbery:** soft-body effects should be subtle. The animal must not look like slime, jelly, or an inflatable toy.
4. **Customization must be real:** coat patterns must affect the surface texture; body fullness must change the torso shape rather than uniformly scaling the entire model.
5. **Lightweight:** support modest computers, including an Intel Core i5 8th-generation machine.
6. **Browser-first:** no Blender, Unity, Unreal Engine, paid 3D editor, account system, or dedicated backend should be required for the initial release.
7. **Modular assets:** the first guinea pig model is replaceable. Do not build the whole application around assumptions that only one GLB model can satisfy.

---

## 2. Development Environment: Local or Cloud?

### Decision: develop locally first

The developer already has:

- Claude Code
- Node.js
- A GitHub repository

That is enough to start this project locally. **Blender is not required.** Blender is a 3D authoring tool, not a prerequisite for using Three.js, loading GLB assets, writing shaders, implementing interactions, running Vite, or deploying a static website.

Recommended local workflow:

```bash
# From the project directory
npm install
npm run dev
```

Open the local Vite URL printed by the terminal. Keep the development server running while Claude Code edits the project; refresh the browser to test changes.

For production:

```bash
npm run build
npm run preview
```

The actual scripts should be defined in `package.json`. Claude must inspect the existing repository before modifying it and preserve any working configuration.

### Why local development is suitable

- Claude Code can edit the repository already on the computer.
- Node.js and Vite handle development and builds.
- Three.js renders the character in the browser using the computer's GPU.
- Models and textures can be stored in the repository and loaded locally.
- Git commits provide rollback points after each working milestone.

### Optional hybrid workflow

Cloud development is optional, not necessary. If useful, Claude Code can work in a supported cloud environment, GitHub can host the source, and GitHub Pages can publish the static site. The browser still performs most real-time rendering and interaction on the user's device; hosting the source on the cloud does not automatically make the 3D scene run faster.

**Recommended setup:** local Claude Code + local Node.js/Vite + existing GitHub repository + GitHub Pages deployment when ready.

---

## 3. Reference Projects and Assets

Study the references for specific techniques. Do not copy code or assets blindly. Verify each repository's current license before reusing its source code, shaders, or assets.

### 3.1 Initial guinea pig model

**Mint — Guinea Pig 3D Model**  
https://mint.gg/free-3d-models/guinea-pig

- Downloadable GLB, approximately 1.9 MB.
- Published as CC0 1.0, including commercial use and modification.
- Approximately 19,648 triangles according to the model page.
- Provides a realistic orange-and-white guinea pig as a starting asset.
- The page also lists a long-haired guinea pig variant.

Use the model as an initial visual asset, not as a finished animated character. Before implementation, inspect the actual downloaded GLB for:

- Mesh and primitive count.
- Material count and texture maps.
- UV coordinates and UV seams.
- Named mesh parts.
- Skeleton / skin weights.
- Morph targets.
- Animation clips.
- Coordinate orientation and scale.

Do not assume that a downloadable GLB includes a rig or animation. If the asset is a static mesh, document the limitation and choose a suitable fallback before promising articulated movement.

### 3.2 Soft-body interaction reference

**Meat-Mesh — Three.js soft-body / Position Based Dynamics demo**  
Repository: https://github.com/jason9075/Meat-Mesh  
Demo: https://jason9075.github.io/Meat-Mesh/

Study:

- Position Based Dynamics (PBD).
- Shape-matching springs.
- Gravity and damping.
- Direct mouse dragging of a mesh.
- Radial falloff around the pointer.
- Stiffness and volume-preservation controls.
- Real-time shape controls such as width, thickness, and bulge.

The repository identifies an MIT license. Preserve applicable license notices if any code is reused.

Adapt its principles carefully: the guinea pig should have only subtle local compression and recovery, not whole-body rubber deformation.

### 3.3 Texture painting reference

**Texture Painter — Three.js 3D texture painting editor**  
Repository: https://github.com/jairoGD/texture-painter

Study:

- Painting directly onto a 3D surface.
- UV coordinate handling.
- Canvas-based texture editing.
- Layer organization and texture export.
- Importing GLB / FBX models.

The reference explains that models require UV coordinates for surface painting. Verify the repository license before reusing its code. It is acceptable to implement a smaller, purpose-built coat editor instead of embedding the complete editor.

### 3.4 Advanced soft-body reference (optional)

**Softbody Cloth Three**  
Repository: https://github.com/akeit0/softbody-cloth-three

Study only as an advanced reference for:

- WebGPU-side soft-body simulation.
- FEM-inspired simulation passes.
- Importing GLB / GLTF visuals.
- Converting visual models into simulated soft bodies.

This must not be a dependency of the first release. WebGPU must not be required. Check the repository's license and browser requirements before reusing anything.

### 3.5 Three.js documentation

- GLTFLoader: https://threejs.org/docs/pages/GLTFLoader.html
- BufferGeometry: https://threejs.org/docs/pages/BufferGeometry.html

Use official documentation as the source of truth for the selected Three.js version.

### 3.6 Interaction inspiration

- Sndwich Soft Lab: https://sndwich.app/login?mode=signup&from=%2Fsoft-lab%3Fplay%3Dsanta
- Guinea Pig Simulator and Guinea Pig Tamagotchi can be used as gameplay/interaction references if their current demos are accessible.

Use these references for inspiration only. Do not copy their artwork, branding, or proprietary assets.

---

## 4. Recommended Technology Stack

| Area | Preferred technology | Purpose |
|---|---|---|
| Language | TypeScript | Maintainable application and simulation code |
| Build tool | Vite | Local dev server and static production build |
| 3D rendering | Three.js / WebGL | Render the guinea pig and environment |
| Model loading | GLTFLoader | Load GLB / GLTF assets |
| Animation | Three.js animation system + custom procedural animation | Idle, blinking, looking, feeding, grooming, and reactions |
| Pointer interaction | Raycaster + Pointer Events | Detect taps, petting, dragging, and touch input |
| Coat customization | CanvasTexture + TextureLoader | Generate and load coat patterns and custom textures |
| Body customization | Morph targets or weighted vertex deformation | Adjust belly, torso width, height, cheeks, and neck |
| Soft-body | Lightweight custom PBD / low-resolution simulation cage | Subtle touch deformation and recovery |
| UI | React + TypeScript, or a lightweight HTML/CSS UI | Optional controls and panels |
| Local persistence | IndexedDB (preferred for uploaded textures) + LocalStorage for small settings | Save coat, body shape, and preferences |
| Hosting | GitHub Pages | Static website deployment |

Do not add a backend, authentication, analytics, or unnecessary dependencies for the first release.

### Rendering fallback

- WebGL is the primary rendering path.
- Do not require WebGPU.
- Keep soft-body physics lightweight and optional.
- If advanced effects are unsupported, the pet should still render and basic interactions should still work.

---

## 5. Character Requirements

The guinea pig is the central focus of the experience.

Desired visual features:

- Rounded, compact guinea pig silhouette.
- Expressive dark eyes.
- Small ears.
- Recognizable nose and mouth.
- Short legs and naturally proportioned feet.
- Soft-looking coat and appealing color variation.
- Correctly recognizable guinea pig proportions, while allowing a cute/stylized treatment.

### Model strategy

1. Start by inspecting the Mint GLB.
2. Establish whether it can support the required deformation and animation.
3. Preserve a clean baseline geometry for resets and customization.
4. Keep model loading behind a replaceable character-asset interface.
5. If the source model is one static mesh with no rig, do not pretend that rotating the whole object is equivalent to articulated animation.
6. For articulated actions, use one of these fallbacks:
   - Source a properly rigged guinea pig GLB with a license suitable for the project.
   - Use modular head / body / limb geometry where the quality is acceptable.
   - Add a lightweight procedural rig or deformation system if the asset topology supports it.
   - Limit the first milestone to subtle whole-body and facial effects until an appropriate rigged asset is available.

Blender is not required to load or use GLB assets. It may be useful to create or repair complex rigs later, but it is not part of the required toolchain.

---

## 6. Interaction and Petting System

Support both mouse and touch input.

### Required interactions

| User action | Desired reaction |
|---|---|
| Pet the head | Gently close eyes; lower or tilt head |
| Stroke the back | Subtle coat movement and relaxed body response |
| Rub the cheeks | Turn head toward the pointer |
| Touch the nose | Sniff / twitch reaction |
| Touch the belly | Gentle local compression and recovery |
| Drag across the fur | Follow the pointer with a subtle local response |
| Offer food | Approach or look toward food, then chew |
| Offer a treat | Curious reaction followed by eating |
| Stop interacting | Return gradually to idle behavior |

### Interaction design requirements

- Use raycasting to identify the touched region.
- Distinguish petting gestures from camera rotation.
- Support click/tap and drag without making controls fight each other.
- Use pointer capture carefully so a petting gesture remains continuous.
- Provide subtle visual or audio feedback where appropriate.
- Do not require the user to open a menu for simple petting interactions.

### Suggested interaction regions

- Head / forehead.
- Left and right cheek.
- Nose.
- Back.
- Sides.
- Belly.

If the model has only one mesh, derive interaction regions from local-space bounding volumes, anatomical masks, or ray-hit position rather than requiring separate mesh objects.

---

## 7. Coat Customizer

Create a dedicated appearance panel. It must change the actual coat on the 3D character, not just recolor the entire material uniformly.

### Required controls

| Property | Options |
|---|---|
| Base color | White, black, brown, orange, cream, grey, and custom colors |
| Pattern | Solid, patches, bicolor, tricolor, Dutch-like markings, spotted |
| Region colors | Independently edit the principal coat regions |
| Fur length | Short / medium / long appearance presets |
| Fur density | Low / medium / high visual density |
| Custom texture | Upload PNG, JPEG, or WebP |
| Randomize | Generate a random but visually coherent coat |
| Reset | Restore the default coat |

### Technical approach

1. Inspect the GLB's UV layout before implementing the editor.
2. If UVs are suitable, create procedural coat patterns in a CanvasTexture using UV-space coordinates.
3. If UVs are poor or absent, test a suitable alternative such as triplanar / object-space projection or source a better model. Do not silently ship broken texture placement.
4. Allow uploaded textures to be previewed and applied to the model.
5. Preserve texture quality while limiting resolution and memory usage.
6. Save texture data locally, preferably in IndexedDB.
7. Keep the original texture and a reset path.

### Fur appearance

The first release should prioritize convincing fur through:

- High-quality base texture.
- Subtle normal / roughness detail where available.
- Directional shading or a lightweight fur shader if useful.
- Optional low-density instanced fur cards for close-up areas only, if performance permits.

Do not implement real-time simulation of thousands of individual hair strands in the first release. Fur length and density can initially be appearance presets rather than physically simulated strands.

---

## 8. Body Customizer

Implement a real-time body-shape editor. The main control is **Body Fullness (0–100%)**.

### Main and secondary controls

| Control | Effect |
|---|---|
| Body Fullness | Overall torso fullness, from slimmer to rounder |
| Belly Fullness | Local belly volume |
| Body Width | Torso width |
| Body Height | Torso thickness / height |
| Cheek Fullness | Roundness of cheeks |
| Neck Fullness | Smooth transition between head and torso |

### Requirements

- Deform the torso rather than scaling the entire character uniformly.
- Preserve the original character identity and silhouette.
- Keep the head, eyes, nose, feet, and small facial details from being unintentionally stretched.
- Blend deformation smoothly around the neck, shoulder, belly, and hindquarters.
- Avoid mesh cracks, self-intersections, pinching, and visibly broken normals.
- Keep a stable baseline geometry and always derive changes from that baseline. Never accumulate deformation frame after frame.
- Ensure the model can be reset to its original shape.
- Save body customization locally.

### Technical approach

Prefer, in order:

1. Authored morph targets if the chosen model provides them.
2. Weighted vertex deformation with region masks and smooth falloff.
3. A replaceable character mesh with dedicated shape keys / morph targets if a more suitable asset becomes available.

Do not use global `Object3D.scale` as the body-fat system. It would enlarge or shrink the head, legs, feet, and every other part together.

### Keep fullness and softness separate

- **Body Fullness** changes the resting body shape.
- **Softness / Elasticity** changes how the body reacts to touch.

A chubby guinea pig should remain a stable, rounded character when untouched. It should not wobble continuously like jelly.

---

## 9. Soft-body Touch Physics

Implement restrained, local physical responses.

### Required properties

- Pointer-driven local deformation.
- Smooth radial influence around the touched point.
- Spring-like recovery to the resting surface.
- Damping to prevent endless wobbling.
- Configurable stiffness.
- Approximate volume preservation.
- Stable resting shape.
- A hard limit on maximum deformation.

### Performance strategy

Do not run an expensive physics solver on every high-resolution render vertex.

Preferred strategy:

- Use a low-resolution simulation cage or sparse control points.
- Map the simulated deformation to the visible mesh using a stable interpolation / skinning method.
- Limit the simulated area to the torso and belly where possible.
- Keep face and feet stable unless a specific facial interaction is being implemented.
- Make the physics quality configurable for weaker devices.

PBD concepts from Meat-Mesh are the primary reference. An advanced FEM / WebGPU approach is optional future work only.

---

## 10. Autonomous Behaviors

The guinea pig must not look frozen when the user is idle.

Implement a lightweight behavior controller with weighted random selection and cooldowns.

### Initial behaviors

- Idle breathing.
- Blinking.
- Sniffing.
- Looking around.
- Grooming.
- Washing its face.
- Adjusting its sitting position.
- Eating.
- Sleeping.
- Waking up.
- Small happy jumps / popcorning.
- Relaxing after petting.

### Behavior requirements

- Use smooth transitions between behavior states.
- Avoid repetitive, mechanical loops.
- Vary idle timing and gaze direction.
- Let recent interactions influence the next behavior.
- Avoid performing an unrelated action while the user is actively petting or feeding the pet.
- Keep animation update cost low.

If the initial model has no rig, implement only reactions the model can support cleanly. Expand articulated movement only after a rigged or modular model is available.

---

## 11. User Interface and Experience

Keep the UI minimal. The guinea pig should occupy most of the visual space.

Suggested sections:

- **Pet:** the main interaction view.
- **Appearance:** coat colors, markings, fur presets, and custom texture upload.
- **Body Shape:** fullness and body-proportion sliders.
- **Interactions:** optional hints for petting, feeding, and touching.
- **Settings:** sound, quality, reset, and accessibility options.

### UI requirements

- Panels should open only when needed and must not permanently cover the pet.
- Use a calm, cozy visual style.
- Show clear feedback when a setting changes.
- Include a random coat button and a reset button.
- Provide a compact layout for smaller browser windows.
- Avoid points, quests, currencies, shops, hunger timers, or pressure to maintain the pet. This is primarily a companion experience, not a management game.

### Persistence

Save locally:

- Coat colors and pattern.
- Uploaded texture (where browser storage permits).
- Fur appearance settings.
- Body shape settings.
- Sound and graphics preferences.

Use IndexedDB for larger binary texture data and LocalStorage for small values. Add a reset-to-default function. No account is required.

---

## 12. Suggested Code Architecture

Keep rendering, character appearance, interaction, animation, physics, and UI separate.

Suggested module boundaries (adapt to the existing repository rather than forcing this exact tree):

```text
src/
  app/
    App.tsx
    appState.ts
  scene/
    createScene.ts
    createCamera.ts
    createLights.ts
    renderLoop.ts
  character/
    loadGuineaPig.ts
    CharacterController.ts
    CharacterAssetAdapter.ts
    CharacterRegions.ts
    CharacterDeformation.ts
    CoatMaterial.ts
    CoatTextureGenerator.ts
    BodyShapeController.ts
  interaction/
    PointerInteraction.ts
    PettingController.ts
    FeedingController.ts
  animation/
    BehaviorController.ts
    IdleBehaviors.ts
    ReactionAnimations.ts
  physics/
    SoftBodyController.ts
    SimulationCage.ts
  storage/
    settingsStore.ts
    textureStore.ts
  ui/
    AppearancePanel.tsx
    BodyShapePanel.tsx
    SettingsPanel.tsx
  assets/
    guinea-pig/
      guinea-pig.glb
      LICENSE.txt
    textures/
  styles/
    ...
```

Do not create unnecessary abstractions before the first vertical slice works. Keep the asset-loading and character-control interfaces replaceable so a better rigged model can be introduced later without rewriting the whole application.

---

## 13. Development Milestones

Implement in small, verifiable builds. Do not attempt every feature in one large change.

### Build 01 — 3D Guinea Pig Foundation

- Inspect the existing repository and current build scripts.
- Add the selected GLB and its license information.
- Load the character in a Three.js scene.
- Set suitable camera, scale, lighting, ground, and background.
- Support orbit / rotate and zoom without making the pet difficult to interact with.
- Add loading and error states.

**Acceptance criteria:** the model loads reliably, looks appealing, can be inspected from different angles, and the production build succeeds.

### Build 02 — Coat Customizer

- Inspect and document the model UV layout.
- Implement base colors and coat patterns.
- Add region color controls where technically possible.
- Add texture upload and preview.
- Add randomize and reset.
- Persist user choices.

**Acceptance criteria:** changing a pattern changes the correct parts of the visible coat; uploaded textures apply correctly; reload preserves the selection.

### Build 03 — Body Customizer

- Implement Body Fullness from 0–100%.
- Add belly, body width, body height, cheek, and neck controls.
- Use morph targets or weighted deformation.
- Prevent facial details and feet from deforming unintentionally.
- Add reset and persistence.

**Acceptance criteria:** the pet visibly changes from slimmer to rounder while remaining recognizable and without mesh artifacts.

### Build 04 — Petting and Touch Reactions

- Implement raycast-based interaction regions.
- Support mouse and touch.
- Add head, cheek, nose, back, and belly reactions.
- Keep camera movement and petting gestures distinct.

**Acceptance criteria:** users can pet and touch the animal without fighting the camera; each region causes a recognizable reaction.

### Build 05 — Soft-body Response

- Implement local belly / torso deformation.
- Add elastic recovery, damping, and stiffness controls internally.
- Use a low-resolution simulation strategy.
- Add quality fallback for weaker devices.

**Acceptance criteria:** the touched area compresses gently and returns to shape without jelly-like wobbling, visible cracks, or severe performance drops.

### Build 06 — Autonomous Behavior

- Add blinking, breathing, sniffing, looking around, grooming, eating, sleeping, waking, and happy jumps.
- Add behavior transitions and cooldowns.
- Respond to user interaction state.

**Acceptance criteria:** the guinea pig has life-like idle variation and does not repeatedly play the same obvious animation loop.

### Build 07 — Polish and Deployment

- Refine lighting, colors, proportions, coat appearance, UI, and interaction feel.
- Optimize models and textures.
- Test browser compatibility and performance.
- Verify GitHub Pages base paths and asset URLs.
- Add deployment workflow if missing.
- Document setup, assets, licensing, architecture, and limitations.

**Acceptance criteria:** the site builds and deploys as a static site, customization persists, and the core experience works on the target computer.

---

## 14. Performance and Browser Requirements

Target hardware includes an Intel Core i5 8th-generation computer. Prioritize stable interaction over expensive realism.

- WebGL must work without WebGPU.
- Use optimized geometry and sensible texture sizes.
- Avoid real-time simulation of thousands of individual fur strands.
- Avoid high-resolution per-vertex physics.
- Use delta time and avoid unnecessary work when the page is inactive.
- Dispose of replaced textures and geometries to prevent GPU memory leaks.
- Limit shadow-map resolution and expensive post-processing.
- Provide a lower-quality mode if frame rate is poor.
- Test mouse and touch input.
- Test both development and production builds.
- Avoid loading remote assets at runtime when they can be bundled locally and legally.

Do not claim a frame-rate target is met without testing it on the actual target device.

---

## 15. Quality, Testing, and Definition of Done

Each milestone must be tested before moving on.

### Functional checks

- [ ] Initial GLB loads without console errors.
- [ ] Model scale, orientation, and materials are correct.
- [ ] Rotate / zoom works.
- [ ] Petting does not unintentionally rotate the camera.
- [ ] Mouse and touch interactions work.
- [ ] Coat presets visibly change the coat.
- [ ] Uploaded texture is validated and previewed.
- [ ] Body Fullness changes the torso, not the entire object.
- [ ] Body deformation can be reset.
- [ ] Touch deformation returns smoothly to rest.
- [ ] Idle behaviors transition smoothly.
- [ ] Settings persist after reload.
- [ ] Reset clears saved customizations.
- [ ] `npm run build` completes successfully.
- [ ] GitHub Pages production paths resolve correctly.

### Visual checks

- [ ] The guinea pig remains recognizably a guinea pig.
- [ ] No obvious stretching of eyes, nose, feet, or ears.
- [ ] Coat patterns do not appear in the wrong UV regions.
- [ ] No visible cracks or severe deformation artifacts.
- [ ] Fur looks soft without overwhelming the frame rate.
- [ ] UI stays secondary to the pet.

### Delivery expectations

- Maintain a working project at every milestone.
- Do not leave non-functional buttons or fake controls.
- Do not claim a feature works unless implemented and tested.
- Record asset origin and license in the repository.
- Keep the README concise and accurate.
- Do not add extra documentation files unless they are genuinely needed; this `PLAN.md` is the implementation plan.

---

## 16. First Task for Claude Code

Before changing files, inspect the current repository and report:

1. Existing framework, folder structure, and scripts.
2. Node.js version and whether the existing project runs locally.
3. Whether the repository already contains 3D assets or a relevant UI.
4. Whether the Mint guinea pig GLB is suitable after inspecting its actual mesh, UVs, materials, and animation data.
5. Any licensing or asset gaps.
6. A small implementation plan for Build 01.

Then implement **Build 01 only**. Do not start the texture editor, body deformation, or soft-body physics until the 3D foundation is working and tested.

### Instruction to Claude

Preserve the existing repository's working conventions. Do not overwrite unrelated files, change the project stack without a reason, or add Blender as a requirement. Prefer local assets and browser-native rendering. Keep all source code, UI text, comments, and project documentation in English.

The end result should feel like interacting with a small, adorable living guinea pig—not operating a 3D modeling application.
