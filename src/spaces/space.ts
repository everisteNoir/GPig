import type * as THREE from 'three';
import type { Pen, Spot } from '../behavior/pen';
import type { Sky } from '../scene/sky';

/** What a space is built of, as long as it is on show. */
export interface Scenery {
  objects: THREE.Object3D[];
  /** How much of the grass is drawn, from 0 to 1, where there is any. */
  setGrass?(amount: number): void;
  /** Call every frame, once the camera has moved. `pig` is what the viewer looks at, `all` is where each of them is. */
  update(dt: number, pig: Spot, camera: THREE.Camera, all: readonly Spot[]): void;
}

/** Somewhere for the guinea pig to be. */
export interface Space {
  name: string;
  pen: Pen;
  mood: {
    sky: Sky;
    /** The colour everything fades into, and how far beyond the animal that begins and ends. */
    haze: number;
    fog: [near: number, far: number];
    /** Light from above, light from below, and how strong they are. */
    ambient: [number, number, number];
    sun: [number, number];
    /** Which way the sunlight comes from, if not from the usual side. */
    from?: [number, number, number];
  };
  build(anisotropy: number): Scenery;
}
