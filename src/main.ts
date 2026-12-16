import "./styles.css";
import { Aurora } from "./api/index.ts";
import { rotationY, translation, multiply } from "./core/math.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#aurora-canvas");
const status = document.querySelector<HTMLDivElement>("#engine-status");
const fpsReadout = document.querySelector<HTMLSpanElement>("#fps-readout");

if (!canvas || !status || !fpsReadout) {
  throw new Error("AURORA could not find its required canvas or status elements.");
}

async function start(
  canvas: HTMLCanvasElement,
  status: HTMLDivElement,
  fpsReadout: HTMLSpanElement,
): Promise<void> {
  try {
    const renderer = await Aurora.createRenderer(canvas);
    let stopped = false;
    renderer.onGPUError = (message) => {
      stopped = true;
      reportError(status, `WebGPU error: ${message}`);
    };
    renderer.onDeviceLost = ({ reason, message }) => {
      stopped = true;
      reportError(status, `WebGPU device lost (${reason}): ${message || "No additional details."}`);
    };
    const scene = Aurora.createScene();
    const camera = Aurora.createCamera();
    const light = Aurora.createDirectionalLight();
    const knot = Aurora.createMesh(Aurora.generateGeometry("torusKnot", { segments: 400, radialSegments: 24, tubeRadius: 0.2 }));
    knot.material = Aurora.createMaterial({ baseColor: "#b7c9dd", metallic: 0.82, roughness: 0.24 });
    const ground = Aurora.createMesh(Aurora.generateGeometry("plane"));
    ground.modelMatrix.set(translation(0, -1.05, 0));
    ground.material = Aurora.createMaterial({ baseColor: "#222b38", metallic: 0.18, roughness: 0.72 });
    scene.add(ground).add(knot);

    const resizeObserver = new ResizeObserver(() => renderer.resize(canvas));
    resizeObserver.observe(canvas);
    status.textContent = "WEBGPU READY  ·  DIRECTIONAL SHADOWS ACTIVE";
    status.classList.add("ready");
    const frame = (now: number): void => {
      if (stopped) return;
      knot.modelMatrix.set(multiply(translation(0, 0.1, 0), rotationY(now * 0.00022)));
      try {
        const fps = Aurora.render(renderer, scene, camera, light);
        if (fps !== undefined) fpsReadout.textContent = `${fps} FPS`;
      } catch (error) {
        stopped = true;
        reportError(status, error instanceof Error ? error.message : "An unknown error interrupted rendering.");
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    window.addEventListener("pagehide", () => {
      resizeObserver.disconnect();
      renderer.destroy();
    }, { once: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "An unknown error prevented WebGPU initialization.";
    reportError(status, message);
  }
}

void start(canvas, status, fpsReadout);

function reportError(status: HTMLDivElement, message: string): void {
  status.textContent = message;
  status.classList.remove("ready");
  status.classList.add("error");
  document.querySelector("#gpu-readout")!.textContent = "UNAVAILABLE";
  console.error("AURORA rendering failed:", message);
}
