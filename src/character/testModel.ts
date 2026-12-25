import { readFileSync } from 'node:fs';

/** Reads the real model without a browser (tests only). */
export function readTestModel() {
  const file = readFileSync(new URL('../assets/guinea-pig/cavia.glb', import.meta.url));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  const binary = file.subarray(28 + jsonLength);

  const read = (accessor: number) => {
    const { byteOffset, byteLength } = json.bufferViews[json.accessors[accessor].bufferView];
    return new Uint8Array(binary.subarray(byteOffset, byteOffset + byteLength)).slice().buffer;
  };
  const { attributes, indices } = json.meshes[0].primitives[0];
  return {
    positions: new Float32Array(read(attributes.POSITION)),
    index: new Uint16Array(read(indices)),
    bones: new Uint8Array(read(attributes.JOINTS_0)),
    weights: new Float32Array(read(attributes.WEIGHTS_0)),
  };
}
