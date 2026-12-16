import { type Mat4, type Vec3 } from "../core/math.ts";
export declare class DirectionalLight {
    readonly direction: Vec3;
    readonly intensity: number;
    readonly color: Vec3;
    constructor(options?: {
        direction?: Vec3;
        intensity?: number;
        color?: Vec3;
    });
    viewProjection(): Mat4;
}
