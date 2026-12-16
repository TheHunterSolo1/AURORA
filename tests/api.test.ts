import assert from "node:assert/strict";
import test from "node:test";
import { Aurora, Camera, DirectionalLight, Material, Mesh, Renderer, Scene, SceneNode, TextureAsset } from "../src/api/index.ts";

test("public ESM entry exports Aurora and its engine classes", () => {
  assert.equal(typeof Aurora.createRenderer, "function");
  assert.equal(typeof Aurora.createScene, "function");
  assert.equal(typeof Aurora.loadGLTF, "function");
  assert.equal(typeof Camera, "function");
  assert.equal(typeof DirectionalLight, "function");
  assert.equal(typeof Material, "function");
  assert.equal(typeof Mesh, "function");
  assert.equal(typeof Renderer, "function");
  assert.equal(typeof Scene, "function");
  assert.equal(typeof SceneNode, "function");
  assert.equal(typeof TextureAsset, "function");
});

test("public geometry API produces real indexed meshes", () => {
  const mesh = Aurora.createMesh(Aurora.generateGeometry("box", { width: 2, height: 1, depth: 3 }));
  assert.ok(mesh.geometry.positions.length > 0);
  assert.equal(mesh.geometry.indices.length, 36);
  assert.equal(mesh.geometry.normals.length, mesh.geometry.positions.length);
});
