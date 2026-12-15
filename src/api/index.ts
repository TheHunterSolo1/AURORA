import { Scene, Camera } from "../core/scene";
import { createPlane, createTorusKnot, type GeometryData, type KnotOptions } from "../geometry/geometry";
import { DirectionalLight } from "../lighting/directional-light";
import { Material, Mesh, type MaterialOptions } from "../materials/material";
import { Renderer } from "../renderer/renderer";

export const Aurora = {
  createScene: (): Scene => new Scene(),
  createCamera: (options?: ConstructorParameters<typeof Camera>[0]): Camera => new Camera(options),
  createDirectionalLight: (options?: ConstructorParameters<typeof DirectionalLight>[0]): DirectionalLight => new DirectionalLight(options),
  createMaterial: (options?: MaterialOptions): Material => new Material(options),
  generateGeometry: (kind: "torusKnot" | "plane", options?: KnotOptions): GeometryData =>
    kind === "torusKnot" ? createTorusKnot(options) : createPlane(),
  createMesh: (geometry: GeometryData): Mesh => new Mesh(geometry),
  createRenderer: (canvas: HTMLCanvasElement): Promise<Renderer> => Renderer.create(canvas),
  render: (renderer: Renderer, scene: Scene, camera: Camera, light: DirectionalLight): number | undefined =>
    renderer.render(scene, camera, light),
};

export { Camera, Scene, DirectionalLight, Material, Mesh, Renderer };
export type { GeometryData, KnotOptions, MaterialOptions };
