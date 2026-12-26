import * as THREE from 'three';
import type { Meal } from './behavior';
import type { Spot } from './pen';

/** A leaf of romaine: a pale rib with a crinkled blade, its tip at the origin. */
function lettuce() {
  const blade = new THREE.PlaneGeometry(0.5, 0.85, 14, 18).rotateX(Math.PI / 2).translate(0, 0, 0.425);
  const position = blade.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const [pale, green, colour] = [new THREE.Color(0xeef3cf), new THREE.Color(0x5f9f35), new THREE.Color()];
  for (let v = 0; v < position.count; v++) {
    const [x, z] = [position.getX(v), position.getZ(v)];
    const [out, up] = [Math.abs(x) / 0.25, z / 0.85];
    const wide = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.72 * (1 - up)));
    // Cupped, with a frill along the edge.
    position.setXYZ(v, x * wide, 0.1 * out * out + 0.035 * out * Math.sin(z * 42 + Math.sign(x)) - 0.12 * Math.sin(Math.PI * up), z);
    colour.copy(green).lerp(pale, Math.min(1, Math.max(0, 1.15 - out * 2.6) + 0.75 * up * up));
    colours.set([colour.r, colour.g, colour.b], v * 3);
  }
  blade.computeVertexNormals();
  blade.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const leaf = new THREE.Mesh(blade, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  const object = new THREE.Group().add(leaf);
  object.rotation.set(-0.15, 0.4, 0.2);
  return { object, bite: (left: number) => leaf.scale.set(0.6 + 0.4 * left, 1, left) };
}

/** A stalk hanging out of the side of its mouth, which gets shorter as it chews. */
function stalk(color: number) {
  const object = new THREE.Group();
  for (const [turn, droop, length] of [[0.9, 0.35, 0.62], [-0.6, 0.2, 0.5]]) {
    const one = new THREE.Mesh(new THREE.ConeGeometry(0.014, length, 4).translate(0, length / 2, 0).rotateX(Math.PI / 2), paint(color, 0.9));
    one.rotation.set(droop, turn, 0);
    object.add(one);
  }
  return { object, bite: (left: number) => object.scale.setScalar(0.15 + 0.85 * left) };
}

/** A tuft of grass that springs up out of the floor and gets shorter as it is eaten. */
function createTuft(scene: THREE.Scene) {
  const [points, colours, index]: number[][] = [[], [], []];
  const [root, tip, colour] = [new THREE.Color(0x4a7a2c), new THREE.Color(0xa9d162), new THREE.Color()];
  const BLADES = 34;
  const ROWS = 5;
  for (let i = 0; i < BLADES; i++) {
    // Close together at the root, fanning out, no two of the same length.
    const [turn, out] = [i * 2.4, 0.19 * Math.sqrt((i + 0.5) / BLADES)];
    const tall = 0.62 + 0.3 * Math.abs(Math.sin(i * 7.7)) - 0.9 * out;
    const lean = 0.1 + 1.1 * out + 0.08 * Math.sin(i * 3.1);
    const first = points.length / 3;
    for (let row = 0; row <= ROWS; row++) {
      const t = row / ROWS;
      const along = out + lean * t * t;
      const half = 0.024 * (1 - t ** 1.6);
      for (const side of [-1, 1]) {
        points.push(Math.sin(turn) * along + Math.cos(turn) * half * side, tall * (t - 0.12 * t * t), Math.cos(turn) * along - Math.sin(turn) * half * side);
        colour.copy(root).lerp(tip, 0.15 + 0.85 * t * (0.8 + 0.2 * Math.sin(i * 5.3)));
        colours.push(colour.r, colour.g, colour.b);
      }
      const v = first + row * 2;
      // Both ways round, as the back of a blade is lit like its front.
      if (row < ROWS) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 1, v, v + 2, v + 3, v + 1);
    }
  }
  const geometry = new THREE.BufferGeometry().setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  // Lit from above, like the ground it stands on.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  scene.add(mesh);
  let [height, speed] = [0, 0];

  return (dt: number, tuft?: Spot & { left: number }) => {
    if (tuft) mesh.position.set(tuft.x, tuft.y ?? 0, tuft.z);
    // It pops up on a spring, and shudders at every bite. What is left over sinks back in.
    const steps = Math.ceil(dt * 240);
    for (let i = 0; i < steps; i++) {
      speed += (260 * ((tuft ? 0.08 + 0.92 * tuft.left : 0) * (tuft && tuft.left <= 0.001 ? 0 : 1) - height) - 11 * speed) * (dt / steps);
      height = Math.max(0, height + speed * (dt / steps));
    }
    mesh.visible = height > 0.01;
    mesh.scale.set(0.75 + 0.25 * Math.min(1, height), height, 0.75 + 0.25 * Math.min(1, height));
    mesh.rotation.z = 0.02 * Math.max(-6, Math.min(6, speed));
  };
}

