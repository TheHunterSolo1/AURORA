export declare class WebGPUContext {
    readonly device: GPUDevice;
    readonly context: GPUCanvasContext;
    readonly format: GPUTextureFormat;
    private constructor();
    static create(canvas: HTMLCanvasElement): Promise<WebGPUContext>;
    createBuffer(data: ArrayBufferView, usage: GPUBufferUsageFlags): GPUBuffer;
    destroy(): void;
}
