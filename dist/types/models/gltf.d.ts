import { Scene } from "../core/scene.ts";
export declare function loadGLTF(source: string | ArrayBuffer, options?: {
    baseUrl?: string;
    signal?: AbortSignal;
}): Promise<Scene>;
