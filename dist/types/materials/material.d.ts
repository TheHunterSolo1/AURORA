import { type Mat4 } from "../core/math.ts";
import type { GeometryData, GeometryInput } from "../geometry/geometry.ts";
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
export declare class Material {
    name: string;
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
    constructor(options?: MaterialOptions);
}
export declare class SceneNode {
    readonly transform: Mat4;
    readonly children: SceneNode[];
    parent?: SceneNode;
    name: string;
    add(child: SceneNode): this;
    remove(child: SceneNode): this;
}
export declare class Mesh extends SceneNode {
    material: Material;
    readonly modelMatrix: Mat4;
    geometry: GeometryData;
    geometryRevision: number;
    constructor(geometry: GeometryData | GeometryInput);
    updateGeometry(geometry: GeometryData | GeometryInput): void;
}
