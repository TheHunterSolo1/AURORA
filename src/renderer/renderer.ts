import { WebGPUContext } from "../gpu/device.ts";
import { normalMatrix, type Vec3 } from "../core/math.ts";
import { Camera, Scene } from "../core/scene.ts";
import { DirectionalLight } from "../lighting/directional-light.ts";
import type { Material, Mesh } from "../materials/material.ts";
import { mipmapShader, pbrShader, shadowShader } from "../shaders/shaders.ts";
import { TextureAsset } from "../textures/texture.ts";

interface GpuMesh {
  position: GPUBuffer;
  normal: GPUBuffer;
  uv: GPUBuffer;
  index: GPUBuffer;
  uniform: GPUBuffer;
  uniformData: Float32Array;
  shadowBindGroup: GPUBindGroup;
  pbrBindGroup?: GPUBindGroup;
  textureAssets: Array<TextureAsset | undefined>;
  environment: TextureAsset | undefined;
  geometryRevision: number;
  indexCount: number;
}

interface GpuTexture {
  texture: GPUTexture;
  view: GPUTextureView;
  sampler: GPUSampler;
}

const MATERIAL_TEXTURE_SLOTS = [
  "baseColorTexture",
  "normalTexture",
  "metallicRoughnessTexture",
  "occlusionTexture",
  "emissiveTexture",
] as const;

export class Renderer {
  readonly deviceLost: Promise<DeviceLossInfo>;
  onDeviceLost?: (info: DeviceLossInfo) => void;
  onGPUError?: (message: string) => void;
  private readonly gpu: WebGPUContext;
  private readonly shadowTexture: GPUTexture;
  private readonly shadowView: GPUTextureView;
  private readonly shadowSampler: GPUSampler;
  private readonly shadowBindGroupLayout: GPUBindGroupLayout;
  private readonly pbrBindGroupLayout: GPUBindGroupLayout;
  private readonly shadowPipeline: GPURenderPipeline;
  private readonly shadowDoubleSidedPipeline: GPURenderPipeline;
  private readonly pbrPipeline: GPURenderPipeline;
  private readonly pbrDoubleSidedPipeline: GPURenderPipeline;
  private readonly transparentPipeline: GPURenderPipeline;
  private readonly transparentDoubleSidedPipeline: GPURenderPipeline;
  private readonly mipmapPipeline: GPURenderPipeline;
  private readonly mipmapSrgbPipeline: GPURenderPipeline;
  private readonly mipmapSampler: GPUSampler;
  private readonly meshCache = new Map<Mesh, GpuMesh>();
  private readonly textureCache = new Map<TextureAsset, Partial<Record<GPUTextureFormat, GpuTexture>>>();
  private readonly ownedTextures = new Set<GPUTexture>();
  private readonly fallbackBaseColor: GpuTexture;
  private readonly fallbackNormal: GpuTexture;
  private readonly fallbackMetallicRoughness: GpuTexture;
  private readonly fallbackOcclusion: GpuTexture;
  private readonly fallbackEmissive: GpuTexture;
  private readonly fallbackEnvironment: GpuTexture;
  private readonly shaderModules: GPUShaderModule[];
  private readonly uncapturedErrorHandler = (event: GPUUncapturedErrorEvent): void => {
    this.onGPUError?.(event.error.message);
  };
  private readonly shadowSize = 2048;
  private depthTexture: GPUTexture | undefined;
  private depthView: GPUTextureView | undefined;
  private depthWidth = 0;
  private depthHeight = 0;
  private frameCount = 0;
  private fpsStart = performance.now();
  private environment?: TextureAsset;
  private environmentIntensity = 1;
  private lost = false;
  private destroyed = false;

