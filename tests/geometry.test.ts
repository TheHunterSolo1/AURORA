import assert from "node:assert/strict";
import test from "node:test";
import {
  createBox,
  createCone,
  createCylinder,
  createCustomGeometry,
  createParametricSurface,
  createPlane,
  createSphere,
  createTorus,
  createTorusKnot,
  validateGeometry,
} from "../src/geometry/geometry.ts";

test("procedural knot creates indexed geometry with matching vertex attributes", () => {
  const segments = 48;
  const radialSegments = 12;
  const geometry = createTorusKnot({ segments, radialSegments });
  const vertexCount = (segments + 1) * (radialSegments + 1);

  assert.equal(geometry.positions.length, vertexCount * 3);
  assert.equal(geometry.normals.length, vertexCount * 3);
  assert.equal(geometry.uvs.length, vertexCount * 2);
  assert.equal(geometry.indices.length, segments * radialSegments * 6);
  assert.ok(geometry.indices.every((index) => index < vertexCount));
  assert.ok([...geometry.positions, ...geometry.normals, ...geometry.uvs].every(Number.isFinite));
});

test("procedural knot surface normals are unit length and agree with winding", () => {
  const geometry = createTorusKnot({ segments: 48, radialSegments: 12 });
  for (let vertex = 0; vertex < geometry.normals.length / 3; vertex++) {
    const offset = vertex * 3;
    const length = Math.hypot(geometry.normals[offset], geometry.normals[offset + 1], geometry.normals[offset + 2]);
    assert.ok(Math.abs(length - 1) < 1e-5);
  }

  const [a, b, c] = geometry.indices;
  const position = (index: number): number[] => [...geometry.positions.slice(index * 3, index * 3 + 3)];
  const pa = position(a);
  const pb = position(b);
  const pc = position(c);
  const ab = pb.map((value, i) => value - pa[i]);
  const ac = pc.map((value, i) => value - pa[i]);
  const faceNormal = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  const vertexNormal = [...geometry.normals.slice(a * 3, a * 3 + 3)];
  assert.ok(faceNormal.reduce((sum, value, i) => sum + value * vertexNormal[i], 0) > 0);
});

test("all built-in geometry generators create finite indexed meshes", () => {
  const geometries = [
    createBox(),
    createSphere({ segments: 16, heightSegments: 8 }),
    createCylinder({ radialSegments: 16 }),
    createCone({ radialSegments: 16 }),
    createTorus({ tubularSegments: 24, radialSegments: 8 }),
    createPlane(),
    createTorusKnot({ segments: 24, radialSegments: 8 }),
    createParametricSurface((u, v) => [u, 0, v], { uSegments: 3, vSegments: 2 }),
  ];
  for (const [geometryIndex, geometry] of geometries.entries()) {
    assert.ok(geometry.positions.length > 0);
    assert.equal(geometry.positions.length % 3, 0);
    assert.equal(geometry.normals.length, geometry.positions.length);
    assert.equal(geometry.uvs.length, geometry.positions.length / 3 * 2);
    assert.equal(geometry.indices.length % 3, 0);
    assert.ok(geometry.indices.every((index) => index < geometry.positions.length / 3));
    assert.ok([...geometry.positions, ...geometry.normals, ...geometry.uvs].every(Number.isFinite));
    for (let i = 0; i < geometry.indices.length; i += 3) {
      const a = geometry.indices[i];
      const b = geometry.indices[i + 1];
      const c = geometry.indices[i + 2];
      const pa = [...geometry.positions.slice(a * 3, a * 3 + 3)];
      const pb = [...geometry.positions.slice(b * 3, b * 3 + 3)];
      const pc = [...geometry.positions.slice(c * 3, c * 3 + 3)];
      const ab = pb.map((value, axis) => value - pa[axis]);
      const ac = pc.map((value, axis) => value - pa[axis]);
      const face = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
      ];
      const normal = [
        geometry.normals[a * 3] + geometry.normals[b * 3] + geometry.normals[c * 3],
        geometry.normals[a * 3 + 1] + geometry.normals[b * 3 + 1] + geometry.normals[c * 3 + 1],
        geometry.normals[a * 3 + 2] + geometry.normals[b * 3 + 2] + geometry.normals[c * 3 + 2],
      ];
      assert.ok(face.reduce((sum, value, axis) => sum + value * normal[axis], 0) > 0, `geometry ${geometryIndex}, triangle ${i / 3}`);
    }
  }
});

test("custom indexed geometry validates indices and generates missing attributes", () => {
  const geometry = createCustomGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 2],
  });
  assert.deepEqual([...geometry.normals], [0, 0, 1, 0, 0, 1, 0, 0, 1]);
  assert.equal(geometry.uvs.length, 6);
  assert.throws(() => validateGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 3],
  }), /out-of-range/);
  assert.throws(() => validateGeometry({
    positions: [0, 0, 0, Number.NaN, 0, 0, 0, 1, 0],
    indices: [0, 1, 2],
  }), /not finite/);
  assert.throws(() => validateGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 2],
    normals: [0, 0, 1],
  }), /normals must have/);
});
