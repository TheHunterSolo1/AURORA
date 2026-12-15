import { lookAt, perspective, type Mat4, type Vec3 } from "./math";
import type { Mesh } from "../materials/material";

export class Scene {
  readonly meshes: Mesh[] = [];

  add(mesh: Mesh): this {
    this.meshes.push(mesh);
    return this;
  }

  remove(mesh: Mesh): this {
    const index = this.meshes.indexOf(mesh);
    if (index >= 0) this.meshes.splice(index, 1);
    return this;
  }
}

export class Camera {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly near: number;
  readonly far: number;

  constructor(options: { position?: Vec3; target?: Vec3; fov?: number; near?: number; far?: number } = {}) {
    this.position = options.position ?? [3.4, 2.6, 4.5];
    this.target = options.target ?? [0, 0.2, 0];
    this.fov = options.fov ?? Math.PI / 4;
    this.near = options.near ?? 0.1;
    this.far = options.far ?? 100;
  }

  viewProjection(aspect: number): Mat4 {
    const projection = perspective(this.fov, aspect, this.near, this.far);
    const view = lookAt(this.position, this.target, [0, 1, 0]);
    return multiplyMatrices(projection, view);
  }
}

function multiplyMatrices(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}
