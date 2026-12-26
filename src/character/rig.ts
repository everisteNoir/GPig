import * as THREE from 'three';
import { shapePoint, type BodyShape } from './bodyShape';
import { JAW_HINGE, LANDMARKS, LEG_JOINTS, TONGUE_ROOT, type Point } from './guineaPigConfig';
import { smoothstep } from './math';

export const BONE_NAMES = [
  'root', 'hips', 'chest', 'head', 'earLeft', 'earRight', 'nose', 'jaw',
  'frontUpperLeft', 'frontLowerLeft', 'frontPawLeft',
  'frontUpperRight', 'frontLowerRight', 'frontPawRight',
  'hindUpperLeft', 'hindLowerLeft', 'hindPawLeft',
  'hindUpperRight', 'hindLowerRight', 'hindPawRight',
  'tongue',
] as const;

export type BoneName = (typeof BONE_NAMES)[number];

// "Left" is the +X side, the animal's own left. Pair: paws that step together.
const LEGS = (['front', 'hind'] as const).flatMap((end) =>
  (['Left', 'Right'] as const).map((side) => ({
    end,
    side,
    upper: `${end}Upper${side}` as BoneName,
    lower: `${end}Lower${side}` as BoneName,
    paw: `${end}Paw${side}` as BoneName,
    pair: (end === 'front') === (side === 'Left') ? 1 : -1,
  })),
);

const PIVOTS = {
  root: [0, LANDMARKS.groundY, 0],
  hips: [0, -0.2, -0.6],
  // Low and towards the back, so that lifting it stands the animal on its hind legs.
  chest: [0, -0.35, -0.35],
  head: [0, 0, 0.42],
  earLeft: LANDMARKS.earBases[0],
  earRight: LANDMARKS.earBases[1],
  nose: LANDMARKS.nose,
  jaw: JAW_HINGE,
  tongue: TONGUE_ROOT,
} as Partial<Record<BoneName, Point>> as Record<BoneName, Point>;
for (const leg of LEGS) {
  const x = leg.side === 'Left' ? 1 : -1;
  const joints = LEG_JOINTS[leg.end];
  for (const [bone, [jx, jy, jz]] of [[leg.upper, joints.top], [leg.lower, joints.middle], [leg.paw, joints.paw]] as const) {
    PIVOTS[bone] = [jx * x, jy, jz];
  }
}

// The leg bones hang from the root: they are placed afresh in every pose. Only the upper ones,
// which carry the flesh of the shoulder and haunch, stay with the body.
const PARENTS = Object.fromEntries(BONE_NAMES.map((name) => [name, 'root'])) as Record<BoneName, BoneName | null>;
Object.assign(PARENTS, { root: null, chest: 'hips', head: 'chest', earLeft: 'head', earRight: 'head', nose: 'head', jaw: 'head', tongue: 'jaw' });
for (const leg of LEGS) PARENTS[leg.upper] = leg.end === 'front' ? 'chest' : 'hips';

/** How far down the lower leg it comes out of the body. */
const EXIT = 0.45;
/** Where that is on the +X side. */
export function legExit(end: 'front' | 'hind'): Point {
  const { middle, paw } = LEG_JOINTS[end];
  return middle.map((from, i) => from + (paw[i] - from) * EXIT) as unknown as Point;
}

/**
 * Moves the bones to the pivots of `shape`. Bones rest without rotation, so each
 * inverse bind matrix is just the opposite of its pivot, in the mesh's own space.
 */
export function fitSkeleton(bones: Record<BoneName, THREE.Bone>, skeleton: THREE.Skeleton, shape: BodyShape): void {
  for (const name of BONE_NAMES) {
    const parent = PARENTS[name];
    const pivot = new THREE.Vector3(...shapePoint(PIVOTS[name], shape));
    skeleton.boneInverses[BONE_NAMES.indexOf(name)].makeTranslation(-pivot.x, -pivot.y, -pivot.z);
    bones[name].position.copy(pivot);
    if (parent) bones[name].position.sub(new THREE.Vector3(...shapePoint(PIVOTS[parent], shape)));
    bones[name].userData.pivot = pivot;
    bones[name].userData.rest = bones[name].position.clone();
  }
}

export function createSkeleton(shape: BodyShape) {
  const bones = Object.fromEntries(BONE_NAMES.map((name) => [name, new THREE.Bone()])) as Record<BoneName, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const parent = PARENTS[name];
    bones[name].name = name;
    if (parent) bones[parent].add(bones[name]);
  }
  const skeleton = new THREE.Skeleton(
    BONE_NAMES.map((name) => bones[name]),
    BONE_NAMES.map(() => new THREE.Matrix4()),
  );
  fitSkeleton(bones, skeleton, shape);
  return { bones, skeleton };
}

