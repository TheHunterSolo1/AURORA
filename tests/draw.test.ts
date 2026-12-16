import assert from "node:assert/strict";
import test from "node:test";
import { Aurora, Triangle, Vertex } from "../src/api/index.ts";

test("draw builder assembles indexed geometry and can create a mesh", () => {
  const a = Aurora.createVertex([-1, -1, 0]);
  const b = Aurora.createVertex([1, -1, 0]);
  const c = Aurora.createVertex([1, 1, 0]);
  const d = Aurora.createVertex([-1, 1, 0]);
  const draw = Aurora.createDraw();
  draw.addFace([a, b, c, d]);

  const geometry = draw.build();
  assert.deepEqual([...geometry.indices], [0, 1, 2, 0, 2, 3]);
  assert.equal(geometry.positions.length, 12);
  assert.equal(geometry.normals.length, 12);
  assert.equal(geometry.uvs.length, 8);
  assert.deepEqual([...geometry.normals], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  assert.equal(draw.createMesh().geometry.indices.length, 6);
});

test("public vertex and triangle helpers preserve explicit attributes", () => {
  const normal = [0, 0, 1] as const;
  const a = Aurora.createVertex(-1, -1, 0, { normal, uv: [0, 0] });
  const b = Aurora.createVertex([1, -1, 0], { normal, uv: [1, 0] });
  const c = Aurora.createVertex([0, 1, 0], { normal, uv: [0.5, 1] });
  const triangle = Aurora.createTriangle(a, b, c);
  const geometry = Aurora.createDraw().addTriangle(triangle).build();

  assert.ok(a instanceof Vertex);
  assert.ok(triangle instanceof Triangle);
  assert.deepEqual([...geometry.normals], [...normal, ...normal, ...normal]);
  assert.deepEqual([...geometry.uvs], [0, 0, 1, 0, 0.5, 1]);
});

test("draw builder rejects empty and underspecified faces", () => {
  assert.throws(() => Aurora.createDraw().build(), /without triangles or faces/);
  assert.throws(() => Aurora.createDraw().addFace([]), /at least three vertices/);
  assert.throws(() => Aurora.createVertex(Number.NaN, 0, 0), /finite numbers/);
});
