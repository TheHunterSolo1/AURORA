import type { GeometryData } from "../geometry/geometry";
import { identity, type Mat4 } from "../core/math";

export interface MaterialOptions {
  baseColor?: string;
  metallic?: number;
  roughness?: number;
}

export class Material {
  readonly color: readonly [number, number, number];
  readonly metallic: number;
  readonly roughness: number;

  constructor(options: MaterialOptions = {}) {
    this.color = parseColor(options.baseColor ?? "#b7c9dd");
    this.metallic = clamp(options.metallic ?? 0.72, 0, 1);
    this.roughness = clamp(options.roughness ?? 0.28, 0.04, 1);
  }
}

export class Mesh {
  material = new Material();
  readonly modelMatrix: Mat4 = identity();
  constructor(readonly geometry: GeometryData) {}
}

function parseColor(hex: string): readonly [number, number, number] {
  const value = hex.replace("#", "");
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
    throw new TypeError(`Invalid baseColor "${hex}". Use a 3- or 6-digit hex color.`);
  }
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  const channels = [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16) / 255);
  return channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4) as [number, number, number];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
