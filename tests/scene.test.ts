import assert from "node:assert/strict";
import test from "node:test";
import { composeTransform, normalMatrix } from "../src/core/math.ts";
import { Scene } from "../src/core/scene.ts";
import { createBox } from "../src/geometry/geometry.ts";
import { Material, Mesh, SceneNode } from "../src/materials/material.ts";
import { TextureAsset } from "../src/textures/texture.ts";

test("scene hierarchy composes parent and mesh transforms", () => {
  const scene = new Scene();
  const parent = new SceneNode();
  parent.transform.set(composeTransform([2, 0, 0]));
  const mesh = new Mesh(createBox());
  mesh.modelMatrix.set(composeTransform([0, 3, 0]));
  parent.add(mesh);
  scene.add(parent);

  const [drawable] = scene.getMeshTransforms();
  assert.equal(drawable.mesh, mesh);
  assert.equal(drawable.worldMatrix[12], 2);
  assert.equal(drawable.worldMatrix[13], 3);
  assert.throws(() => mesh.add(parent), /cycles/);
});

test("mesh geometry updates validate and advance the resource revision", () => {
  const mesh = new Mesh(createBox());
  const previousRevision = mesh.geometryRevision;
  mesh.updateGeometry({ positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] });
  assert.equal(mesh.geometryRevision, previousRevision + 1);
  assert.equal(mesh.geometry.normals.length, 9);
  assert.throws(() => mesh.updateGeometry({ positions: [0, 0, 0], indices: [0, 1, 2] }), /out-of-range/);
});

test("normal matrix is inverse-transpose for non-uniform scale", () => {
  const result = normalMatrix(composeTransform([0, 0, 0], [0, 0, 0, 1], [2, 1, 0.5]));
  assert.equal(result[0], 0.5);
  assert.equal(result[5], 1);
  assert.equal(result[10], 2);
  assert.throws(() => normalMatrix(composeTransform([0, 0, 0], [0, 0, 0, 1], [1, 0, 1])), /singular/);
});

test("material keeps factors and validates colors", () => {
  const material = new Material({ baseColor: [0.2, 0.4, 0.6, 0.5], metallic: 0.3, roughness: 0.7 });
  assert.deepEqual(material.color, [0.2, 0.4, 0.6]);
  assert.equal(material.opacity, 0.5);
  assert.equal(material.metallic, 0.3);
  assert.equal(material.roughness, 0.7);
  assert.throws(() => new Material({ baseColor: "#xyz" }), /Invalid baseColor/);
});

test("texture assets preserve validated sampler configuration", () => {
  const texture = new TextureAsset({ width: 4, height: 2 } as ImageBitmap, {
    minFilter: "nearest",
    mipmapFilter: "nearest",
    wrapS: "mirror-repeat",
  });
  assert.equal(texture.sampler.minFilter, "nearest");
  assert.equal(texture.sampler.mipmapFilter, "nearest");
  assert.equal(texture.sampler.wrapS, "mirror-repeat");
  assert.throws(() => new TextureAsset({ width: 4, height: 2 } as ImageBitmap, { wrapT: "invalid" as never }), /sampler/);
});
