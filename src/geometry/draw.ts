import { validateGeometry, type GeometryData } from "./geometry.ts";
import { Mesh, type Material } from "../materials/material.ts";

export type VertexPosition = readonly [number, number, number];
export type VertexNormal = readonly [number, number, number];
export type VertexUV = readonly [number, number];

export interface VertexAttributes {
  normal?: VertexNormal;
  uv?: VertexUV;
}

export class Vertex {
  readonly position: VertexPosition;
  readonly normal?: VertexNormal;
  readonly uv?: VertexUV;

  constructor(position: VertexPosition, attributes: VertexAttributes = {}) {
    if (position.length !== 3 || !position.every(Number.isFinite)) {
      throw new TypeError("Vertex position must contain three finite numbers.");
    }
    if (attributes.normal && (attributes.normal.length !== 3 || !attributes.normal.every(Number.isFinite))) {
      throw new TypeError("Vertex normal must contain three finite numbers.");
    }
    if (attributes.uv && (attributes.uv.length !== 2 || !attributes.uv.every(Number.isFinite))) {
      throw new TypeError("Vertex UV must contain two finite numbers.");
    }
    this.position = [position[0], position[1], position[2]];
    this.normal = attributes.normal && [attributes.normal[0], attributes.normal[1], attributes.normal[2]];
    this.uv = attributes.uv && [attributes.uv[0], attributes.uv[1]];
  }
}

export class Triangle {
  readonly vertices: readonly [Vertex, Vertex, Vertex];

  constructor(a: Vertex, b: Vertex, c: Vertex) {
    if (!(a instanceof Vertex) || !(b instanceof Vertex) || !(c instanceof Vertex)) {
      throw new TypeError("Triangle corners must be created with Aurora.createVertex.");
    }
    if (a === b || b === c || c === a) throw new TypeError("A triangle must use three distinct vertices.");
    this.vertices = [a, b, c];
  }
}

export class DrawBuilder {
  private readonly vertices: Vertex[] = [];
  private readonly vertexIndices = new Map<Vertex, number>();
  private readonly indices: number[] = [];

  addVertex(vertex: Vertex): this {
    this.register(vertex);
    return this;
  }

  addTriangle(triangle: Triangle): this;
  addTriangle(a: Vertex, b: Vertex, c: Vertex): this;
  addTriangle(triangleOrA: Triangle | Vertex, b?: Vertex, c?: Vertex): this {
    const triangle = triangleOrA instanceof Triangle
      ? triangleOrA
      : new Triangle(triangleOrA, requireVertex(b), requireVertex(c));
    for (const vertex of triangle.vertices) this.indices.push(this.register(vertex));
    return this;
  }

  addFace(vertices: readonly Vertex[]): this {
    if (vertices.length < 3) throw new RangeError("A face needs at least three vertices.");
    for (let i = 1; i < vertices.length - 1; i++) {
      this.addTriangle(vertices[0], vertices[i], vertices[i + 1]);
    }
    return this;
  }

  build(): GeometryData {
    if (this.indices.length === 0) throw new Error("Cannot build a draw without triangles or faces.");
    const positions = new Float32Array(this.vertices.length * 3);
    const hasCompleteNormals = this.vertices.every((vertex) => vertex.normal !== undefined);
    const hasCompleteUvs = this.vertices.every((vertex) => vertex.uv !== undefined);
    const normals = hasCompleteNormals ? new Float32Array(this.vertices.length * 3) : undefined;
    const uvs = hasCompleteUvs ? new Float32Array(this.vertices.length * 2) : undefined;
    this.vertices.forEach((vertex, index) => {
      positions.set(vertex.position, index * 3);
      if (normals && vertex.normal) normals.set(vertex.normal, index * 3);
      if (uvs && vertex.uv) uvs.set(vertex.uv, index * 2);
    });
    return validateGeometry({ positions, indices: this.indices, normals, uvs });
  }

  createMesh(material?: Material): Mesh {
    const mesh = new Mesh(this.build());
    if (material) mesh.material = material;
    return mesh;
  }

  private register(vertex: Vertex): number {
    if (!(vertex instanceof Vertex)) throw new TypeError("Draw vertices must be created with Aurora.createVertex.");
    const existing = this.vertexIndices.get(vertex);
    if (existing !== undefined) return existing;
    const index = this.vertices.length;
    this.vertices.push(vertex);
    this.vertexIndices.set(vertex, index);
    return index;
  }
}

export function createVertex(position: VertexPosition, attributes?: VertexAttributes): Vertex;
export function createVertex(x: number, y: number, z: number, attributes?: VertexAttributes): Vertex;
export function createVertex(
  positionOrX: VertexPosition | number,
  yOrAttributes?: number | VertexAttributes,
  z?: number,
  attributes?: VertexAttributes,
): Vertex {
  if (typeof positionOrX === "number") {
    if (typeof yOrAttributes !== "number" || z === undefined) {
      throw new TypeError("createVertex(x, y, z) requires three coordinates.");
    }
    return new Vertex([positionOrX, yOrAttributes, z], attributes);
  }
  if (typeof yOrAttributes === "number") throw new TypeError("createVertex(position) expects an optional attributes object.");
  return new Vertex(positionOrX, yOrAttributes);
}

export function createTriangle(a: Vertex, b: Vertex, c: Vertex): Triangle {
  return new Triangle(a, b, c);
}

export function createDraw(): DrawBuilder {
  return new DrawBuilder();
}

function requireVertex(vertex: Vertex | undefined): Vertex {
  if (!vertex) throw new TypeError("createTriangle needs three vertices.");
  return vertex;
}
