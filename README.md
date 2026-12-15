# AURORA

An independent browser rendering engine built on TypeScript, WebGPU, and WGSL. AURORA does not use Three.js or Babylon.js.

## Run locally

```sh
npm install
npm run dev
```

Open the printed local URL in a browser with WebGPU enabled. The page renders a procedurally generated, high-resolution torus-knot mesh, a receiver plane, GGX metallic-roughness lighting, tone mapping, and a directional shadow map. On unsupported browsers, the page reports that WebGPU is unavailable instead of substituting a fake renderer.

Safari/WebGPU availability depends on the operating system version, device, and browser settings. This project has no WebGL fallback yet.

## Implemented foundation

- WebGPU adapter/device acquisition, canvas configuration, GPU buffer creation, and teardown.
- Indexed position/normal geometry buffers and a procedural parametric torus knot.
- WGSL depth-only shadow pass and depth-tested PBR forward pass.
- Metallic-roughness GGX direct lighting, directional light, comparison-sampled shadows, and simple tone mapping.
- Perspective camera, responsive canvas sizing, and a real-time rotating model.
- Small public TypeScript API for scenes, cameras, lights, materials, geometry generation, meshes, and rendering.

The demo is a rendering foundation, not a feature-complete engine. Unimplemented capabilities are intentionally not exposed as working APIs.

## Roadmap

Next: geometry validation/editing and tests, then texture-backed materials and image loading. Later milestones can add glTF/GLB import, export, environment lighting, post-processing, animation, and platform-specific performance work. WebGL2 fallback, GPU culling, AO, SSR, bloom, and volumetrics are not implemented.

## Browser-hosted development

The Vite development server binds to all interfaces (`npm run dev -- --host 0.0.0.0`) for browser-based development environments. The renderer caps its initial device pixel ratio at 1.5 to reduce fill cost on mobile hardware.
