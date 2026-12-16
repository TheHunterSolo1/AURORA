export type TextureFilter = "nearest" | "linear";
export type TextureAddressMode = "clamp-to-edge" | "repeat" | "mirror-repeat";
export interface TextureSamplerOptions {
    magFilter?: TextureFilter;
    minFilter?: TextureFilter;
    mipmapFilter?: TextureFilter;
    wrapS?: TextureAddressMode;
    wrapT?: TextureAddressMode;
}
export declare class TextureAsset {
    readonly image: ImageBitmap;
    readonly sampler: Required<TextureSamplerOptions>;
    constructor(image: ImageBitmap, sampler?: TextureSamplerOptions);
    static load(url: string, sampler?: TextureSamplerOptions, signal?: AbortSignal): Promise<TextureAsset>;
    dispose(): void;
}
