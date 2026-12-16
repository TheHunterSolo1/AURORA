export type TextureFilter = "nearest" | "linear";
export type TextureAddressMode = "clamp-to-edge" | "repeat" | "mirror-repeat";

export interface TextureSamplerOptions {
  magFilter?: TextureFilter;
  minFilter?: TextureFilter;
  mipmapFilter?: TextureFilter;
  wrapS?: TextureAddressMode;
  wrapT?: TextureAddressMode;
}

export class TextureAsset {
  readonly image: ImageBitmap;
  readonly sampler: Required<TextureSamplerOptions>;

  constructor(image: ImageBitmap, sampler: TextureSamplerOptions = {}) {
    if (image.width === 0 || image.height === 0) throw new RangeError("Texture image dimensions must be non-zero.");
    if (![undefined, "nearest", "linear"].includes(sampler.magFilter) ||
      ![undefined, "nearest", "linear"].includes(sampler.minFilter) ||
      ![undefined, "nearest", "linear"].includes(sampler.mipmapFilter) ||
      ![undefined, "clamp-to-edge", "repeat", "mirror-repeat"].includes(sampler.wrapS) ||
      ![undefined, "clamp-to-edge", "repeat", "mirror-repeat"].includes(sampler.wrapT)) {
      throw new TypeError("Texture sampler contains an unsupported filter or address mode.");
    }
    this.image = image;
    this.sampler = {
      magFilter: sampler.magFilter ?? "linear",
      minFilter: sampler.minFilter ?? "linear",
      mipmapFilter: sampler.mipmapFilter ?? "linear",
      wrapS: sampler.wrapS ?? "repeat",
      wrapT: sampler.wrapT ?? "repeat",
    };
  }

  static async load(url: string, sampler: TextureSamplerOptions = {}, signal?: AbortSignal): Promise<TextureAsset> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Failed to load texture "${url}": ${response.status} ${response.statusText}`);
    const blob = await response.blob();
    try {
      return new TextureAsset(await createImageBitmap(blob), sampler);
    } catch (error) {
      throw new Error(`Failed to decode texture "${url}".`, { cause: error });
    }
  }

  dispose(): void {
    this.image.close();
  }
}
