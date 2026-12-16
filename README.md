# AURORA

AURORA is an independent browser rendering engine built with TypeScript, WebGPU, and WGSL. Its renderer does not use Three.js or Babylon.js.

## Run locally

```sh
npm install
npm run dev
```

Open the printed URL in a browser with WebGPU enabled. The demo renders a procedural torus knot, a receiver plane, metallic-roughness PBR, and a directional shadow map. If WebGPU or a compatible adapter is unavailable, AURORA reports the reason instead of substituting a mock or WebGL renderer.

WebGPU support in Safari depends on the device, OS release, and browser settings. This project has no WebGL fallback.

## AURORA.js browser library

`npm run build` keeps the Vite development demo and emits the self-contained ES module bundles `dist/aurora.js` and `dist/aurora.min.js`, plus TypeScript declarations under `dist/types/`. The public package entry resolves to the same module and declarations.

After publishing the repository build artifacts, use the browser-native module import:

```js
import { Aurora } from "https://cdn.jsdelivr.net/gh/TheHunterSolo1/AURORA@main/dist/aurora.js";

const renderer = await Aurora.createRenderer(canvas);
const scene = Aurora.createScene();
const camera = Aurora.createCamera();
```

For production deployments, pin the CDN URL to a release tag or commit instead of `main`. `examples/library.html` demonstrates loading the local generated module. The library bundle includes its WGSL shader source and has no Three.js, Babylon.js, or runtime bundler dependency.

## Geometry and scene API

```ts
import { Aurora } from "./src/api/index.ts";

const scene = Aurora.createScene();
const camera = Aurora.createCamera();
const light = Aurora.createDirectionalLight();
const renderer = await Aurora.createRenderer(canvas);

const mesh = Aurora.createMesh(Aurora.generateGeometry("sphere", {
  radius: 1,
  segments: 64,
  heightSegments: 32,
}));
mesh.material = Aurora.createMaterial({
  baseColor: "#b7c9dd",
  metallic: 0.6,
  roughness: 0.28,
});
scene.add(mesh);
Aurora.render(renderer, scene, camera, light);
```

`generateGeometry` supports `box`, `sphere`, `cylinder`, `cone`, `torus`, `plane`, and `torusKnot`. `createCustomGeometry` accepts indexed positions and optional normals/UVs. Missing normals are generated from triangle faces and missing UVs use a bounds-based planar projection. `createParametricSurface` samples a callback over normalized U/V coordinates. Geometry validation rejects non-finite attributes, mismatched attribute lengths, invalid indices, and degenerate triangles; procedural generators also enforce a one-million-vertex allocation limit.

`Mesh.updateGeometry(data)` and `Aurora.updateGeometry(mesh, data)` validate replacement geometry and advance its revision. Scene nodes can contain child nodes and meshes; world transforms are composed while traversing the hierarchy.

For indexed modeling, `Aurora.createVertex(position, attributes?)` (or `createVertex(x, y, z, attributes?)`) creates a vertex, `Aurora.createTriangle(a, b, c)` creates a triangle, and `Aurora.createDraw()` creates a geometry builder:

```ts
const draw = Aurora.createDraw();
const a = Aurora.createVertex([-1, -1, 0]);
const b = Aurora.createVertex([1, -1, 0]);
const c = Aurora.createVertex([0, 1, 0]);
draw.addTriangle(Aurora.createTriangle(a, b, c));
const mesh = draw.createMesh(Aurora.createMaterial({ baseColor: "#e5a84b" }));
scene.add(mesh);
```

Vertices can include `normal` and `uv` attributes. Normals are generated if any vertex omits one; UVs are generated if any vertex omits UVs. `addFace(vertices)` triangulates a convex polygon as a fan. Vertices shared across faces receive smoothed generated normals; duplicate vertices at face boundaries for flat shading. `build()` returns validated indexed geometry, and `createMesh(material?)` builds that geometry directly into a mesh.

## Materials, textures, and lighting

Materials support linear base-color factors, metallic and roughness factors, emissive color, opacity/alpha mode, and base-color, tangent-space normal, metallic-roughness, ambient-occlusion, and emissive maps. `TextureAsset.load` (or `Aurora.createTexture`) decodes browser-supported image formats. Textures have configurable min/mag/mipmap filters and repeat, mirror-repeat, or clamp addressing. The renderer uploads color maps as sRGB, data maps as linear, builds mip levels on the GPU, caches uploads, and releases textures no longer referenced by the active scene.

The WGSL forward shader uses GGX metallic-roughness direct lighting, normal-map shading, ambient-occlusion/emissive maps, roughness-dependent equirectangular environment reflections, ACES-style tone mapping, alpha masking/blending, and 3x3 comparison-filtered directional shadows. Assign an equirectangular texture with `renderer.setEnvironment(texture, intensity)` or `Aurora.setEnvironment(renderer, texture, intensity)`. Environment lighting is a direct environment lookup, not a prefiltered BRDF/irradiance solution.

The renderer reuses mesh buffers, updates existing allocations when geometry changes, releases removed mesh resources, and exposes `renderer.deviceLost` plus `renderer.isDeviceLost`. Shader compilation and WebGPU pipeline validation errors reject renderer creation with their diagnostic details. Runtime uncaptured GPU errors and device loss are exposed through `renderer.onGPUError` and `renderer.onDeviceLost`. On device loss, rendering stops; create a new renderer/device and re-upload resources to resume.

## glTF and GLB

`await Aurora.loadGLTF(url)` loads glTF 2.0 JSON or GLB files and returns a `Scene`. It handles external, data-URI, and GLB binary buffers; indexed triangle primitives; positions, normals, and `TEXCOORD_0`; generated normals/UVs when omitted; node matrices/TRS and parent-child hierarchy; and core PBR material factors, alpha mode, double-sided state, images, textures, and sampler settings.

Import is intentionally scoped to the core triangle-mesh glTF 2.0 path. Required extensions, non-triangle primitive modes, nonzero material texCoord sets, and unsupported accessor types are rejected. Animation, skins, morph targets, Draco/meshopt compression, texture-transform extensions, additional UV sets, and other glTF extensions are not implemented. Import does not claim support for FBX or other model formats.

## Development checks

```sh
npm test
npm run build
```

Tests cover procedural topology and winding, attribute generation/validation, geometry updates, scene transforms, material factors, texture sampler configuration, and glTF/GLB parsing. They do not replace a real WebGPU browser/device rendering check.

The Vite server binds to all interfaces for browser-hosted development. Canvas pixel ratio is capped at 1.5 to control mobile fill cost. Deferred features include WebGL2 fallback, GPU culling/instancing, animation, export, screen-space effects, and volumetrics.
