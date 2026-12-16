export interface GeometryData {
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    indices: Uint32Array;
}
export interface GeometryInput {
    positions: ArrayLike<number>;
    indices: ArrayLike<number>;
    normals?: ArrayLike<number>;
    uvs?: ArrayLike<number>;
}
export interface KnotOptions {
    majorRadius?: number;
    tubeRadius?: number;
    segments?: number;
    radialSegments?: number;
    p?: number;
    q?: number;
}
export interface ParametricSurfaceOptions {
    uSegments?: number;
    vSegments?: number;
}
export interface PrimitiveOptions {
    width?: number;
    height?: number;
    depth?: number;
    radius?: number;
    topRadius?: number;
    bottomRadius?: number;
    radialSegments?: number;
    heightSegments?: number;
    majorRadius?: number;
    tubeRadius?: number;
    tubularSegments?: number;
    p?: number;
    q?: number;
    segments?: number;
}
export declare function validateGeometry(input: GeometryInput): GeometryData;
export declare function createCustomGeometry(input: GeometryInput): GeometryData;
export declare function createTorusKnot(options?: KnotOptions): GeometryData;
export declare function createPlane(size?: number): GeometryData;
export declare function createBox(options?: Pick<PrimitiveOptions, "width" | "height" | "depth">): GeometryData;
export declare function createSphere(options?: Pick<PrimitiveOptions, "radius" | "segments" | "heightSegments">): GeometryData;
export declare function createCylinder(options?: Pick<PrimitiveOptions, "radius" | "topRadius" | "bottomRadius" | "height" | "radialSegments" | "heightSegments">): GeometryData;
export declare function createCone(options?: Pick<PrimitiveOptions, "radius" | "height" | "radialSegments" | "heightSegments">): GeometryData;
export declare function createTorus(options?: Pick<PrimitiveOptions, "majorRadius" | "tubeRadius" | "tubularSegments" | "radialSegments">): GeometryData;
export declare function createParametricSurface(evaluate: (u: number, v: number) => readonly [number, number, number], options?: ParametricSurfaceOptions): GeometryData;
