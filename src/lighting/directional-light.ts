import { lookAt, orthographic, multiply, type Mat4, type Vec3 } from "../core/math.ts";

export class DirectionalLight {
  readonly direction: Vec3;
  readonly intensity: number;
  readonly color: Vec3;

  constructor(options: { direction?: Vec3; intensity?: number; color?: Vec3 } = {}) {
    this.direction = normalize(options.direction ?? [-0.55, -1, -0.42]);
    this.intensity = options.intensity ?? 3.2;
    this.color = options.color ?? [1, 0.91, 0.79];
  }

  viewProjection(): Mat4 {
    const eye: Vec3 = [-this.direction[0] * 9, -this.direction[1] * 9, -this.direction[2] * 9];
    const view = lookAt(eye, [0, 0, 0], [0, 1, 0]);
    return multiply(orthographic(-5, 5, -5, 5, 0.1, 24), view);
  }
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
