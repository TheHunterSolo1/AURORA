import { lookAt, perspective, type Vec3 } from "./math.ts";
import { Mesh, SceneNode } from "../materials/material.ts";
import { multiply, type Mat4 } from "./math.ts";

export class Scene {
  readonly nodes: SceneNode[] = [];

  add(node: SceneNode): this {
    node.parent?.remove(node);
    const currentIndex = this.nodes.indexOf(node);
    if (currentIndex >= 0) this.nodes.splice(currentIndex, 1);
    this.nodes.push(node);
    return this;
  }

  remove(node: SceneNode): this {
    const index = this.nodes.indexOf(node);
    if (index >= 0) this.nodes.splice(index, 1);
    else node.parent?.remove(node);
    return this;
  }

  get meshes(): Mesh[] {
    return this.getMeshTransforms().map(({ mesh }) => mesh);
  }

  getMeshTransforms(): Array<{ mesh: Mesh; worldMatrix: Mat4 }> {
    const result: Array<{ mesh: Mesh; worldMatrix: Mat4 }> = [];
    const visit = (node: SceneNode, parentMatrix: Mat4): void => {
      const worldMatrix = multiply(parentMatrix, node.transform);
      if (node instanceof Mesh) result.push({ mesh: node, worldMatrix });
      for (const child of node.children) visit(child, worldMatrix);
    };
    const root = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    for (const node of this.nodes) visit(node, root);
    return result;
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
