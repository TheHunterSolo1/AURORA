import { composeTransform } from "../core/math.ts";
import { Scene } from "../core/scene.ts";
import { createCustomGeometry } from "../geometry/geometry.ts";
import { Material, Mesh, SceneNode, type MaterialOptions } from "../materials/material.ts";
import { TextureAsset, type TextureSamplerOptions } from "../textures/texture.ts";

interface GltfDocument {
  asset?: { version?: string };
  buffers?: Array<{ uri?: string; byteLength: number }>;
  bufferViews?: Array<{ buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }>;
  accessors?: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
    normalized?: boolean;
    sparse?: {
      count: number;
      indices: { bufferView: number; byteOffset?: number; componentType: number };
      values: { bufferView: number; byteOffset?: number };
    };
  }>;
  images?: Array<{ uri?: string; bufferView?: number; mimeType?: string }>;
  samplers?: Array<{ magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }>;
  textures?: Array<{ source?: number; sampler?: number }>;
  materials?: Array<{
    name?: string;
    pbrMetallicRoughness?: {
      baseColorFactor?: number[];
      metallicFactor?: number;
      roughnessFactor?: number;
      baseColorTexture?: TextureInfo;
      metallicRoughnessTexture?: TextureInfo;
    };
    normalTexture?: TextureInfo & { scale?: number };
    occlusionTexture?: TextureInfo & { strength?: number };
    emissiveTexture?: TextureInfo;
    emissiveFactor?: number[];
    doubleSided?: boolean;
    alphaMode?: "OPAQUE" | "MASK" | "BLEND";
    alphaCutoff?: number;
  }>;
  meshes?: Array<{ name?: string; primitives: Array<{ attributes: Record<string, number>; indices?: number; material?: number; mode?: number }> }>;
  nodes?: Array<{
    name?: string;
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: [number, number, number];
    rotation?: [number, number, number, number];
    scale?: [number, number, number];
  }>;
  scenes?: Array<{ nodes?: number[] }>;
  scene?: number;
  extensionsRequired?: string[];
}

