// Where things are on the guinea pig, in model units. It faces +Z with +Y up and
// is made standing: sitting low is a pose (see rig.ts). The model itself is built
// by scripts/build-model.ts, which shares these numbers: run it after a change.

export type Point = readonly [x: number, y: number, z: number];

const mirrored = (x: number, y: number, z: number): readonly [Point, Point] => [
  [x, y, z],
  [-x, y, z],
];

export const LANDMARKS = {
  eyes: mirrored(0.268, 0.331, 0.928),
  aboveEyes: mirrored(0.268, 0.443, 0.905),
  earBases: mirrored(0.42, 0.5, 0.675),
  earCenters: mirrored(0.54, 0.59, 0.675),
  nose: [0, -0.04, 1.338] as Point,
  mouth: [0, -0.15, 1.349] as Point,
  cheeks: mirrored(0.476, -0.05, 0.856),
  frontPaws: mirrored(0.43, -0.9, 0.64),
  hindPaws: mirrored(0.57, -0.9, -1.03),
  groundY: -0.967,
};

/** Joints of one leg on the +X side, from the body down. Mirrored for the other side. */
export const LEG_JOINTS = {
  front: { top: [0.4, -0.42, 0.5] as Point, middle: [0.43, -0.58, 0.39] as Point, paw: [0.43, -0.87, 0.55] as Point },
  hind: { top: [0.46, -0.3, -1.08] as Point, middle: [0.58, -0.54, -0.85] as Point, paw: [0.57, -0.87, -1.22] as Point },
};

/** Half size of the area the eyelid covers around each eye. */
export const EYE_RADIUS: Point = [0.075, 0.078, 0.085];
/** Half size of the painted eyeball. */
export const EYEBALL_RADIUS: Point = [0.052, 0.064, 0.056];

/** Ellipsoids of bare skin on the face, which every coat leaves as they are on the photo texture. */
export const FACE_SKIN: { centre: Point; radii: Point }[] = [
  { centre: [0, 0, 1.338], radii: [0.12, 0.09, 0.11] },
  { centre: [0, -0.16, 1.31], radii: [0.12, 0.05, 0.11] },
];
/** The same for the soles and toes, which are plain pink. */
export const FOOT_SKIN: { centre: Point; radii: Point }[] = [
  ...LANDMARKS.frontPaws.map(([x, y, z]) => ({ centre: [x, y - 0.02, z + 0.04] as Point, radii: [0.19, 0.095, 0.22] as Point })),
  ...LANDMARKS.hindPaws.map(([x, y, z]) => ({ centre: [x, y - 0.02, z - 0.02] as Point, radii: [0.17, 0.095, 0.36] as Point })),
];
