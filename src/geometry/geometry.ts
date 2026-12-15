export interface GeometryData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface KnotOptions {
  majorRadius?: number;
  tubeRadius?: number;
  segments?: number;
  radialSegments?: number;
  p?: number;
  q?: number;
}

export function createTorusKnot(options: KnotOptions = {}): GeometryData {
  const majorRadius = options.majorRadius ?? 1;
  const tubeRadius = options.tubeRadius ?? 0.24;
  const segments = Math.max(12, Math.floor(options.segments ?? 320));
  const radialSegments = Math.max(6, Math.floor(options.radialSegments ?? 20));
  const p = options.p ?? 2;
  const q = options.q ?? 3;
  const positions = new Float32Array((segments + 1) * (radialSegments + 1) * 3);
  const normals = new Float32Array(positions.length);
  const uvs = new Float32Array((segments + 1) * (radialSegments + 1) * 2);
  const indices = new Uint32Array(segments * radialSegments * 6);
  const pointAt = (t: number): [number, number, number] => {
    const radial = majorRadius * (1 + 0.28 * Math.cos(q * t));
    return [radial * Math.cos(p * t), majorRadius * 0.28 * Math.sin(q * t), radial * Math.sin(p * t)];
  };

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const t = u * Math.PI * 2;
    const center = pointAt(t);
    const ahead = pointAt(t + 0.001);
    const tangent = normalize([ahead[0] - center[0], ahead[1] - center[1], ahead[2] - center[2]]);
    const reference: [number, number, number] = Math.abs(tangent[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const normalAxis = normalize(cross(tangent, reference));
    const binormal = normalize(cross(tangent, normalAxis));

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const angle = v * Math.PI * 2;
      const nx = normalAxis[0] * Math.cos(angle) + binormal[0] * Math.sin(angle);
      const ny = normalAxis[1] * Math.cos(angle) + binormal[1] * Math.sin(angle);
      const nz = normalAxis[2] * Math.cos(angle) + binormal[2] * Math.sin(angle);
      const vertex = i * (radialSegments + 1) + j;
      const offset = vertex * 3;
      positions[offset] = center[0] + nx * tubeRadius;
      positions[offset + 1] = center[1] + ny * tubeRadius;
      positions[offset + 2] = center[2] + nz * tubeRadius;
      normals[offset] = nx;
      normals[offset + 1] = ny;
      normals[offset + 2] = nz;
      uvs[vertex * 2] = u;
      uvs[vertex * 2 + 1] = v;

      if (i < segments && j < radialSegments) {
        const a = vertex;
        const b = vertex + radialSegments + 1;
        const index = (i * radialSegments + j) * 6;
        indices.set([a, a + 1, b, b, a + 1, b + 1], index);
      }
    }
  }
  return { positions, normals, uvs, indices };
}

export function createPlane(size = 20): GeometryData {
  const h = size / 2;
  return {
    positions: new Float32Array([-h, 0, -h, h, 0, -h, h, 0, h, -h, 0, h]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 2, 1, 0, 3, 2]),
  };
}

function cross(a: readonly number[], b: readonly number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: readonly number[]): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
