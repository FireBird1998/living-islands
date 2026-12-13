import type { Scene, Vector3 } from "three";
import { Group, PerspectiveCamera, WebGLRenderer } from "three";

export function mountViewport(
  host: HTMLElement,
  createStage: () => {
    scene: Scene;
    wake?: Vector3;
    setDetail?: (detail: "low" | "high") => void;
    dispose: () => void;
    environment?: (
      seconds: number,
      reduced: boolean,
      x: number,
      z: number,
    ) => void;
  },
  onLoss: () => void,
) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Training ground with a stone arch on a floating island",
  );
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) return null;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context, alpha: true });
  } catch {
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  renderer.shadowMap.enabled = true;
  const stage = createStage();
  const cameraMount = new Group();
  const camera = new PerspectiveCamera(38, 1, 0.1, 150);
  cameraMount.add(camera);
  stage.scene.add(cameraMount);

  function resize() {
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position
      .set(6.4, 7.5, 16)
      .multiplyScalar(Math.max(1, 1.39 / camera.aspect));
    camera.lookAt(0, -0.5, 0);
    camera.updateProjectionMatrix();
  }
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("resize", resize);
    canvas.removeEventListener("webglcontextlost", lost);
    renderer.setAnimationLoop(null);
    stage.dispose();
    renderer.dispose();
    if (!context?.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }
  function lost(event: Event) {
    event.preventDefault();
    dispose();
    onLoss();
  }
  canvas.addEventListener("webglcontextlost", lost);
  window.addEventListener("resize", resize);
  host.append(canvas);
  resize();
  let frame: ((now: number) => void) | null = null;
  renderer.setAnimationLoop((now) => {
    frame?.(now);
    renderer.render(stage.scene, camera);
  });
  return {
    cameraMount,
    camera,
    canvas,
    scene: stage.scene,
    wake: stage.wake,
    setDetail: stage.setDetail,
    environment: stage.environment,
    drawInitialFrame() {
      renderer.render(stage.scene, camera);
    },
    measure() {
      const { calls, triangles } = renderer.info.render;
      return {
        calls,
        triangles,
        width: canvas.width,
        heightPixels: canvas.height,
      };
    },
    dispose,
    setFrame(update: typeof frame) {
      frame = update;
    },
  };
}
