export interface GeometryData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface GeometryInput {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  normals?: ArrayLike<number>;
  uvs?: ArrayLike<number>;
}

export interface KnotOptions {
  majorRadius?: number;
  tubeRadius?: number;
  segments?: number;
  radialSegments?: number;
  p?: number;
  q?: number;
}

export interface ParametricSurfaceOptions {
  uSegments?: number;
  vSegments?: number;
}

export interface PrimitiveOptions {
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  topRadius?: number;
  bottomRadius?: number;
  radialSegments?: number;
  heightSegments?: number;
  majorRadius?: number;
  tubeRadius?: number;
  tubularSegments?: number;
  p?: number;
  q?: number;
  segments?: number;
}

export function validateGeometry(input: GeometryInput): GeometryData {
  if (input.positions.length === 0 || input.positions.length % 3 !== 0) {
    throw new RangeError("Geometry positions must contain a non-empty multiple of three components.");
  }
  if (input.indices.length === 0 || input.indices.length % 3 !== 0) {
    throw new RangeError("Geometry indices must contain a non-empty multiple of three values.");
  }
  const positions = finiteArray(input.positions, "positions");
  const vertexCount = positions.length / 3;
  const indices = new Uint32Array(input.indices.length);
  for (let i = 0; i < input.indices.length; i++) {
    const index = input.indices[i];
    if (!Number.isInteger(index) || index < 0 || index >= vertexCount) {
      throw new RangeError(`Geometry index ${i} has out-of-range value ${index}.`);
    }
    indices[i] = index;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const ab = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const ac = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    if (Math.hypot(...cross(ab, ac)) === 0) throw new RangeError(`Geometry triangle ${i / 3} is degenerate.`);
  }

  const normals = input.normals ? finiteArray(input.normals, "normals") : generateNormals(positions, indices);
  if (normals.length !== vertexCount * 3) {
    throw new RangeError(`Geometry normals must have ${vertexCount * 3} components; received ${normals.length}.`);
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (length === 0) throw new RangeError(`Geometry normal at vertex ${i / 3} has zero length.`);
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }

  const uvs = input.uvs ? finiteArray(input.uvs, "uvs") : generatePlanarUVs(positions);
  if (uvs.length !== vertexCount * 2) {
    throw new RangeError(`Geometry UVs must have ${vertexCount * 2} components; received ${uvs.length}.`);
  }
  return { positions, normals, uvs, indices };
}

export function createCustomGeometry(input: GeometryInput): GeometryData {
  return validateGeometry(input);
}

export function createTorusKnot(options: KnotOptions = {}): GeometryData {
  const majorRadius = positive(options.majorRadius ?? 1, "majorRadius");
  const tubeRadius = positive(options.tubeRadius ?? 0.24, "tubeRadius");
  const segments = segmentCount(options.segments ?? 320, 12, "segments");
  const radialSegments = segmentCount(options.radialSegments ?? 20, 6, "radialSegments");
  assertVertexBudget((segments + 1) * (radialSegments + 1));
  const p = positive(options.p ?? 2, "p");
  const q = positive(options.q ?? 3, "q");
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
    const tangent = normalize(subtract(ahead, center));
    const reference: Vec3 = Math.abs(tangent[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const normalAxis = normalize(cross(tangent, reference));
    const binormal = normalize(cross(tangent, normalAxis));
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const angle = v * Math.PI * 2;
      const normal = normalize(add(scale(normalAxis, Math.cos(angle)), scale(binormal, Math.sin(angle))));
      const vertex = i * (radialSegments + 1) + j;
      positions.set(add(center, scale(normal, tubeRadius)), vertex * 3);
      normals.set(normal, vertex * 3);
      uvs.set([u, v], vertex * 2);
      if (i < segments && j < radialSegments) {
        const a = vertex;
        const b = vertex + radialSegments + 1;
        indices.set([a, a + 1, b, b, a + 1, b + 1], (i * radialSegments + j) * 6);
      }
    }
  }
  return { positions, normals, uvs, indices };
}

