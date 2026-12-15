import { WebGPUContext } from "../gpu/device";
import type { Vec3 } from "../core/math";
import { Camera, Scene } from "../core/scene";
import { DirectionalLight } from "../lighting/directional-light";
import type { Mesh } from "../materials/material";
import { pbrShader, shadowShader } from "../shaders/shaders";

interface GpuMesh {
  position: GPUBuffer;
  normal: GPUBuffer;
  index: GPUBuffer;
  uniform: GPUBuffer;
  shadowBindGroup: GPUBindGroup;
  pbrBindGroup: GPUBindGroup;
  indexCount: number;
}

export class Renderer {
  private readonly gpu: WebGPUContext;
  private readonly shadowTexture: GPUTexture;
  private readonly shadowView: GPUTextureView;
  private readonly shadowSampler: GPUSampler;
  private readonly shadowPipeline: GPURenderPipeline;
  private readonly pbrPipeline: GPURenderPipeline;
  private readonly meshCache = new WeakMap<Mesh, GpuMesh>();
  private readonly shadowSize = 2048;
  private depthTexture: GPUTexture | undefined;
  private depthWidth = 0;
  private depthHeight = 0;
  private frameCount = 0;
  private fpsStart = performance.now();

  private constructor(canvas: HTMLCanvasElement, gpu: WebGPUContext) {
    this.gpu = gpu;
    const device = gpu.device;
    this.shadowTexture = device.createTexture({
      size: [this.shadowSize, this.shadowSize, 1],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    this.shadowView = this.shadowTexture.createView();
    this.shadowSampler = device.createSampler({ compare: "less-equal" });
    const shadowModule = device.createShaderModule({ code: shadowShader });
    const pbrModule = device.createShaderModule({ code: pbrShader });
    this.shadowPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: shadowModule,
        entryPoint: "vertexMain",
        buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }],
      },
      primitive: { topology: "triangle-list", cullMode: "back" },
      depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.pbrPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: pbrModule,
        entryPoint: "vertexMain",
        buffers: [
          { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] },
          { arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: "float32x3" }] },
        ],
      },
      fragment: {
        module: pbrModule,
        entryPoint: "fragmentMain",
        targets: [{ format: gpu.format }],
      },
      primitive: { topology: "triangle-list", cullMode: "back" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.resize(canvas);
  }

  static async create(canvas: HTMLCanvasElement): Promise<Renderer> {
    const gpu = await WebGPUContext.create(canvas);
    try {
      return new Renderer(canvas, gpu);
    } catch (error) {
      gpu.destroy();
      throw error;
    }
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
    const { device } = this.gpu;
    const canvas = this.gpu.context.canvas as HTMLCanvasElement;
    this.resize(canvas);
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
    shadowPass.setPipeline(this.shadowPipeline);
    for (const mesh of scene.meshes) {
      const buffers = this.getMeshBuffers(mesh);
      this.writeUniforms(mesh, buffers, camera.position, light, viewProjection, lightViewProjection);
      shadowPass.setBindGroup(0, buffers.shadowBindGroup);
      shadowPass.setVertexBuffer(0, buffers.position);
      shadowPass.setIndexBuffer(buffers.index, "uint32");
      shadowPass.drawIndexed(buffers.indexCount);
    }
    shadowPass.end();

    const depthTexture = this.getDepthTexture(canvas.width, canvas.height);
    const colorView = this.gpu.context.getCurrentTexture().createView();
    const renderPass = encoder.beginRenderPass({
      colorAttachments: [{
        view: colorView,
        clearValue: { r: 0.024, g: 0.033, b: 0.05, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: depthTexture.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    renderPass.setPipeline(this.pbrPipeline);
    for (const mesh of scene.meshes) {
      const buffers = this.getMeshBuffers(mesh);
      this.writeUniforms(mesh, buffers, camera.position, light, viewProjection, lightViewProjection);
      renderPass.setBindGroup(0, buffers.pbrBindGroup);
      renderPass.setVertexBuffer(0, buffers.position);
      renderPass.setVertexBuffer(1, buffers.normal);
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
    this.shadowTexture.destroy();
    this.depthTexture?.destroy();
    this.gpu.destroy();
  }

  private getMeshBuffers(mesh: Mesh): GpuMesh {
    const cached = this.meshCache.get(mesh);
    if (cached) return cached;
    const { device } = this.gpu;
    const uniform = device.createBuffer({ size: 288, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const buffers: GpuMesh = {
      position: this.gpu.createBuffer(mesh.geometry.positions, GPUBufferUsage.VERTEX),
      normal: this.gpu.createBuffer(mesh.geometry.normals, GPUBufferUsage.VERTEX),
      index: this.gpu.createBuffer(mesh.geometry.indices, GPUBufferUsage.INDEX),
      uniform,
      shadowBindGroup: device.createBindGroup({
        layout: this.shadowPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniform } }],
      }),
      pbrBindGroup: device.createBindGroup({
        layout: this.pbrPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: this.shadowView },
          { binding: 2, resource: this.shadowSampler },
        ],
      }),
      indexCount: mesh.geometry.indices.length,
    };
    this.meshCache.set(mesh, buffers);
    return buffers;
  }

  private writeUniforms(mesh: Mesh, buffers: GpuMesh, cameraPosition: Vec3, light: DirectionalLight, viewProjection: Float32Array, lightViewProjection: Float32Array): void {
    const data = new Float32Array(68);
    data.set(mesh.modelMatrix, 0);
    data.set(viewProjection, 16);
    data.set(lightViewProjection, 32);
    data.set([cameraPosition[0], cameraPosition[1], cameraPosition[2], 1], 48);
    data.set([light.direction[0], light.direction[1], light.direction[2], light.intensity], 52);
    data.set([...mesh.material.color, 1], 56);
    data.set([...light.color, 1], 60);
    data.set([mesh.material.metallic, mesh.material.roughness, 0, 0], 64);
    this.gpu.device.queue.writeBuffer(buffers.uniform, 0, data);
  }

  private getDepthTexture(width: number, height: number): GPUTexture {
    if (!this.depthTexture || width !== this.depthWidth || height !== this.depthHeight) {
      this.depthTexture?.destroy();
      this.depthWidth = width;
      this.depthHeight = height;
      this.depthTexture = this.gpu.device.createTexture({
        size: [width, height, 1],
        format: "depth24plus",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }
    return this.depthTexture;
  }
}
