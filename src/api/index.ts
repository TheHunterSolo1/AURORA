import { Scene, Camera } from "../core/scene.ts";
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
  type GeometryData,
  type GeometryInput,
  type KnotOptions,
  type ParametricSurfaceOptions,
  type PrimitiveOptions,
} from "../geometry/geometry.ts";
import { createDraw, createTriangle, createVertex } from "../geometry/draw.ts";
import { DirectionalLight } from "../lighting/directional-light.ts";
import { Material, Mesh, SceneNode, type MaterialOptions } from "../materials/material.ts";
import { Renderer } from "../renderer/renderer.ts";
import { loadGLTF } from "../models/gltf.ts";
import { TextureAsset, type TextureSamplerOptions } from "../textures/texture.ts";

export const Aurora = {
  createScene: (): Scene => new Scene(),
  createCamera: (options?: ConstructorParameters<typeof Camera>[0]): Camera => new Camera(options),
  createDirectionalLight: (options?: ConstructorParameters<typeof DirectionalLight>[0]): DirectionalLight => new DirectionalLight(options),
  createMaterial: (options?: MaterialOptions): Material => new Material(options),
  generateGeometry: (kind: "box" | "sphere" | "cylinder" | "cone" | "torus" | "plane" | "torusKnot", options?: PrimitiveOptions): GeometryData => {
    switch (kind) {
      case "box": return createBox(options);
      case "sphere": return createSphere(options);
      case "cylinder": return createCylinder(options);
      case "cone": return createCone(options);
      case "torus": return createTorus(options);
      case "plane": return createPlane(options?.width ?? options?.depth ?? 20);
      case "torusKnot": return createTorusKnot(options);
    }
  },
  createCustomGeometry,
  createParametricSurface,
  createDraw,
  createTriangle,
  createVertex,
  createMesh: (geometry: GeometryData | GeometryInput): Mesh => new Mesh(geometry),
  updateGeometry: (mesh: Mesh, geometry: GeometryData | GeometryInput): void => mesh.updateGeometry(geometry),
  createTexture: (url: string, options?: TextureSamplerOptions, signal?: AbortSignal): Promise<TextureAsset> =>
    TextureAsset.load(url, options, signal),
  loadGLTF,
  createRenderer: (canvas: HTMLCanvasElement): Promise<Renderer> => Renderer.create(canvas),
  render: (renderer: Renderer, scene: Scene, camera: Camera, light: DirectionalLight): number | undefined =>
    renderer.render(scene, camera, light),
  setEnvironment: (renderer: Renderer, texture: TextureAsset | undefined, intensity?: number): void =>
    renderer.setEnvironment(texture, intensity),
};

export { Camera, Scene, SceneNode, DirectionalLight, Material, Mesh, Renderer, TextureAsset };
export { DrawBuilder, Triangle, Vertex } from "../geometry/draw.ts";
export type { DeviceLossInfo } from "../renderer/renderer.ts";
export type {
  GeometryData,
  GeometryInput,
  KnotOptions,
  ParametricSurfaceOptions,
  PrimitiveOptions,
  MaterialOptions,
  TextureSamplerOptions,
};
export type { VertexAttributes, VertexNormal, VertexPosition, VertexUV } from "../geometry/draw.ts";
