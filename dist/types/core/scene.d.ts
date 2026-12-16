import { type Vec3 } from "./math.ts";
import { Mesh, SceneNode } from "../materials/material.ts";
import { type Mat4 } from "./math.ts";
export declare class Scene {
    readonly nodes: SceneNode[];
    add(node: SceneNode): this;
    remove(node: SceneNode): this;
    get meshes(): Mesh[];
    getMeshTransforms(): Array<{
        mesh: Mesh;
        worldMatrix: Mat4;
    }>;
}
export declare class Camera {
    readonly position: Vec3;
    readonly target: Vec3;
    readonly fov: number;
    readonly near: number;
    readonly far: number;
    constructor(options?: {
        position?: Vec3;
        target?: Vec3;
        fov?: number;
        near?: number;
        far?: number;
    });
    viewProjection(aspect: number): Mat4;
}