export function createPlane(size = 20): GeometryData {
  const h = positive(size, "size") / 2;
  return {
    positions: new Float32Array([-h, 0, -h, h, 0, -h, h, 0, h, -h, 0, h]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 2, 1, 0, 3, 2]),
  };
}

export function createBox(options: Pick<PrimitiveOptions, "width" | "height" | "depth"> = {}): GeometryData {
  const x = positive(options.width ?? 1, "width") / 2;
  const y = positive(options.height ?? 1, "height") / 2;
  const z = positive(options.depth ?? 1, "depth") / 2;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const faces: Array<[Vec3, Vec3, Vec3, Vec3, Vec3]> = [
    [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1]],
    [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1]],
    [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], [1, 0, 0]],
    [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], [-1, 0, 0]],
    [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0]],
    [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0]],
  ];
  for (const [a, b, c, d, normal] of faces) {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) normals.push(...normal);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}

export function createSphere(options: Pick<PrimitiveOptions, "radius" | "segments" | "heightSegments"> = {}): GeometryData {
  const radius = positive(options.radius ?? 1, "radius");
  const uSegments = segmentCount(options.segments ?? 48, 3, "segments");
  const vSegments = segmentCount(options.heightSegments ?? 24, 2, "heightSegments");
  assertVertexBudget(2 + (vSegments - 1) * (uSegments + 1));
  const positions: number[] = [0, radius, 0];
  const normals: number[] = [0, 1, 0];
  const uvs: number[] = [0.5, 0];
  const indices: number[] = [];
  for (let y = 1; y < vSegments; y++) {
    const v = y / vSegments;
    const phi = v * Math.PI;
    for (let x = 0; x <= uSegments; x++) {
      const u = x / uSegments;
      const theta = u * Math.PI * 2;
      const normal: Vec3 = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      positions.push(...scale(normal, radius));
      normals.push(...normal);
      uvs.push(u, v);
    }
  }
  const bottom = positions.length / 3;
  positions.push(0, -radius, 0);
  normals.push(0, -1, 0);
  uvs.push(0.5, 1);
  const firstRing = 1;
  const lastRing = firstRing + (vSegments - 2) * (uSegments + 1);
  for (let x = 0; x < uSegments; x++) {
    indices.push(0, firstRing + x + 1, firstRing + x);
    for (let y = 0; y < vSegments - 2; y++) {
      const a = firstRing + y * (uSegments + 1) + x;
      const b = a + uSegments + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
    indices.push(lastRing + x, lastRing + x + 1, bottom);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}

export function createCylinder(options: Pick<PrimitiveOptions, "radius" | "topRadius" | "bottomRadius" | "height" | "radialSegments" | "heightSegments"> = {}): GeometryData {
  return createRadialSolid({
    topRadius: positive(options.topRadius ?? options.radius ?? 1, "topRadius"),
    bottomRadius: positive(options.bottomRadius ?? options.radius ?? 1, "bottomRadius"),
    height: positive(options.height ?? 2, "height"),
    radialSegments: options.radialSegments ?? 32,
    heightSegments: options.heightSegments ?? 1,
  });
}

export function createCone(options: Pick<PrimitiveOptions, "radius" | "height" | "radialSegments" | "heightSegments"> = {}): GeometryData {
  return createRadialSolid({
    topRadius: 0,
    bottomRadius: positive(options.radius ?? 1, "radius"),
    height: positive(options.height ?? 2, "height"),
    radialSegments: options.radialSegments ?? 32,
    heightSegments: options.heightSegments ?? 1,
  });
}

export function createTorus(options: Pick<PrimitiveOptions, "majorRadius" | "tubeRadius" | "tubularSegments" | "radialSegments"> = {}): GeometryData {
  const major = positive(options.majorRadius ?? 1, "majorRadius");
  const tube = positive(options.tubeRadius ?? 0.25, "tubeRadius");
  const uSegments = segmentCount(options.tubularSegments ?? 64, 3, "tubularSegments");
  const vSegments = segmentCount(options.radialSegments ?? 16, 3, "radialSegments");
  return createParametricSurface((u, v) => {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI * 2;
    const ring = major + tube * Math.cos(phi);
    return [ring * Math.cos(theta), tube * Math.sin(phi), ring * Math.sin(theta)];
  }, { uSegments, vSegments });
}

export function createParametricSurface(
  evaluate: (u: number, v: number) => readonly [number, number, number],
  options: ParametricSurfaceOptions = {},
): GeometryData {
  if (typeof evaluate !== "function") throw new TypeError("Parametric surface evaluator must be a function.");
  const uSegments = segmentCount(options.uSegments ?? 32, 1, "uSegments");
  const vSegments = segmentCount(options.vSegments ?? 16, 1, "vSegments");
  assertVertexBudget((uSegments + 1) * (vSegments + 1));
  const positions = new Float32Array((uSegments + 1) * (vSegments + 1) * 3);
  const uvs = new Float32Array((uSegments + 1) * (vSegments + 1) * 2);
  const indices = new Uint32Array(uSegments * vSegments * 6);
  for (let y = 0; y <= vSegments; y++) {
    for (let x = 0; x <= uSegments; x++) {
      const u = x / uSegments;
      const v = y / vSegments;
      const point = evaluate(u, v);
      if (point.length !== 3 || point.some((value) => !Number.isFinite(value))) {
        throw new TypeError(`Parametric surface returned an invalid point at (${u}, ${v}).`);
      }
      const vertex = y * (uSegments + 1) + x;
      positions.set(point, vertex * 3);
      uvs.set([u, v], vertex * 2);
      if (x < uSegments && y < vSegments) {
        const a = vertex;
        const b = vertex + uSegments + 1;
        indices.set([a, a + 1, b, b, a + 1, b + 1], (y * uSegments + x) * 6);
      }
    }
  }
  return validateGeometry({ positions, indices, uvs });
}

function createRadialSolid(options: {
  topRadius: number;
  bottomRadius: number;
  height: number;
  radialSegments: number;
  heightSegments: number;
}): GeometryData {
  const radialSegments = segmentCount(options.radialSegments, 3, "radialSegments");
  const heightSegments = segmentCount(options.heightSegments, 1, "heightSegments");
  const sideVertices = options.topRadius === 0
    ? heightSegments * (radialSegments + 1) + radialSegments
    : (heightSegments + 1) * (radialSegments + 1);
  const capVertices = (options.bottomRadius > 0 ? radialSegments + 2 : 0) +
    (options.topRadius > 0 ? radialSegments + 2 : 0);
  assertVertexBudget(sideVertices + capVertices);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const slope = (options.bottomRadius - options.topRadius) / options.height;

  if (options.topRadius === 0) {
    for (let y = 0; y < heightSegments; y++) {
      const v = y / heightSegments;
      const radius = options.bottomRadius * (1 - v);
      for (let x = 0; x <= radialSegments; x++) {
        const u = x / radialSegments;
        const angle = u * Math.PI * 2;
        const normal = normalize([Math.cos(angle), slope, Math.sin(angle)]);
        positions.push(radius * Math.cos(angle), (v - 0.5) * options.height, radius * Math.sin(angle));
        normals.push(...normal);
        uvs.push(u, 1 - v);
      }
    }
    for (let y = 0; y < heightSegments; y++) {
      for (let x = 0; x < radialSegments; x++) {
        const a = y * (radialSegments + 1) + x;
        if (y < heightSegments - 1) {
          const b = a + radialSegments + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        } else {
          const angle = (x + 0.5) / radialSegments * Math.PI * 2;
          const apex = positions.length / 3;
          positions.push(0, options.height / 2, 0);
          normals.push(...normalize([Math.cos(angle), slope, Math.sin(angle)]));
          uvs.push((x + 0.5) / radialSegments, 0);
          indices.push(a, apex, a + 1);
        }
      }
    }
    appendCap(-options.height / 2, options.bottomRadius, radialSegments, false, positions, normals, uvs, indices);
    return validateGeometry({ positions, normals, uvs, indices });
  }

  for (let y = 0; y <= heightSegments; y++) {
    const v = y / heightSegments;
    const radius = options.bottomRadius + (options.topRadius - options.bottomRadius) * v;
    for (let x = 0; x <= radialSegments; x++) {
      const u = x / radialSegments;
      const angle = u * Math.PI * 2;
      const normal = normalize([Math.cos(angle), slope, Math.sin(angle)]);
      positions.push(radius * Math.cos(angle), (v - 0.5) * options.height, radius * Math.sin(angle));
      normals.push(...normal);
      uvs.push(u, 1 - v);
      if (y < heightSegments && x < radialSegments) {
        const a = y * (radialSegments + 1) + x;
        const b = a + radialSegments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  if (options.bottomRadius > 0) appendCap(-options.height / 2, options.bottomRadius, radialSegments, false, positions, normals, uvs, indices);
  if (options.topRadius > 0) appendCap(options.height / 2, options.topRadius, radialSegments, true, positions, normals, uvs, indices);
  return validateGeometry({ positions, normals, uvs, indices });
}

function appendCap(
  y: number,
  radius: number,
  segments: number,
  top: boolean,
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
): void {
  const center = positions.length / 3;
  positions.push(0, y, 0);
  normals.push(0, top ? 1 : -1, 0);
  uvs.push(0.5, 0.5);
  const rim = positions.length / 3;
  for (let i = 0; i <= segments; i++) {
    const angle = i / segments * Math.PI * 2;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    positions.push(x * radius, y, z * radius);
    normals.push(0, top ? 1 : -1, 0);
    uvs.push(x * 0.5 + 0.5, z * 0.5 + 0.5);
    if (i < segments) {
      if (top) indices.push(center, rim + i + 1, rim + i);
      else indices.push(center, rim + i, rim + i + 1);
    }
  }
}

type Vec3 = readonly [number, number, number];

function finiteArray(values: ArrayLike<number>, label: string): Float32Array {
  const result = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (!Number.isFinite(value)) throw new TypeError(`Geometry ${label} component ${i} is not finite.`);
    result[i] = value;
  }
  return result;
}

function generateNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const ab = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const ac = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    const normal = cross(ab, ac);
    if (Math.hypot(...normal) === 0) throw new RangeError(`Geometry triangle ${i / 3} is degenerate.`);
    for (const index of [a, b, c]) {
      normals[index] += normal[0];
      normals[index + 1] += normal[1];
      normals[index + 2] += normal[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const normal = normalize([normals[i], normals[i + 1], normals[i + 2]]);
    normals.set(normal, i);
  }
  return normals;
}

function generatePlanarUVs(positions: Float32Array): Float32Array {
  const mins = [Infinity, Infinity, Infinity];
  const maxs = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {
    mins[axis] = Math.min(mins[axis], positions[i + axis]);
    maxs[axis] = Math.max(maxs[axis], positions[i + axis]);
  }
  const extents = maxs.map((max, axis) => max - mins[axis]);
  const axes = extents[0] >= extents[1] && extents[0] >= extents[2]
    ? [1, 2]
    : extents[1] >= extents[2]
      ? [0, 2]
      : [0, 1];
  const uv = new Float32Array(positions.length / 3 * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    for (let component = 0; component < 2; component++) {
      const axis = axes[component];
      const extent = extents[axis] || 1;
      uv[i * 2 + component] = (positions[i * 3 + axis] - mins[axis]) / extent;
    }
  }
  return uv;
}

function cross(a: readonly number[], b: readonly number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function add(a: Vec3, b: Vec3): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subtract(a: Vec3, b: Vec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(v: Vec3, factor: number): [number, number, number] {
  return [v[0] * factor, v[1] * factor, v[2] * factor];
}

function normalize(v: readonly number[]): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function positive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be a finite positive number.`);
  return value;
}

function segmentCount(value: number, minimum: number, label: string): number {
  if (!Number.isInteger(value) || value < minimum || value > 4096) {
    throw new RangeError(`${label} must be an integer between ${minimum} and 4096.`);
  }
  return value;
}

function assertVertexBudget(count: number): void {
  if (count > 1_000_000) throw new RangeError("Procedural geometry exceeds AURORA's one-million-vertex safety limit.");
}
