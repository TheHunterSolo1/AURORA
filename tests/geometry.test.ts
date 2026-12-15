import assert from "node:assert/strict";
import test from "node:test";
import { createTorusKnot } from "../src/geometry/geometry.ts";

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
