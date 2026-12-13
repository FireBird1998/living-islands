import {
  Box3,
  BoxGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mountViewport } from "../src/rendering/viewport";

function guide() {
  const scene = new Scene();
  const block = new BoxGeometry();
  const ink = new MeshBasicMaterial({ color: 0x9be2cf });
  function mark(x: number, y: number, w: number, h: number) {
    const mesh = new Mesh(block, ink);
    mesh.position.set(x, y, 0.1);
    mesh.scale.set(w, h, 0.001);
    scene.add(mesh);
  }
  // Align guide and post's front face at the same depth.
  mark(0.38, 0.5, 0.006, 1);
  for (let i = 0; i <= 10; i++) {
    const width = i % 5 === 0 ? 0.12 : 0.06;
    mark(0.38 - width / 2, i / 10, width, 0.005);
  }
  for (const y of [0, 1]) mark(-0.02, y, 0.8, 0.003);
  const light = new DirectionalLight(0xfff0dc, 2.5);
  light.position.set(-2, 4, 5);
  scene.add(light, new HemisphereLight(0xffffff, 0xa0cafc, 1.25));
  return {
    scene,
    dispose() {
      scene.traverse((node) => {
        if (node instanceof Mesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
      scene.clear();
    },
  };
}

async function measure(host: HTMLElement, output: HTMLOutputElement) {
  function fail(reason: string) {
    output.textContent = reason;
    output.dataset.error = reason;
  }
  const view = mountViewport(host, guide, () => fail("WebGL context lost"));
  if (!view) return fail("WebGL 2 unavailable");
  view.canvas.setAttribute("aria-label", "Scale post beside the metre guide");
  view.camera.position.set(0, 0.5, 2.25);
  view.camera.lookAt(0, 0.5, 0);
  const broken = location.search === "?broken";
  const url = broken ? "/broken.glb" : "/reference.glb";
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    const model = await new GLTFLoader().parseAsync(bytes, "");
    const bounds = new Box3().setFromObject(model.scene, true);
    const height = bounds.getSize(new Vector3()).y;
    if (
      !Number.isFinite(height) ||
      Math.abs(height - 1) > 0.0001 ||
      Math.abs(bounds.min.y) > 0.0001
    )
      throw new Error("Expected a one-metre post on the ground");
    const mesh = model.scene.getObjectByName("ScalePost");
    if (!(mesh instanceof Mesh)) throw new Error("Missing ScalePost mesh");
    let modelDraws = 0;
    mesh.onAfterRender = () => {
      modelDraws++;
    };
    view.scene.add(model.scene);
    // Collect only frames drawn with the loaded model.
    let previous: number | undefined;
    let firstDrawMs = 0;
    const samples: number[] = [];
    view.setFrame((time) => {
      if (previous === undefined) {
        previous = time;
        return;
      }
      if (!firstDrawMs) firstDrawMs = performance.now();
      samples.push(time - previous);
      previous = time;
      if (samples.length === 60) {
        view.setFrame(null);
        const metrics = view.measure();
        output.textContent = `ScalePost · ${height.toFixed(3)} m · ${bytes.byteLength} bytes · ${metrics.calls} draws`;
        output.dataset.result = JSON.stringify({
          height,
          firstDrawMs,
          modelDraws,
          bytes: bytes.byteLength,
          ...metrics,
          samples,
        });
      }
    });
  } catch (error) {
    view.dispose();
    fail(
      `Cannot load ${url}. Re-export the scale reference. ${error instanceof Error ? error.message : "Invalid GLB"}`,
    );
  }
}
const host = document.getElementById("stage"),
  output = document.querySelector("output");
if (host && output) void measure(host, output);