interface TextureInfo {
  index: number;
  texCoord?: number;
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const COMPONENT_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

export async function loadGLTF(
  source: string | ArrayBuffer,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<Scene> {
  const { json, binaryChunk, baseUrl } = await readDocument(source, options);
  if (json.asset?.version !== "2.0") throw new Error(`Unsupported glTF version "${json.asset?.version ?? "missing"}"; AURORA supports glTF 2.0.`);
  const supportedExtensions = new Set<string>();
  const unsupported = (json.extensionsRequired ?? []).filter((extension) => !supportedExtensions.has(extension));
  if (unsupported.length > 0) throw new Error(`Unsupported required glTF extension(s): ${unsupported.join(", ")}`);

  const buffers = await readBuffers(json, binaryChunk, baseUrl, options.signal);
  const images = await readImages(json, buffers, baseUrl, options.signal);
  const textures = createTextures(json, images);
  const materials = (json.materials ?? []).map((material) => makeMaterial(material, textures));
  const defaultMaterial = new Material({ baseColor: [1, 1, 1, 1], metallic: 1, roughness: 1 });
  const meshes = (json.meshes ?? []).map((mesh, meshIndex) =>
    mesh.primitives.map((primitive, primitiveIndex) => {
      if ((primitive.mode ?? 4) !== 4) {
        throw new Error(`glTF mesh ${meshIndex} primitive ${primitiveIndex} is not TRIANGLES; other primitive modes are not supported.`);
      }
      if (primitive.attributes.POSITION === undefined) throw new Error(`glTF mesh ${meshIndex} primitive ${primitiveIndex} has no POSITION attribute.`);
      const positions = readAccessor(json, buffers, primitive.attributes.POSITION);
      if (positions.components !== 3) throw new Error(`glTF mesh ${meshIndex} POSITION accessor must be VEC3.`);
      const normalAccessor = primitive.attributes.NORMAL === undefined
        ? undefined
        : readAccessor(json, buffers, primitive.attributes.NORMAL);
      const uvAccessor = primitive.attributes.TEXCOORD_0 === undefined
        ? undefined
        : readAccessor(json, buffers, primitive.attributes.TEXCOORD_0);
      if (normalAccessor && normalAccessor.components !== 3) throw new Error("glTF NORMAL accessor must be VEC3.");
      if (uvAccessor && uvAccessor.components !== 2) throw new Error("glTF TEXCOORD_0 accessor must be VEC2.");
      let indices: ArrayLike<number>;
      if (primitive.indices === undefined) {
        indices = Array.from({ length: positions.values.length / 3 }, (_, index) => index);
      } else {
        const indexAccessor = json.accessors?.[primitive.indices];
        if (!indexAccessor || indexAccessor.type !== "SCALAR" ||
          ![5121, 5123, 5125].includes(indexAccessor.componentType) || indexAccessor.normalized) {
          throw new TypeError(`glTF mesh ${meshIndex} primitive ${primitiveIndex} has an invalid index accessor.`);
        }
        indices = readAccessor(json, buffers, primitive.indices).values;
      }
      const geometry = createCustomGeometry({
        positions: positions.values,
        indices,
        normals: normalAccessor?.values,
        uvs: uvAccessor?.values,
      });
      const result = new Mesh(geometry);
      result.name = `${mesh.name ?? `Mesh ${meshIndex}`} / Primitive ${primitiveIndex}`;
      if (primitive.material !== undefined) {
        const material = materials[primitive.material];
        if (!material) throw new RangeError(`glTF primitive references missing material ${primitive.material}.`);
        result.material = material;
      } else {
        result.material = defaultMaterial;
      }
      return result;
    }),
  );

  const scene = new Scene();
  const sourceNodes = json.nodes ?? [];
  const nodes = sourceNodes.map((sourceNode, index) => {
    const node = new SceneNode();
    node.name = sourceNode.name ?? `Node ${index}`;
    if (sourceNode.matrix) {
      if (sourceNode.matrix.length !== 16 || sourceNode.matrix.some((value) => !Number.isFinite(value))) {
        throw new TypeError(`glTF node ${index} has an invalid matrix.`);
      }
      node.transform.set(sourceNode.matrix);
    } else {
      node.transform.set(composeTransform(
        sourceNode.translation ?? [0, 0, 0],
        sourceNode.rotation ?? [0, 0, 0, 1],
        sourceNode.scale ?? [1, 1, 1],
      ));
    }
    if (sourceNode.mesh !== undefined) {
      const meshPrimitives = meshes[sourceNode.mesh];
      if (!meshPrimitives) throw new RangeError(`glTF node ${index} references missing mesh ${sourceNode.mesh}.`);
      for (const mesh of meshPrimitives) node.add(mesh);
    }
    return node;
  });
  sourceNodes.forEach((sourceNode, index) => {
    for (const childIndex of sourceNode.children ?? []) {
      const child = nodes[childIndex];
      if (!child) throw new RangeError(`glTF node ${index} references missing child node ${childIndex}.`);
      nodes[index].add(child);
    }
  });
  const sceneIndex = json.scene ?? 0;
  const roots = json.scenes?.[sceneIndex]?.nodes ?? nodes
    .map((_, index) => index)
    .filter((index) => !sourceNodes.some((node) => node.children?.includes(index)));
  for (const index of roots) {
    const root = nodes[index];
    if (!root) throw new RangeError(`glTF scene references missing root node ${index}.`);
    scene.add(root);
  }
  if (!json.nodes?.length && meshes.length > 0) {
    for (const primitives of meshes) for (const mesh of primitives) scene.add(mesh);
  }
  return scene;
}

async function readDocument(
  source: string | ArrayBuffer,
  options: { baseUrl?: string; signal?: AbortSignal },
): Promise<{ json: GltfDocument; binaryChunk?: ArrayBuffer; baseUrl?: string }> {
  let bytes: ArrayBuffer;
  let baseUrl = options.baseUrl;
  if (typeof source === "string") {
    const url = new URL(source, typeof location === "undefined" ? undefined : location.href);
    const response = await fetch(url, { signal: options.signal });
    if (!response.ok) throw new Error(`Failed to load model "${url}": ${response.status} ${response.statusText}`);
    bytes = await response.arrayBuffer();
    baseUrl ??= new URL(".", url).href;
  } else {
    bytes = source;
  }
  const view = new DataView(bytes);
  if (bytes.byteLength >= 12 && view.getUint32(0, true) === 0x46546c67) {
    if (view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.byteLength) {
      throw new TypeError("Invalid GLB header or unsupported GLB version.");
    }
    let offset = 12;
    let json: GltfDocument | undefined;
    let binaryChunk: ArrayBuffer | undefined;
    while (offset + 8 <= bytes.byteLength) {
      const length = view.getUint32(offset, true);
      const type = view.getUint32(offset + 4, true);
      const start = offset + 8;
      const end = start + length;
      if (end > bytes.byteLength) throw new RangeError("GLB chunk extends beyond the file length.");
      if (type === 0x4e4f534a) {
        json = JSON.parse(new TextDecoder().decode(bytes.slice(start, end)).replace(/\0+$/g, "")) as GltfDocument;
      } else if (type === 0x004e4942 && !binaryChunk) {
        binaryChunk = bytes.slice(start, end);
      }
      offset = end;
    }
    if (!json) throw new TypeError("GLB file does not contain a JSON chunk.");
    return { json, binaryChunk, baseUrl };
  }
  return { json: JSON.parse(new TextDecoder().decode(bytes)) as GltfDocument, baseUrl };
}

async function readBuffers(
  json: GltfDocument,
  binaryChunk: ArrayBuffer | undefined,
  baseUrl: string | undefined,
  signal: AbortSignal | undefined,
): Promise<ArrayBuffer[]> {
  const results: ArrayBuffer[] = [];
  for (let index = 0; index < (json.buffers ?? []).length; index++) {
    const buffer = json.buffers![index];
    let data: ArrayBuffer;
    if (!buffer.uri && index === 0 && binaryChunk) {
      data = binaryChunk;
    } else if (buffer.uri?.startsWith("data:")) {
      data = decodeDataUri(buffer.uri);
    } else if (buffer.uri && baseUrl) {
      const url = new URL(buffer.uri, baseUrl);
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`Failed to load glTF buffer "${url}": ${response.status} ${response.statusText}`);
      data = await response.arrayBuffer();
    } else {
      throw new Error(`glTF buffer ${index} has no resolvable URI or GLB binary chunk.`);
    }
    if (data.byteLength < buffer.byteLength) throw new RangeError(`glTF buffer ${index} is shorter than its declared byteLength.`);
    results.push(data);
  }
  return results;
}

async function readImages(
  json: GltfDocument,
  buffers: ArrayBuffer[],
  baseUrl: string | undefined,
  signal: AbortSignal | undefined,
): Promise<ImageBitmap[]> {
  const images: ImageBitmap[] = [];
  for (let index = 0; index < (json.images ?? []).length; index++) {
    const image = json.images![index];
    let blob: Blob;
    if (image.uri?.startsWith("data:")) {
      const data = decodeDataUri(image.uri);
      blob = new Blob([data], { type: image.uri.slice(5, image.uri.indexOf(";")) || image.mimeType });
    } else if (image.uri && baseUrl) {
      const response = await fetch(new URL(image.uri, baseUrl), { signal });
      if (!response.ok) throw new Error(`Failed to load glTF image ${index}: ${response.status} ${response.statusText}`);
      blob = await response.blob();
    } else if (image.bufferView !== undefined) {
      const view = json.bufferViews?.[image.bufferView];
      if (!view) throw new RangeError(`glTF image ${index} references missing bufferView ${image.bufferView}.`);
      const source = buffers[view.buffer];
      if (!source) throw new RangeError(`glTF image ${index} references missing buffer ${view.buffer}.`);
      const start = view.byteOffset ?? 0;
      blob = new Blob([source.slice(start, start + view.byteLength)], { type: image.mimeType ?? "application/octet-stream" });
    } else {
      throw new Error(`glTF image ${index} has neither a URI nor a bufferView.`);
    }
    try {
      images.push(await createImageBitmap(blob));
    } catch (error) {
      throw new Error(`Failed to decode glTF image ${index}.`, { cause: error });
    }
  }
  return images;
}

function createTextures(json: GltfDocument, images: ImageBitmap[]): TextureAsset[] {
  return (json.textures ?? []).map((texture, index) => {
    if (texture.source === undefined || !images[texture.source]) {
      throw new RangeError(`glTF texture ${index} references a missing image source.`);
    }
    const sampler = json.samplers?.[texture.sampler ?? -1];
    return new TextureAsset(images[texture.source], samplerOptions(sampler));
  });
}

function makeMaterial(source: NonNullable<GltfDocument["materials"]>[number], textures: TextureAsset[]): Material {
  const pbr = source.pbrMetallicRoughness ?? {};
  const baseColor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  const emissive = source.emissiveFactor ?? [0, 0, 0];
  const options: MaterialOptions = {
    baseColor: [baseColor[0], baseColor[1], baseColor[2], baseColor[3]] as [number, number, number, number],
    metallic: pbr.metallicFactor ?? 1,
    roughness: pbr.roughnessFactor ?? 1,
    emissive: [emissive[0], emissive[1], emissive[2]],
    alphaMode: source.alphaMode?.toLowerCase() as MaterialOptions["alphaMode"] ?? "opaque",
    alphaCutoff: source.alphaCutoff ?? 0.5,
    doubleSided: source.doubleSided ?? false,
  };
  if (pbr.baseColorTexture) options.baseColorTexture = getTexture(textures, pbr.baseColorTexture);
  if (pbr.metallicRoughnessTexture) options.metallicRoughnessTexture = getTexture(textures, pbr.metallicRoughnessTexture);
  if (source.normalTexture) {
    options.normalTexture = getTexture(textures, source.normalTexture);
    options.normalScale = source.normalTexture.scale ?? 1;
  }
  if (source.occlusionTexture) {
    options.occlusionTexture = getTexture(textures, source.occlusionTexture);
    options.aoStrength = source.occlusionTexture.strength ?? 1;
  }
  if (source.emissiveTexture) options.emissiveTexture = getTexture(textures, source.emissiveTexture);
  const material = new Material(options);
  material.name = source.name ?? "";
  return material;
}

function getTexture(textures: TextureAsset[], info: TextureInfo): TextureAsset {
  if ((info.texCoord ?? 0) !== 0) throw new Error(`AURORA glTF import supports TEXCOORD_0; texCoord ${info.texCoord} is not supported.`);
  const texture = textures[info.index];
  if (!texture) throw new RangeError(`glTF material references missing texture ${info.index}.`);
  return texture;
}

function samplerOptions(sampler?: NonNullable<GltfDocument["samplers"]>[number]): TextureSamplerOptions {
  const min = sampler?.minFilter ?? 9987;
  const mipFilter = min === 9984 || min === 9986 ? "nearest" : "linear";
  const magFilter = sampler?.magFilter === 9728 ? "nearest" : "linear";
  const minFilter = min === 9728 || min === 9984 || min === 9986 ? "nearest" : "linear";
  return {
    magFilter,
    minFilter,
    mipmapFilter: mipFilter,
    wrapS: addressMode(sampler?.wrapS),
    wrapT: addressMode(sampler?.wrapT),
  };
}

function addressMode(value?: number): TextureSamplerOptions["wrapS"] {
  if (value === 33071) return "clamp-to-edge";
  if (value === 33648) return "mirror-repeat";
  return "repeat";
}

function readAccessor(
  json: GltfDocument,
  buffers: ArrayBuffer[],
  accessorIndex: number,
): { values: Float32Array | Uint32Array; components: number } {
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor) throw new RangeError(`glTF references missing accessor ${accessorIndex}.`);
  const components = COMPONENTS[accessor.type];
  const componentBytes = COMPONENT_BYTES[accessor.componentType];
  if (!components || !componentBytes) throw new Error(`glTF accessor ${accessorIndex} uses unsupported type ${accessor.type}/${accessor.componentType}.`);
  if (!Number.isInteger(accessor.count) || accessor.count < 1) throw new RangeError(`glTF accessor ${accessorIndex} has an invalid count.`);
  if (accessor.count * components > 12_000_000) throw new RangeError(`glTF accessor ${accessorIndex} exceeds AURORA's import size limit.`);
  const isIndices = accessor.type === "SCALAR" && accessor.componentType !== 5126;
  const result = isIndices ? new Uint32Array(accessor.count) : new Float32Array(accessor.count * components);
  if (accessor.bufferView !== undefined) {
    const view = json.bufferViews?.[accessor.bufferView];
    if (!view) throw new RangeError(`glTF accessor ${accessorIndex} references missing bufferView ${accessor.bufferView}.`);
    const buffer = buffers[view.buffer];
    if (!buffer) throw new RangeError(`glTF bufferView ${accessor.bufferView} references missing buffer ${view.buffer}.`);
    const stride = view.byteStride ?? components * componentBytes;
    if (stride < components * componentBytes || stride % componentBytes !== 0) throw new RangeError(`glTF accessor ${accessorIndex} has an invalid byteStride.`);
    const baseOffset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const finalByte = baseOffset + (accessor.count - 1) * stride + components * componentBytes;
    if (baseOffset < (view.byteOffset ?? 0) || finalByte > (view.byteOffset ?? 0) + view.byteLength || finalByte > buffer.byteLength) {
      throw new RangeError(`glTF accessor ${accessorIndex} reads beyond its bufferView.`);
    }
    const data = new DataView(buffer);
    for (let item = 0; item < accessor.count; item++) {
      for (let component = 0; component < components; component++) {
        const offset = baseOffset + item * stride + component * componentBytes;
        const raw = readComponent(data, offset, accessor.componentType);
        const value = accessor.normalized ? normalizeComponent(raw, accessor.componentType) : raw;
        (result as Float32Array | Uint32Array)[item * components + component] = value;
      }
    }
  }
  if (accessor.sparse) applySparse(result, components, accessor, json, buffers);
  return { values: result, components };
}

