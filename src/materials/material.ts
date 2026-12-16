import { identity, type Mat4 } from "../core/math.ts";
import type { GeometryData, GeometryInput } from "../geometry/geometry.ts";
import { validateGeometry } from "../geometry/geometry.ts";
import type { TextureAsset } from "../textures/texture.ts";

export type RGB = readonly [number, number, number];
export type RGBA = readonly [number, number, number, number];
export type AlphaMode = "opaque" | "mask" | "blend";

export interface MaterialOptions {
  baseColor?: string | RGBA;
  metallic?: number;
  roughness?: number;
  emissive?: RGB;
  aoStrength?: number;
  normalScale?: number;
  opacity?: number;
  alphaMode?: AlphaMode;
  alphaCutoff?: number;
  doubleSided?: boolean;
  baseColorTexture?: TextureAsset;
  normalTexture?: TextureAsset;
  metallicRoughnessTexture?: TextureAsset;
  occlusionTexture?: TextureAsset;
  emissiveTexture?: TextureAsset;
}

export class Material {
  name = "";
  color: RGB;
  opacity: number;
  metallic: number;
  roughness: number;
  emissive: RGB;
  aoStrength: number;
  normalScale: number;
  alphaMode: AlphaMode;
  alphaCutoff: number;
  doubleSided: boolean;
  baseColorTexture?: TextureAsset;
  normalTexture?: TextureAsset;
  metallicRoughnessTexture?: TextureAsset;
  occlusionTexture?: TextureAsset;
  emissiveTexture?: TextureAsset;

  constructor(options: MaterialOptions = {}) {
    const color = parseColor(options.baseColor ?? "#b7c9dd");
    this.color = color.rgb;
    this.opacity = clamp(options.opacity ?? color.alpha, 0, 1);
    this.metallic = clamp(options.metallic ?? 0.72, 0, 1);
    this.roughness = clamp(options.roughness ?? 0.28, 0.04, 1);
    this.emissive = options.emissive ?? [0, 0, 0];
    this.aoStrength = clamp(options.aoStrength ?? 1, 0, 1);
    this.normalScale = options.normalScale ?? 1;
    this.alphaMode = options.alphaMode ?? "opaque";
    this.alphaCutoff = clamp(options.alphaCutoff ?? 0.5, 0, 1);
    this.doubleSided = options.doubleSided ?? false;
    this.baseColorTexture = options.baseColorTexture;
    this.normalTexture = options.normalTexture;
    this.metallicRoughnessTexture = options.metallicRoughnessTexture;
    this.occlusionTexture = options.occlusionTexture;
    this.emissiveTexture = options.emissiveTexture;
    if (![...this.emissive, this.normalScale].every(Number.isFinite)) {
      throw new TypeError("Emissive color and normal scale must be finite.");
    }
    if (!["opaque", "mask", "blend"].includes(this.alphaMode)) throw new TypeError(`Invalid alphaMode "${this.alphaMode}".`);
  }
}

export class SceneNode {
  readonly transform: Mat4 = identity();
  readonly children: SceneNode[] = [];
  parent?: SceneNode;
  name = "";

  add(child: SceneNode): this {
    if (child === this || isAncestor(child, this)) throw new TypeError("Scene hierarchy cannot contain cycles.");
    child.parent?.remove(child);
    child.parent = this;
    this.children.push(child);
    return this;
  }

  remove(child: SceneNode): this {
    const index = this.children.indexOf(child);
    if (index >= 0) {
      this.children.splice(index, 1);
      child.parent = undefined;
    }
    return this;
  }
}

export class Mesh extends SceneNode {
  material = new Material();
  readonly modelMatrix = this.transform;
  geometry: GeometryData;
  geometryRevision = 0;

  constructor(geometry: GeometryData | GeometryInput) {
    super();
    this.geometry = validateGeometry(geometry);
  }

  updateGeometry(geometry: GeometryData | GeometryInput): void {
    this.geometry = validateGeometry(geometry);
    this.geometryRevision++;
  }
}

function isAncestor(candidate: SceneNode, node: SceneNode): boolean {
  for (let current: SceneNode | undefined = node; current; current = current.parent) {
    if (current === candidate) return true;
  }
  return false;
}

function parseColor(color: string | RGBA): { rgb: RGB; alpha: number } {
  if (typeof color !== "string") {
    if (color.length !== 4 || ![...color].every(Number.isFinite)) throw new TypeError("baseColor must be a four-component finite color.");
    return { rgb: [clamp(color[0], 0, 1), clamp(color[1], 0, 1), clamp(color[2], 0, 1)], alpha: clamp(color[3], 0, 1) };
  }
  const value = color.replace("#", "");
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
    throw new TypeError(`Invalid baseColor "${color}". Use a 3- or 6-digit hex color.`);
  }
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  const channels = [0, 2, 4].map((offset) => {
    const channel = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return { rgb: channels as [number, number, number], alpha: 1 };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) throw new TypeError("Material factors must be finite numbers.");
  return Math.min(max, Math.max(min, value));
}