/** Test motions. All values are 0 at rest; angles are in radians. */
export interface Pose {
  breath: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  earLeft: number;
  earRight: number;
  pawLift: number;
  pawLiftRight: number;
  /** Rolls the body while the paws stay planted. */
  wiggle: number;
  /** A twitch of the nose, from -1 to 1. */
  nose: number;
  /** Chewing, from -1 to 1. */
  chew: number;
  /** Opens the mouth, up to 1 for a yawn. */
  gape: number;
  /** Puts the tongue out, from 0 to 1. */
  tongue: number;
  /** Height of a jump. */
  hop: number;
  /** Turns the whole animal on the spot. */
  turn: number;
  /** Lifts the front, in radians. Beyond 0.3 it sits back on its haunches to come up straight. */
  rear: number;
  /** Reaches forward with the front half, from 0 to 1. */
  stretch: number;
  /** Flattens the body; negative makes it taller. */
  squash: number;
  /** The walking step, as a sine and cosine so that it can fade in and out. */
  gaitSin: number;
  gaitCos: number;
  /** Brings the left hind paw up to the flank, from 0 to 1. */
  scratch: number;
  /** Rises onto its legs: 0 sits low, 1 stands tall, below 0 lies flat. */
  stand: number;
  /** Draws the whole body out long and slim, as it is when walking or running; 0 is gathered up. */
  long: number;
  /** One bound of a run, as a sine and cosine so that it can fade in and out. */
  boundSin: number;
  boundCos: number;
  /** Curves the body sideways into a turn, in radians. */
  bend: number;
  /** Tips the body nose up over its feet, in radians; negative is nose down. */
  pitch: number;
  /** 1 in the middle of a jump: the feet go with the body, front ones reaching out and hind ones trailing. */
  fly: number;
  /** Lies flat out with its hind legs kicked back, soles up: 1 leaning to its left, -1 to its right. */
  flop: number;
  /** Turns the whole animal over backwards about its middle, in radians. */
  flip: number;
}

export const REST_POSE: Pose = {
  breath: 0, headYaw: 0, headPitch: 0, headRoll: 0, earLeft: 0, earRight: 0, pawLift: 0, wiggle: 0, nose: 0,
  pawLiftRight: 0, chew: 0, gape: 0, tongue: 0, hop: 0, turn: 0, rear: 0, stretch: 0, squash: 0, gaitSin: 0, gaitCos: 0, scratch: 0, stand: 0, long: 0,
  boundSin: 0, boundCos: 0, bend: 0, pitch: 0, fly: 0, flop: 0, flip: 0,
};

/** The mesh is made standing. At rest the body sits this far lower, over folded legs. */
export const SIT_DEPTH = 0.2;
export const STAND_RISE = 0.26;

/** How far the body has settled onto the floor: 1 at rest, 0 once it is up on its legs. */
export const settled = (pose: Pose) => Math.min(1.2, Math.max(0, 1 - 2 * pose.stand));

/** How far a paw swings forward and back from the middle of a full step. */
export const STRIDE = 0.17;
/** From the ankle to the tip of the toes. */
const FOOT_LENGTH = { front: 0.22, hind: 0.38 };

/**
 * A guinea pig does not trot when it runs, it bounds: both hind feet push off
 * together, it flies out long, lands on its front feet and gathers up again.
 * The timing is read off slow-motion film.
 */
export const BOUNDING = {
  // When a paw lands and for how much of the bound it stays down; `back` is how far behind its usual place it works.
  front: { lands: 0.68, stance: 0.36, back: 0, apart: 0.035, heel: 0.4, fold: 0.9, trail: 0, lift: 0.12 },
  hind: { lands: 0.01, stance: 0.56, back: 0.38, apart: 0.012, heel: 1, fold: 1.2, trail: 0.6, lift: 0.26 },
};
/** How far one bound carries the animal. */
export const BOUND_LENGTH = 1.6;

