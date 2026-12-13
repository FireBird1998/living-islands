import { createRoot, useFrame } from "@react-three/fiber";
import { createElement, useLayoutEffect } from "react";
import {
  CatmullRomCurve3,
  PerspectiveCamera,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import hero from "../assets/explorer.glb?url";
import fox from "../assets/lumi.glb?url";
import program from "../src/fixtures/first-light.openui?raw";
import { createCliff } from "../src/rendering/cliff";
import { createExplorer } from "../src/rendering/explorer";
import { loadGrove } from "../src/rendering/grove";
import { createLumi } from "../src/rendering/lumi";
import { loadVisitor } from "../src/rendering/visitor";
import { cliffLayout } from "../src/simulation/cliff-layout";
import { activateFirstLight } from "../src/world/first-light";

const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
const canvas = document.querySelector("canvas");
const query = new URLSearchParams(location.search);
function Stage({ update, resolve }) {
  useFrame(update);
  useLayoutEffect(() => {
    resolve();
  }, [resolve]);
  return null;
}
async function compare() {
  const loader = new GLTFLoader();
  const sceneData = activateFirstLight(null, program, 0).active.scenario;
  const layout = cliffLayout(sceneData);
  const [grove, player, lumi, visitor] = await Promise.all([
    loadGrove(),
    loader.loadAsync(hero).then(createExplorer),
    loader.loadAsync(fox).then(createLumi),
    loadVisitor(sceneData),
  ]);
  const stage = createCliff(sceneData, layout, false, grove, "high", "high");
  const { scene } = stage;
  scene.getObjectByName("Companion").visible = false;
  scene.add(player.root, lumi.root, visitor.root);
  const wheel = scene.getObjectByName("Waterwheel");
  const size = { width: innerWidth, height: innerHeight, top: 0, left: 0 };
  const camera = new PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 150);
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  gl.setSize(innerWidth, innerHeight);
  gl.shadowMap.enabled = true;
  const route = new CatmullRomCurve3(
    layout.trail.slice(1).map(([x, z]) => new Vector3(x, 0.015, z)),
  );
  const frames = 240;
  let i = 0,
    updates = 0;
  const position = new Vector3();
  const pose = { x: -1, z: 0, heading: Math.PI, travelled: 0, clip: "Wait" };
  // A fixed camera rail isolates frame dispatch, independent of machine speed.
  // The playable test measures real movement and collision separately.
  function update() {
    updates++;
    route.getPointAt(Math.min(1, i / 195), position);
    const { x, z } = position;
    camera.position.set(x, 2.665, z + 5.6);
    camera.lookAt(x, 1.665, z);
    stage.environment(i / 60, false, x, z);
    wheel.rotation.x = -i * 0.007;
    const distance = i ? position.distanceTo(player.root.position) : 0;
    player.root.position.copy(position);
    player.animate(distance, true, 1 / 60, false, 0, false);
    pose.x = x - 1.12;
    pose.z = z;
    pose.travelled += distance;
    pose.clip = distance ? "Follow" : "Wait";
    lumi.show(pose, pose, 1, 1 / 60, false, false);
    visitor.show(
      i < 170
        ? undefined
        : { elapsed: 270 + (i - 170) * 3, cue: "bank", start: 0 },
      0,
    );
  }
  let render = () => {
    update();
    gl.render(scene, camera);
  };
  if (query.has("fiber")) {
    const root = createRoot(canvas);
    await root.configure({
      gl,
      camera,
      scene,
      dpr: 1,
      flat: true,
      size,
      frameloop: "never",
      shadows: { enabled: true, type: gl.shadowMap.type },
    });
    await new Promise((resolve) => {
      const store = root.render(createElement(Stage, { update, resolve }));
      render = () => store.getState().advance(i / 60);
    });
  }
  const samples = [];
  for (i = 0; i < frames; i++) {
    const stamp = await next();
    const start = performance.now();
    render();
    samples.push([
      stamp,
      performance.now() - start,
      gl.info.render.calls,
      gl.info.render.triangles,
    ]);
  }
  if (updates !== frames) throw Error(`Missed stage update ${updates}`);
  return {
    samples,
    width: canvas.width,
    height: canvas.height,
    memory: gl.info.memory,
    programs: gl.info.programs.length,
  };
}
async function material() {
  const {
    WebGPURenderer,
    MeshBasicNodeMaterial,
    Mesh,
    PlaneGeometry,
    OrthographicCamera,
    Scene,
  } = await import("three/webgpu");
  const { color, mix, uv } = await import("three/tsl");
  const forceWebGL = query.has("webgl");
  const gl = new WebGPURenderer({ canvas, forceWebGL });
  try {
    await gl.init();
    const scene = new Scene(),
      camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
    camera.position.z = 2;
    const ink = new MeshBasicNodeMaterial();
    ink.colorNode = mix(color(0x185865), color(0xffc461), uv().y);
    scene.add(new Mesh(new PlaneGeometry(2, 2), ink));
    gl.setSize(256, 256);
    gl.render(scene, camera);
    await next();
    await next();
    return {
      backend: gl.backend.isWebGPUBackend ? "WebGPU" : "WebGL2",
      forceWebGL,
    };
  } catch (error) {
    return { forceWebGL, error: String(error) };
  }
}
window.result = query.has("material") ? material() : compare();