  private constructor(canvas: HTMLCanvasElement, gpu: WebGPUContext) {
    this.gpu = gpu;
    const device = gpu.device;
    this.deviceLost = device.lost.then((info) => {
      this.lost = true;
      const result = { reason: info.reason, message: info.message };
      this.onDeviceLost?.(result);
      return result;
    });
    this.shadowTexture = device.createTexture({
      size: [this.shadowSize, this.shadowSize, 1],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    this.shadowView = this.shadowTexture.createView();
    this.shadowSampler = device.createSampler({ compare: "less-equal" });
    this.mipmapSampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
    const shadowModule = device.createShaderModule({ code: shadowShader });
    const pbrModule = device.createShaderModule({ code: pbrShader });
    const mipmapModule = device.createShaderModule({ code: mipmapShader });
    this.shaderModules = [shadowModule, pbrModule, mipmapModule];
    this.shadowBindGroupLayout = device.createBindGroupLayout({
      entries: [{
        binding: 0,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: "uniform", minBindingSize: 368 },
      }],
    });
    this.pbrBindGroupLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", minBindingSize: 368 } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth", viewDimension: "2d" } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
        ...[3, 5, 7, 9, 11, 13].map((binding) => ({
          binding,
          visibility: GPUShaderStage.FRAGMENT,
          texture: { sampleType: "float" as const, viewDimension: "2d" as const },
        })),
        ...[4, 6, 8, 10, 12, 14].map((binding) => ({
          binding,
          visibility: GPUShaderStage.FRAGMENT,
          sampler: { type: "filtering" as const },
        })),
      ],
    });
    const shadowLayout = device.createPipelineLayout({ bindGroupLayouts: [this.shadowBindGroupLayout] });
    const pbrLayout = device.createPipelineLayout({ bindGroupLayouts: [this.pbrBindGroupLayout] });
    this.shadowPipeline = createShadowPipeline(device, shadowModule, shadowLayout, "back");
    this.shadowDoubleSidedPipeline = createShadowPipeline(device, shadowModule, shadowLayout, "none");
    this.pbrPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "back");
    this.pbrDoubleSidedPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "none");
    this.transparentPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "back", false);
    this.transparentDoubleSidedPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "none", false);
    this.mipmapPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: mipmapModule, entryPoint: "vertexMain" },
      fragment: { module: mipmapModule, entryPoint: "fragmentMain", targets: [{ format: "rgba8unorm" }] },
      primitive: { topology: "triangle-list" },
    });
    this.mipmapSrgbPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: mipmapModule, entryPoint: "vertexMain" },
      fragment: { module: mipmapModule, entryPoint: "fragmentMain", targets: [{ format: "rgba8unorm-srgb" }] },
      primitive: { topology: "triangle-list" },
    });
    this.fallbackBaseColor = this.createPixelTexture([255, 255, 255, 255], "rgba8unorm-srgb");
    this.fallbackNormal = this.createPixelTexture([128, 128, 255, 255]);
    this.fallbackMetallicRoughness = this.createPixelTexture([255, 255, 255, 255]);
    this.fallbackOcclusion = this.createPixelTexture([255, 255, 255, 255]);
    this.fallbackEmissive = this.createPixelTexture([255, 255, 255, 255], "rgba8unorm-srgb");
    this.fallbackEnvironment = this.createPixelTexture([48, 57, 73, 255], "rgba8unorm-srgb");
    this.resize(canvas);
    device.addEventListener("uncapturederror", this.uncapturedErrorHandler);
  }

  static async create(canvas: HTMLCanvasElement): Promise<Renderer> {
    const gpu = await WebGPUContext.create(canvas);
    gpu.device.pushErrorScope("validation");
    let renderer: Renderer;
    try {
      renderer = new Renderer(canvas, gpu);
    } catch (error) {
      const validationError = await gpu.device.popErrorScope();
      gpu.destroy();
      if (validationError) {
        throw new Error(`WebGPU renderer initialization failed: ${validationError.message}`, { cause: error });
      }
      throw error;
    }
    const validationError = await gpu.device.popErrorScope();
    let compilationMessages: string[];
    try {
      compilationMessages = (await Promise.all(renderer.shaderModules.map((module) => module.getCompilationInfo())))
        .flatMap((info, index) => info.messages
          .filter((message) => message.type === "error")
          .map((message) => `${["shadow", "PBR", "mipmap"][index]} WGSL ${message.lineNum}:${message.linePos}: ${message.message}`));
    } catch (error) {
      renderer.destroy();
      throw new Error("Unable to retrieve WebGPU shader compilation diagnostics.", { cause: error });
    }
    if (validationError || compilationMessages.length > 0) {
      const details = [
        validationError?.message,
        ...compilationMessages,
      ].filter(Boolean).join("\n");
      renderer.destroy();
      throw new Error(`WebGPU renderer initialization failed:\n${details}`);
    }
    return renderer;
  }

  setEnvironment(texture: TextureAsset | undefined, intensity = 1): void {
    if (!Number.isFinite(intensity) || intensity < 0) throw new RangeError("Environment intensity must be a non-negative finite number.");
    this.environment = texture;
    this.environmentIntensity = intensity;
  }

  get isDeviceLost(): boolean {
    return this.lost;
  }

  resize(canvas: HTMLCanvasElement): void {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      this.gpu.context.configure({ device: this.gpu.device, format: this.gpu.format, alphaMode: "opaque" });
    }
  }

  render(scene: Scene, camera: Camera, light: DirectionalLight): number | undefined {
    if (this.destroyed || this.lost) return undefined;
    const { device } = this.gpu;
    const canvas = this.gpu.context.canvas as HTMLCanvasElement;
    this.resize(canvas);
    const draws = scene.getMeshTransforms();
    this.releaseUnusedMeshes(draws);
    this.releaseUnusedTextures(draws);
    const aspect = canvas.width / canvas.height;
    const viewProjection = camera.viewProjection(aspect);
    const lightViewProjection = light.viewProjection();
    const encoder = device.createCommandEncoder();
    const shadowPass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: {
        view: this.shadowView,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    for (const { mesh, worldMatrix } of draws) {
      const buffers = this.getMeshBuffers(mesh);
      this.writeUniforms(mesh, worldMatrix, buffers, camera.position, light, viewProjection, lightViewProjection);
      shadowPass.setPipeline(mesh.material.doubleSided ? this.shadowDoubleSidedPipeline : this.shadowPipeline);
      shadowPass.setBindGroup(0, buffers.shadowBindGroup);
      shadowPass.setVertexBuffer(0, buffers.position);
      shadowPass.setIndexBuffer(buffers.index, "uint32");
      shadowPass.drawIndexed(buffers.indexCount);
    }
    shadowPass.end();

    const depthView = this.getDepthView(canvas.width, canvas.height);
    const colorView = this.gpu.context.getCurrentTexture().createView();
    const renderPass = encoder.beginRenderPass({
      colorAttachments: [{
        view: colorView,
        clearValue: { r: 0.024, g: 0.033, b: 0.05, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: depthView,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    const renderDraws = orderForTransparency(draws, camera.position);
    for (const { mesh, worldMatrix } of renderDraws) {
      const buffers = this.getMeshBuffers(mesh);
      this.writeUniforms(mesh, worldMatrix, buffers, camera.position, light, viewProjection, lightViewProjection);
      const transparent = mesh.material.alphaMode === "blend";
      renderPass.setPipeline(transparent
        ? mesh.material.doubleSided ? this.transparentDoubleSidedPipeline : this.transparentPipeline
        : mesh.material.doubleSided ? this.pbrDoubleSidedPipeline : this.pbrPipeline);
      renderPass.setBindGroup(0, this.getPbrBindGroup(mesh.material, buffers));
      renderPass.setVertexBuffer(0, buffers.position);
      renderPass.setVertexBuffer(1, buffers.normal);
      renderPass.setVertexBuffer(2, buffers.uv);
      renderPass.setIndexBuffer(buffers.index, "uint32");
      renderPass.drawIndexed(buffers.indexCount);
    }
    renderPass.end();
    device.queue.submit([encoder.finish()]);
    this.frameCount++;
    const now = performance.now();
    if (now - this.fpsStart >= 1000) {
      const fps = Math.round(this.frameCount * 1000 / (now - this.fpsStart));
      this.frameCount = 0;
      this.fpsStart = now;
      return fps;
    }
    return undefined;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gpu.device.removeEventListener("uncapturederror", this.uncapturedErrorHandler);
    for (const buffers of this.meshCache.values()) this.destroyMeshBuffers(buffers);
    this.meshCache.clear();
    this.shadowTexture.destroy();
    this.depthTexture?.destroy();
    for (const texture of this.ownedTextures) texture.destroy();
    this.ownedTextures.clear();
    this.gpu.destroy();
  }

  private getMeshBuffers(mesh: Mesh): GpuMesh {
    const cached = this.meshCache.get(mesh);
    if (cached) {
      if (cached.geometryRevision !== mesh.geometryRevision) this.updateMeshBuffers(mesh, cached);
      return cached;
    }
    const device = this.gpu.device;
    const geometry = mesh.geometry;
    const uniform = device.createBuffer({ size: 368, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const buffers: GpuMesh = {
      position: this.gpu.createBuffer(geometry.positions, GPUBufferUsage.VERTEX),
      normal: this.gpu.createBuffer(geometry.normals, GPUBufferUsage.VERTEX),
      uv: this.gpu.createBuffer(geometry.uvs, GPUBufferUsage.VERTEX),
      index: this.gpu.createBuffer(geometry.indices, GPUBufferUsage.INDEX),
      uniform,
      uniformData: new Float32Array(92),
      shadowBindGroup: device.createBindGroup({
        layout: this.shadowBindGroupLayout,
        entries: [{ binding: 0, resource: { buffer: uniform } }],
      }),
      textureAssets: [],
      environment: undefined,
      geometryRevision: mesh.geometryRevision,
      indexCount: geometry.indices.length,
    };
    this.meshCache.set(mesh, buffers);
    return buffers;
  }

  private updateMeshBuffers(mesh: Mesh, buffers: GpuMesh): void {
    const geometry = mesh.geometry;
    buffers.position = this.updateBuffer(buffers.position, geometry.positions, GPUBufferUsage.VERTEX);
    buffers.normal = this.updateBuffer(buffers.normal, geometry.normals, GPUBufferUsage.VERTEX);
    buffers.uv = this.updateBuffer(buffers.uv, geometry.uvs, GPUBufferUsage.VERTEX);
    buffers.index = this.updateBuffer(buffers.index, geometry.indices, GPUBufferUsage.INDEX);
    buffers.indexCount = geometry.indices.length;
    buffers.geometryRevision = mesh.geometryRevision;
  }

  private updateBuffer(buffer: GPUBuffer, data: ArrayBufferView, usage: GPUBufferUsageFlags): GPUBuffer {
    const size = Math.max(4, Math.ceil(data.byteLength / 4) * 4);
    if (buffer.size !== size) {
      buffer.destroy();
      return this.gpu.createBuffer(data, usage);
    }
    this.gpu.device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  }

  private writeUniforms(
    mesh: Mesh,
    model: Float32Array,
    buffers: GpuMesh,
    cameraPosition: Vec3,
    light: DirectionalLight,
    viewProjection: Float32Array,
    lightViewProjection: Float32Array,
  ): void {
    const data = buffers.uniformData;
    data.set(model, 0);
    data.set(viewProjection, 16);
    data.set(lightViewProjection, 32);
    data.set(normalMatrix(model), 48);
    data.set([cameraPosition[0], cameraPosition[1], cameraPosition[2], 1], 64);
    data.set([light.direction[0], light.direction[1], light.direction[2], light.intensity], 68);
    data.set([...mesh.material.color, mesh.material.opacity], 72);
    data.set([...light.color, 1], 76);
    data.set([mesh.material.metallic, mesh.material.roughness, mesh.material.aoStrength, mesh.material.normalScale], 80);
    data.set([...mesh.material.emissive, mesh.material.alphaCutoff], 84);
    data.set([alphaModeValue(mesh.material), mesh.material.normalTexture ? 1 : 0, this.environmentIntensity, mesh.material.doubleSided ? 1 : 0], 88);
    this.gpu.device.queue.writeBuffer(buffers.uniform, 0, data);
  }

  private getPbrBindGroup(material: Material, buffers: GpuMesh): GPUBindGroup {
    const assets = MATERIAL_TEXTURE_SLOTS.map((slot) => material[slot]);
    if (buffers.pbrBindGroup && buffers.environment === this.environment &&
      assets.every((asset, index) => asset === buffers.textureAssets[index])) {
      return buffers.pbrBindGroup;
    }
    const fallback = [
      this.fallbackBaseColor,
      this.fallbackNormal,
      this.fallbackMetallicRoughness,
      this.fallbackOcclusion,
      this.fallbackEmissive,
    ];
    const entries: GPUBindGroupEntry[] = [
      { binding: 0, resource: { buffer: buffers.uniform } },
      { binding: 1, resource: this.shadowView },
      { binding: 2, resource: this.shadowSampler },
    ];
    for (let i = 0; i < assets.length; i++) {
      const isColor = i === 0 || i === 4;
      const gpuTexture = assets[i] ? this.getTexture(assets[i]!, isColor) : fallback[i];
      entries.push({ binding: 3 + i * 2, resource: gpuTexture.view });
      entries.push({ binding: 4 + i * 2, resource: gpuTexture.sampler });
    }
    const environment = this.environment
      ? this.getTexture(this.environment, true)
      : this.fallbackEnvironment;
    entries.push({ binding: 13, resource: environment.view });
    entries.push({ binding: 14, resource: environment.sampler });
    buffers.textureAssets = assets;
    buffers.environment = this.environment;
    buffers.pbrBindGroup = this.gpu.device.createBindGroup({
      layout: this.pbrBindGroupLayout,
      entries,
    });
    return buffers.pbrBindGroup;
  }

  private getTexture(asset: TextureAsset, srgb: boolean): GpuTexture {
    const format: GPUTextureFormat = srgb ? "rgba8unorm-srgb" : "rgba8unorm";
    let entries = this.textureCache.get(asset);
    if (!entries) {
      entries = {};
      this.textureCache.set(asset, entries);
    }

    const cached = entries[format];
    if (cached) return cached;

    const device = this.gpu.device;
    const { image } = asset;
    if (image.width > device.limits.maxTextureDimension2D || image.height > device.limits.maxTextureDimension2D) {
      throw new RangeError(`Texture dimensions ${image.width}x${image.height} exceed the device limit of ${device.limits.maxTextureDimension2D}.`);
    }
    const mipLevelCount = Math.floor(Math.log2(Math.max(image.width, image.height))) + 1;
    const texture = device.createTexture({
      size: [image.width, image.height, 1],
      mipLevelCount,
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
      { source: image },
      { texture, mipLevel: 0 },
      [image.width, image.height],
    );
    if (mipLevelCount > 1) this.generateMipmaps(texture, mipLevelCount, srgb);
    const sampler = device.createSampler({
      addressModeU: asset.sampler.wrapS,
      addressModeV: asset.sampler.wrapT,
      magFilter: asset.sampler.magFilter,
      minFilter: asset.sampler.minFilter,
      mipmapFilter: asset.sampler.mipmapFilter,
    });
    const gpuTexture = { texture, view: texture.createView(), sampler };
    entries[format] = gpuTexture;
    this.ownedTextures.add(texture);
    return gpuTexture;
  }

  private releaseUnusedTextures(draws: Array<{ mesh: Mesh }>): void {
    const active = new Set<TextureAsset>();
    for (const { mesh } of draws) {
      for (const slot of MATERIAL_TEXTURE_SLOTS) {
        const texture = mesh.material[slot];
        if (texture) active.add(texture);
      }
    }
    if (this.environment) active.add(this.environment);
    for (const [asset, variants] of this.textureCache) {
      if (active.has(asset)) continue;
      for (const gpuTexture of Object.values(variants)) {
        if (!gpuTexture) continue;
        gpuTexture.texture.destroy();
        this.ownedTextures.delete(gpuTexture.texture);
      }
      this.textureCache.delete(asset);
    }
  }

  private generateMipmaps(texture: GPUTexture, levels: number, srgb: boolean): void {
    const device = this.gpu.device;
    const pipeline = srgb ? this.mipmapSrgbPipeline : this.mipmapPipeline;
    const encoder = device.createCommandEncoder();
    for (let level = 1; level < levels; level++) {
      const source = texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
      const target = texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: source },
          { binding: 1, resource: this.mipmapSampler },
        ],
      });
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: target, loadOp: "clear", storeOp: "store" }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(3);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  }

  private createPixelTexture(pixel: readonly [number, number, number, number], format: GPUTextureFormat = "rgba8unorm"): GpuTexture {
    const texture = this.gpu.device.createTexture({
      size: [1, 1, 1],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    this.gpu.device.queue.writeTexture({ texture }, new Uint8Array(pixel), { bytesPerRow: 4 }, [1, 1, 1]);
    const result = {
      texture,
      view: texture.createView(),
      sampler: this.gpu.device.createSampler({ minFilter: "linear", magFilter: "linear" }),
    };
    this.ownedTextures.add(texture);
    return result;
  }

  private releaseUnusedMeshes(draws: Array<{ mesh: Mesh }>): void {
    const active = new Set(draws.map(({ mesh }) => mesh));
    for (const [mesh, buffers] of this.meshCache) {
      if (!active.has(mesh)) {
        this.destroyMeshBuffers(buffers);
        this.meshCache.delete(mesh);
      }
    }
  }

  private destroyMeshBuffers(buffers: GpuMesh): void {
    buffers.position.destroy();
    buffers.normal.destroy();
    buffers.uv.destroy();
    buffers.index.destroy();
    buffers.uniform.destroy();
  }

  private getDepthView(width: number, height: number): GPUTextureView {
    if (!this.depthTexture || width !== this.depthWidth || height !== this.depthHeight) {
      this.depthTexture?.destroy();
      this.depthWidth = width;
      this.depthHeight = height;
      this.depthTexture = this.gpu.device.createTexture({
        size: [width, height, 1],
        format: "depth24plus",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.depthView = this.depthTexture.createView();
    }
    return this.depthView!;
  }
}

export interface DeviceLossInfo {
  reason: "destroyed" | "unknown";
  message: string;
}

function alphaModeValue(material: Material): number {
  return material.alphaMode === "mask" ? 1 : material.alphaMode === "blend" ? 2 : 0;
}

function createShadowPipeline(
  device: GPUDevice,
  module: GPUShaderModule,
  layout: GPUPipelineLayout,
  cullMode: GPUCullMode,
): GPURenderPipeline {
  return device.createRenderPipeline({
    layout,
    vertex: {
      module,
      entryPoint: "vertexMain",
      buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }],
    },
    primitive: { topology: "triangle-list", cullMode },
    depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
  });
}

function createPbrPipeline(
  device: GPUDevice,
  module: GPUShaderModule,
  format: GPUTextureFormat,
  layout: GPUPipelineLayout,
  cullMode: GPUCullMode,
  depthWriteEnabled = true,
): GPURenderPipeline {
  return device.createRenderPipeline({
    layout,
    vertex: {
      module,
      entryPoint: "vertexMain",
      buffers: [
        { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] },
        { arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: "float32x3" }] },
        { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: "float32x2" }] },
      ],
    },
    fragment: {
      module,
      entryPoint: "fragmentMain",
      targets: [{
        format,
        blend: {
          color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        },
      }],
    },
    primitive: { topology: "triangle-list", cullMode },
    depthStencil: { format: "depth24plus", depthWriteEnabled, depthCompare: "less" },
  });
}

function orderForTransparency<T extends { mesh: Mesh; worldMatrix: Float32Array }>(
  draws: T[],
  cameraPosition: Vec3,
): T[] {
  const opaque: T[] = [];
  const transparent: T[] = [];
  for (const draw of draws) {
    (draw.mesh.material.alphaMode === "blend" ? transparent : opaque).push(draw);
  }
  transparent.sort((a, b) => distanceSquared(b.worldMatrix, cameraPosition) - distanceSquared(a.worldMatrix, cameraPosition));
  return opaque.concat(transparent);
}

function distanceSquared(matrix: Float32Array, point: Vec3): number {
  const x = matrix[12] - point[0];
  const y = matrix[13] - point[1];
  const z = matrix[14] - point[2];
  return x * x + y * y + z * z;
}
