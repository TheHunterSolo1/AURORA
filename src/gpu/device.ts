export class WebGPUContext {
  readonly device: GPUDevice;
  readonly context: GPUCanvasContext;
  readonly format: GPUTextureFormat;

  private constructor(device: GPUDevice, context: GPUCanvasContext, format: GPUTextureFormat) {
    this.device = device;
    this.context = context;
    this.format = format;
  }

  static async create(canvas: HTMLCanvasElement): Promise<WebGPUContext> {
    if (!("gpu" in navigator)) {
      throw new Error("WebGPU is not available in this browser. Use a current Safari, Chrome, or Edge release on supported hardware.");
    }
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" })
      ?? await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("No compatible WebGPU adapter was found on this device.");
    const device = await adapter.requestDevice();
    const context = canvas.getContext("webgpu");
    if (!context) {
      device.destroy();
      throw new Error("The browser could not create a WebGPU canvas context.");
    }
    const format = navigator.gpu.getPreferredCanvasFormat();
    try {
      context.configure({ device, format, alphaMode: "opaque" });
    } catch (error) {
      device.destroy();
      throw new Error("The browser could not configure the WebGPU canvas context.", { cause: error });
    }
    return new WebGPUContext(device, context, format);
  }

  createBuffer(data: ArrayBufferView, usage: GPUBufferUsageFlags): GPUBuffer {
    const buffer = this.device.createBuffer({
      size: alignTo(data.byteLength, 4),
      usage,
      mappedAtCreation: true,
    });
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
    return buffer;
  }

  destroy(): void {
    this.device.destroy();
  }
}

function alignTo(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}