const paint = (color: number, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });

/** A carrot with its tip at the origin and its leaves towards +Z. */
function carrot() {
  const outline = [[0, 0], [0.03, 0.008], [0.045, 0.07], [0.07, 0.3], [0.08, 0.44], [0.06, 0.49], [0, 0.5]];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(outline.map(([r, z]) => new THREE.Vector2(r, z)), 20).rotateX(Math.PI / 2),
    paint(0xe8771f),
  );
  const leaf = new THREE.ConeGeometry(0.022, 0.22, 6).translate(0, 0.11, 0).rotateX(Math.PI / 2);
  const green = paint(0x5f9a3a, 0.85);
  const leaves = new THREE.Group();
  for (const [x, y] of [[-0.45, 0.1], [0, -0.4], [0.4, 0.15]]) {
    const one = new THREE.Mesh(leaf, green);
    one.rotation.set(y, x, 0);
    leaves.add(one);
  }
  const object = new THREE.Group().add(body, leaves);
  object.rotation.set(0.12, 0.55, 0);
  return {
    object,
    /** `left` is how much is still to eat, from 0 to 1. */
    bite(left: number) {
      // Eaten from the tip: the carrot gets shorter and the leaves come closer.
      body.scale.z = left;
      leaves.position.z = 0.5 * left;
    },
  };
}

function strawberry() {
  const outline = [[0, -0.1], [0.035, -0.085], [0.075, -0.03], [0.09, 0.03], [0.07, 0.075], [0, 0.085]];
  const points = outline.map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(points, 20), paint(0xd8263a, 0.45));

  const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.007, 6, 4), paint(0xf2d272, 0.5), 24);
  const seed = new THREE.Object3D();
  for (let i = 0; i < seeds.count; i++) {
    // Spread along the outline and around it.
    const along = 1 + ((i * 7) % 24) / 8;
    const [from, to] = [points[Math.floor(along)], points[Math.floor(along) + 1]];
    const spot = from.clone().lerp(to, along % 1);
    seed.position.set(Math.cos(i * 2.4) * spot.x, spot.y, Math.sin(i * 2.4) * spot.x);
    seed.updateMatrix();
    seeds.setMatrixAt(i, seed.matrix);
  }

  const leaf = new THREE.ConeGeometry(0.028, 0.09, 4).translate(0, 0.045, 0).rotateZ(-1.35).scale(1, 0.5, 1);
  const green = paint(0x4f8c34, 0.85);
  const object = new THREE.Group().add(body, seeds);
  for (let i = 0; i < 6; i++) {
    const one = new THREE.Mesh(leaf, green);
    one.position.y = 0.08;
    one.rotation.y = (i / 6) * Math.PI * 2;
    object.add(one);
  }
  return {
    object,
    bite(left: number) {
      const size = 0.35 + 0.65 * left;
      object.scale.setScalar(size);
      object.position.z = 0.085 * size;
    },
  };
}

/** Draws the food being offered, held out at the guinea pig's mouth. */
export function createFood(scene: THREE.Scene) {
  const foods: Record<Meal['kind'], ReturnType<typeof carrot>> = {
    carrot: carrot(), strawberry: strawberry(), lettuce: lettuce(), grass: stalk(0x7da548), hay: stalk(0xdcc06c),
  };
  // Sits at the mouth and faces the way the animal does; the food is laid out inside it.
  const hand = new THREE.Group();
  scene.add(hand);
  for (const { object } of Object.values(foods)) {
    object.visible = false;
    object.traverse((part) => (part.castShadow = true));
    hand.add(object);
  }

  const showTuft = createTuft(scene);
  return (dt: number, meal: Meal | null, mouth: THREE.Vector3, heading: number) => {
    showTuft(dt, meal?.tuft);
    for (const [kind, food] of Object.entries(foods)) {
      food.object.visible = meal?.kind === kind && meal.left > 0.001;
      if (food.object.visible && meal) food.bite(meal.left);
    }
    if (!meal) return;
    hand.rotation.y = heading;
    // It is brought in from in front.
    const away = 1 - meal.reach;
    if (meal.at) hand.position.set(meal.at.x, 0.8, meal.at.z).lerp(mouth, meal.reach);
    else hand.position.set(0.2 * away, 0.15 * away, 0.6 * away).applyEuler(hand.rotation).add(mouth);
  };
}
