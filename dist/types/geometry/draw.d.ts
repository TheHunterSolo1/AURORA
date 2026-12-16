import { type GeometryData } from "./geometry.ts";
import { Mesh, type Material } from "../materials/material.ts";
export type VertexPosition = readonly [number, number, number];
export type VertexNormal = readonly [number, number, number];
export type VertexUV = readonly [number, number];
export interface VertexAttributes {
    normal?: VertexNormal;
    uv?: VertexUV;
}
export declare class Vertex {
    readonly position: VertexPosition;
    readonly normal?: VertexNormal;
    readonly uv?: VertexUV;
    constructor(position: VertexPosition, attributes?: VertexAttributes);
}
export declare class Triangle {
    readonly vertices: readonly [Vertex, Vertex, Vertex];
    constructor(a: Vertex, b: Vertex, c: Vertex);
}
export declare class DrawBuilder {
    private readonly vertices;
    private readonly vertexIndices;
    private readonly indices;
    addVertex(vertex: Vertex): this;
    addTriangle(triangle: Triangle): this;
    addTriangle(a: Vertex, b: Vertex, c: Vertex): this;
    addFace(vertices: readonly Vertex[]): this;
    build(): GeometryData;
    createMesh(material?: Material): Mesh;
    private register;
}
export declare function createVertex(position: VertexPosition, attributes?: VertexAttributes): Vertex;
export declare function createVertex(x: number, y: number, z: number, attributes?: VertexAttributes): Vertex;
export declare function createTriangle(a: Vertex, b: Vertex, c: Vertex): Triangle;
export declare function createDraw(): DrawBuilder;