/** Where the toes are `t` of the way through a bound counted from their landing, and how far the foot tips onto them. */
function boundingPaw(t: number, { stance, back, heel, fold, trail, lift }: (typeof BOUNDING)['front']) {
  // On the floor it stays put while the body passes over it.
  const reach = (BOUND_LENGTH * stance) / 2;
  if (t < stance) return { z: reach - BOUND_LENGTH * t - back, y: 0, tilt: heel * smoothstep(stance * 0.45, stance, t) };
  const s = (t - stance) / (1 - stance);
  // Leaves the floor and meets it again already moving back with it, so nothing jerks.
  const speed = -BOUND_LENGTH * (1 - stance);
  return {
    // A trailing foot is stretched out behind soon after it pushed off.
    z: reach * (6 * s ** 2 - 4 * s ** 3 - 1) + speed * s * (2 * s - 1) * (s - 1) - trail * Math.sin(Math.PI * s * (1.6 - 0.6 * s)) ** 2 - back,
    y: lift * Math.sin(Math.PI * s),
    tilt: (heel + fold * smoothstep(0, 0.35, s)) * (1 - smoothstep(0.4, 0.9, s)),
  };
}

/** Where the feet are in the middle of a jump, measured from where the body would carry them, and how far they tip. */
const AIRBORNE = {
  front: { x: -0.05, y: 0.16, z: 0.34, tilt: 0.5 },
  hind: { x: -0.12, y: 0.3, z: -0.8, tilt: 1.9 },
};

/** Sitting up on its haunches: how far the hips tip back and move, and how the head and front paws make up for it. */
const UPRIGHT = { hips: 0.75, up: 0.16, along: -0.32, head: 0.8, paws: { y: 0.05, z: -0.12, tilt: 0.9 } };

/** How far the jaw drops in a yawn. */
const GAPE = 0.8;

const MIDDLE = 0.85;

const between = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Bends a two-part leg so that it reaches from `top` to where the paw should be. */
function solveLeg(bones: Record<BoneName, THREE.Bone>, leg: (typeof LEGS)[number], top: THREE.Vector3, target: THREE.Vector3): void {
  const [upper, lower, paw] = [bones[leg.upper], bones[leg.lower], bones[leg.paw]];
  const [restTop, restMiddle, restPaw] = [upper, lower, paw].map((bone) => bone.userData.pivot as THREE.Vector3);
  const [first, second] = [restTop.distanceTo(restMiddle), restMiddle.distanceTo(restPaw)];
  const along = target.clone().sub(top);
  const most = first + second;
  let far = along.length();
  // The hip gives a little when the paw is far off.
  const give = leg.end === 'hind' ? 0.25 * smoothstep(0.8 * most, 1.4 * most, far) : 0;
  top.addScaledVector(along, give / far);
  far -= give;
  // The last bit of the way takes ever longer: a knee or elbow that is pulled quite straight would snap.
  const easy = leg.end === 'hind' ? 0.8 : 0.88;
  if (far > easy * most) far = most * (0.98 - (0.98 - easy) * Math.exp((easy - far / most) / (0.98 - easy)));
  const reach = THREE.MathUtils.clamp(far, Math.abs(first - second) + 0.001, most - 0.001);
  along.normalize();
  // How far along the line to the paw the middle joint sits, and how far off it.
  const near = (first * first - second * second + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, first * first - near * near));
  // It bends the way it did to begin with: elbows back, knees forward.
  const bend = restMiddle.clone().sub(restTop);
  bend.addScaledVector(along, -bend.dot(along)).normalize();
  const middle = top.clone().addScaledVector(along, near).addScaledVector(bend, off);
  const end = top.clone().addScaledVector(along, reach);

  lower.position.copy(middle);
  lower.quaternion.setFromUnitVectors(between.copy(restPaw).sub(restMiddle).normalize(), end.clone().sub(middle).normalize());
  paw.position.copy(end);
}

/**
 * Lets the flesh at the top of a leg follow when the leg reaches out, front ones forward and
 * hind ones back, so that the body runs on into the leg instead of rounding off above it.
 */
function followLeg(bones: Record<BoneName, THREE.Bone>, leg: (typeof LEGS)[number], body: THREE.Matrix4): void {
  const [upper, lower, paw] = [bones[leg.upper], bones[leg.lower], bones[leg.paw]];
  const [top, middle, foot] = [upper, lower, paw].map((bone) => bone.userData.pivot as THREE.Vector3);
  const carrier = bones[leg.end === 'front' ? 'chest' : 'hips'].userData.pivot as THREE.Vector3;
  const exit = middle.clone().lerp(foot, EXIT);
  // Where the leg comes out now, seen from the body.
  const moved = exit.clone().sub(middle).applyQuaternion(lower.quaternion).add(lower.position).applyMatrix4(body.clone().invert()).add(carrier).sub(exit);
  const follow = smoothstep(0, 0.22, leg.end === 'front' ? moved.z : -moved.z);
  // Thinner towards the leg.
  upper.scale.setScalar(1 - 0.25 * follow);
  upper.position.copy(top).sub(exit).multiply(upper.scale).add(exit).addScaledVector(moved, follow).sub(carrier);
}

