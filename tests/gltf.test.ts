import assert from "node:assert/strict";
import test from "node:test";
import { loadGLTF } from "../src/models/gltf.ts";

function triangleBuffer(): Uint8Array {
  const bytes = new Uint8Array(44);
  new Float32Array(bytes.buffer, 0, 9).set([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  new Uint16Array(bytes.buffer, 36, 3).set([0, 1, 2]);
  return bytes;
}

function documentJson(uri?: string): string {
  return JSON.stringify({
    asset: { version: "2.0" },
    buffers: [{ byteLength: 42, ...(uri ? { uri } : {}) }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    meshes: [{ name: "Triangle", primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    nodes: [{ name: "Parent", translation: [2, 0, 0], children: [1] }, { mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  });
}

function glbFixture(): ArrayBuffer {
  const json = new TextEncoder().encode(documentJson());
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const binary = triangleBuffer();
  const binaryLength = Math.ceil(binary.length / 4) * 4;
  const total = 12 + 8 + jsonLength + 8 + binaryLength;
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(json, 20);
  const binaryHeader = 20 + jsonLength;
  view.setUint32(binaryHeader, binaryLength, true);
  view.setUint32(binaryHeader + 4, 0x004e4942, true);
  bytes.set(binary, binaryHeader + 8);
  return bytes.buffer;
}

test("glTF import keeps node hierarchy and extracts vertex/index data", async () => {
  const encoded = Buffer.from(triangleBuffer()).toString("base64");
  const scene = await loadGLTF(new TextEncoder().encode(documentJson(`data:application/octet-stream;base64,${encoded}`)).buffer);
  const drawables = scene.getMeshTransforms();
  assert.equal(drawables.length, 1);
  assert.equal(drawables[0].mesh.name, "Triangle / Primitive 0");
  assert.equal(drawables[0].worldMatrix[12], 2);
  assert.equal(drawables[0].mesh.geometry.indices.length, 3);
  assert.equal(drawables[0].mesh.geometry.normals.length, 9);
  assert.equal(drawables[0].mesh.geometry.uvs.length, 6);
});

test("GLB import reads the JSON and embedded binary chunks", async () => {
  const scene = await loadGLTF(glbFixture());
  assert.equal(scene.meshes.length, 1);
  assert.equal(scene.meshes[0].geometry.indices.length, 3);
});

test("glTF import preserves material factors and alpha mode", async () => {
  const encoded = Buffer.from(triangleBuffer()).toString("base64");
  const document = JSON.parse(documentJson(`data:application/octet-stream;base64,${encoded}`));
  document.meshes[0].primitives[0].material = 0;
  document.materials = [{
    pbrMetallicRoughness: { baseColorFactor: [0.2, 0.4, 0.6, 0.75], metallicFactor: 0.25, roughnessFactor: 0.6 },
    emissiveFactor: [0.1, 0.2, 0.3],
    alphaMode: "BLEND",
  }];
  const scene = await loadGLTF(new TextEncoder().encode(JSON.stringify(document)).buffer);
  const material = scene.meshes[0].material;
  assert.deepEqual(material.color, [0.2, 0.4, 0.6]);
  assert.equal(material.opacity, 0.75);
  assert.equal(material.metallic, 0.25);
  assert.equal(material.roughness, 0.6);
  assert.deepEqual(material.emissive, [0.1, 0.2, 0.3]);
  assert.equal(material.alphaMode, "blend");
});

test("glTF import rejects unsupported versions and out-of-range indices", async () => {
  await assert.rejects(() => loadGLTF(new TextEncoder().encode(JSON.stringify({ asset: { version: "1.0" } })).buffer), /supports glTF 2.0/);
  const invalidIndices = triangleBuffer();
  new Uint16Array(invalidIndices.buffer, 36, 3).set([0, 1, 3]);
  const encoded = Buffer.from(invalidIndices).toString("base64");
  await assert.rejects(() => loadGLTF(new TextEncoder().encode(documentJson(`data:application/octet-stream;base64,${encoded}`)).buffer), /out-of-range/);
  await assert.rejects(() => loadGLTF(new TextEncoder().encode(JSON.stringify({
    asset: { version: "2.0" },
    extensionsRequired: ["KHR_draco_mesh_compression"],
  })).buffer), /Unsupported required glTF extension/);
});