function applySparse(
  result: Float32Array | Uint32Array,
  components: number,
  accessor: NonNullable<GltfDocument["accessors"]>[number],
  json: GltfDocument,
  buffers: ArrayBuffer[],
): void {
  const sparse = accessor.sparse!;
  if (sparse.count > accessor.count) throw new RangeError("Sparse accessor count exceeds its base accessor count.");
  const indicesView = json.bufferViews?.[sparse.indices.bufferView];
  const valuesView = json.bufferViews?.[sparse.values.bufferView];
  if (!indicesView || !valuesView) throw new RangeError("Sparse accessor references a missing bufferView.");
  const indexBuffer = buffers[indicesView.buffer];
  const valueBuffer = buffers[valuesView.buffer];
  if (!indexBuffer || !valueBuffer) throw new RangeError("Sparse accessor references a missing buffer.");
  const indexBytes = COMPONENT_BYTES[sparse.indices.componentType];
  if (![1, 2, 4].includes(indexBytes)) throw new TypeError("Sparse accessor indices must use unsigned integer components.");
  const indexData = new DataView(indexBuffer);
  const valueData = new DataView(valueBuffer);
  const indicesOffset = (indicesView.byteOffset ?? 0) + (sparse.indices.byteOffset ?? 0);
  const valuesOffset = (valuesView.byteOffset ?? 0) + (sparse.values.byteOffset ?? 0);
  const itemBytes = COMPONENT_BYTES[accessor.componentType];
  if (![5121, 5123, 5125].includes(sparse.indices.componentType)) {
    throw new TypeError("Sparse accessor indices must use unsigned byte, short, or integer components.");
  }
  if (indicesOffset + sparse.count * indexBytes > (indicesView.byteOffset ?? 0) + indicesView.byteLength ||
    valuesOffset + sparse.count * components * itemBytes > (valuesView.byteOffset ?? 0) + valuesView.byteLength) {
    throw new RangeError("Sparse accessor data extends beyond its bufferView.");
  }
  for (let i = 0; i < sparse.count; i++) {
    const target = readComponent(indexData, indicesOffset + i * indexBytes, sparse.indices.componentType);
    if (target >= accessor.count) throw new RangeError("Sparse accessor index is outside the accessor count.");
    for (let component = 0; component < components; component++) {
      const raw = readComponent(valueData, valuesOffset + (i * components + component) * itemBytes, accessor.componentType);
      const value = accessor.normalized ? normalizeComponent(raw, accessor.componentType) : raw;
      result[target * components + component] = value;
    }
  }
}

function readComponent(view: DataView, offset: number, type: number): number {
  switch (type) {
    case 5120: return view.getInt8(offset);
    case 5121: return view.getUint8(offset);
    case 5122: return view.getInt16(offset, true);
    case 5123: return view.getUint16(offset, true);
    case 5125: return view.getUint32(offset, true);
    case 5126: return view.getFloat32(offset, true);
    default: throw new TypeError(`Unsupported glTF componentType ${type}.`);
  }
}

function normalizeComponent(value: number, type: number): number {
  if (type === 5120) return Math.max(value / 127, -1);
  if (type === 5121) return value / 255;
  if (type === 5122) return Math.max(value / 32767, -1);
  if (type === 5123) return value / 65535;
  return value;
}

function decodeDataUri(uri: string): ArrayBuffer {
  const comma = uri.indexOf(",");
  if (comma < 0) throw new TypeError("Malformed glTF data URI.");
  const header = uri.slice(0, comma);
  const payload = uri.slice(comma + 1);
  if (header.endsWith(";base64")) {
    const decoded = atob(payload);
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    return bytes.buffer;
  }
  return new TextEncoder().encode(decodeURIComponent(payload)).buffer;
}