export function applyPose(bones: Record<BoneName, THREE.Bone>, pose: Pose): void {
  // Everything is measured from the resting place, which depends on the body's shape.
  for (const name of BONE_NAMES) {
    bones[name].position.copy(bones[name].userData.rest as THREE.Vector3);
    bones[name].rotation.set(0, 0, 0);
    bones[name].scale.set(1, 1, 1);
  }

  const swell = 1 + pose.breath * 0.025;
  // A resting guinea pig spreads out; a moving one is long and slim.
  const loaf = settled(pose);
  const running = Math.hypot(pose.boundSin, pose.boundCos);
  const bound = Math.atan2(pose.boundSin, pose.boundCos) / (Math.PI * 2);
  /** Rises to 1 at one moment of the bound and falls to -1 half a bound later. */
  const at = (moment: number) => running * Math.cos((bound - moment) * Math.PI * 2);
  // Flung out long and thin as it leaves the floor, and gathered into a ball as the hind feet come through.
  const spread = at(0.6);
  const arch = 0.06 * running - 0.2 * spread;
  // Chest up as the hind feet push, rump up as the front feet land.
  const pitch = 0.3 * at(0.9) - pose.pitch;
  // Upright, its weight has to come over its hind feet, and its back stays round.
  const upright = smoothstep(0.3, 1, pose.rear);
  const slim = 0.07 * pose.long + 0.04 * running + 0.11 * spread;
  const [wide, tall] = [1 + 0.05 * loaf - slim, 1 - slim];
  const { hips, chest, head, nose, jaw, tongue, root } = bones;
  hips.scale.set(wide, tall, 1);
  hips.position.y += pose.stand * (pose.stand > 0 ? STAND_RISE : 0.08) - SIT_DEPTH;
  hips.position.y += 0.1 * running + 0.15 * at(0.6) + arch * 0.4 + 0.6 * Math.max(0, -pose.pitch);
  hips.position.z -= pose.stretch * 0.1 + pose.long * 0.2 + spread * 0.1;
  hips.position.y += UPRIGHT.up * upright;
  hips.position.z += UPRIGHT.along * upright;
  hips.rotation.set(pitch - arch - UPRIGHT.hips * upright, 0, pose.wiggle - pose.bend * 0.25 - pose.flop * 0.14);
  chest.scale.set(swell, swell, 1);
  // The shoulders roll less than the hips, and the head stays level.
  chest.rotation.set(2 * arch - pose.rear + UPRIGHT.hips * upright, pose.bend, pose.flop * 0.08);
  chest.position.z += pose.stretch * 0.28 + pose.long * 0.44 + spread * 0.36;
  chest.position.y -= pose.stretch * 0.04;
  head.scale.set(1 / swell / wide, 1 / swell / tall, 1);
  head.position.z += pose.long * 0.08 + spread * 0.05;
  // It looks where it is going, whatever its back is doing.
  head.rotation.set(pose.headPitch - 0.8 * (pitch + arch) + UPRIGHT.head * upright, pose.headYaw + 0.6 * pose.bend, pose.headRoll + pose.flop * 0.12);
  bones.earLeft.rotation.z = -pose.earLeft;
  bones.earRight.rotation.z = pose.earRight;
  // The nose is drawn up, and the lips in at the sides, as the mouth opens.
  nose.position.y += pose.nose * 0.012 + pose.gape * 0.03;
  nose.scale.set(1 + pose.nose * 0.06, 1 - pose.nose * 0.06, 1);
  jaw.position.y -= Math.max(0, pose.chew) * 0.024;
  jaw.position.x += pose.chew * 0.016;
  jaw.rotation.x = pose.gape * GAPE;
  jaw.scale.x = 1 - 0.2 * pose.gape;
  tongue.scale.z = 1 + 0.75 * pose.tongue;
  tongue.rotation.x = 0.12 * pose.tongue;

  // Over backwards about a point this high above the floor.
  const over = MIDDLE * Math.sin(pose.flip);
  root.position.y += pose.hop + MIDDLE * (1 - Math.cos(pose.flip));
  root.position.x += Math.sin(pose.turn) * over;
  root.position.z += Math.cos(pose.turn) * over;
  root.rotation.set(-pose.flip, pose.turn, 0, 'YXZ');
  root.scale.set(1 + pose.squash * 0.05, 1 - pose.squash * 0.09, 1 + pose.squash * 0.04);

  const walking = Math.hypot(pose.gaitSin, pose.gaitCos);
  // The legs, in the root's space: each joins the body at the top and reaches for its paw.
  hips.updateMatrix();
  chest.updateMatrix();
  const carriers = { front: chest, hind: hips };
  const matrices = { front: hips.matrix.clone().multiply(chest.matrix), hind: hips.matrix };
  const origin = root.userData.pivot as THREE.Vector3;
  for (const leg of LEGS) {
    const carrier = carriers[leg.end].userData.pivot as THREE.Vector3;
    const onBody = (bone: THREE.Bone) => (bone.userData.pivot as THREE.Vector3).clone().sub(carrier).applyMatrix4(matrices[leg.end]);
    const target = (bones[leg.paw].userData.pivot as THREE.Vector3).clone().sub(origin);
    const swing = leg.pair * pose.gaitSin;
    const raised = leg.end === 'front' ? (leg.side === 'Left' ? pose.pawLift : pose.pawLiftRight) : 0;
    const scratch = leg.end === 'hind' && leg.side === 'Left' ? pose.scratch : 0;
    const flat = Math.abs(pose.flop);
    const flopped = leg.end === 'hind' ? flat : 0;
    // The paws are tucked in under a resting body, and spread with a long one.
    target.x -= Math.sign(target.x) * loaf * 0.05;
    target.z += leg.end === 'front' ? pose.long * 0.24 - loaf * 0.1 : pose.long * -0.42;
    target.x += scratch * 0.3 - (leg.end === 'hind' ? pose.flop * 0.12 : 0);
    // Lying flat out, the front paws are stretched forward and the hind ones back.
    target.z += leg.end === 'front' ? flat * 0.25 : flat * -0.8;
    target.y += Math.max(0, leg.pair * pose.gaitCos) * 0.11 + raised * 0.1 + scratch * 0.3;
    // A walking foot lies flat until the end of its step. Then the heel comes up and the toes stay down.
    const behind = walking > 0 ? smoothstep(0.5, 1, -swing / walking) : 0;
    let tilt = walking * ((leg.end === 'hind' ? 0.75 : 0.45) * behind + 0.3 * Math.max(0, (leg.pair * pose.gaitCos) / (walking || 1))) - raised * 0.45 - scratch * 0.6 + flopped * 2.85;
    target.z += swing * STRIDE + raised * 0.06 + scratch * 0.32 + walking * (1 - Math.cos(tilt)) * FOOT_LENGTH[leg.end];
    if (running > 0) {
      // The two feet of a pair land just after one another.
      const { lands, apart } = BOUNDING[leg.end];
      const step = boundingPaw(THREE.MathUtils.euclideanModulo(bound - lands + (leg.side === 'Left' ? apart : -apart), 1), BOUNDING[leg.end]);
      tilt += running * step.tilt;
      target.y += running * step.y;
      target.z += running * step.z + (1 - Math.cos(tilt)) * FOOT_LENGTH[leg.end];
    }
    target.y += Math.max(0, Math.sin(tilt)) * FOOT_LENGTH[leg.end];
    // The front feet go with the chest into a turn.
    if (leg.end === 'front') target.sub(chest.position).applyAxisAngle(UP, pose.bend).add(chest.position);
    // Rearing lifts the front paws off the floor with the chest, and so does tipping up to jump.
    const lifted = leg.end === 'front' ? Math.max(smoothstep(0, 0.2, pose.rear), smoothstep(0.05, 0.25, pose.pitch)) : 0;
    if (lifted > 0) target.lerp(onBody(bones[leg.paw]), lifted);
    if (leg.end === 'front') {
      // Upright, they hang folded in front of its chest.
      target.y += UPRIGHT.paws.y * upright;
      target.z += UPRIGHT.paws.z * upright;
      tilt += UPRIGHT.paws.tilt * upright;
    }
    if (pose.fly > 0) {
      const { x, y, z } = AIRBORNE[leg.end];
      target.lerp(onBody(bones[leg.paw]).add(between.set(Math.sign(target.x) * x, y, z)), pose.fly);
      tilt += (AIRBORNE[leg.end].tilt - tilt) * pose.fly;
    }
    solveLeg(bones, leg, onBody(bones[leg.upper]), target);
    followLeg(bones, leg, matrices[leg.end]);
    bones[leg.paw].rotation.x = tilt;
  }
}
