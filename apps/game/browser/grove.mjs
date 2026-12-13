import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = "../../.workspace/l12";
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch(
    process.env.LOCAL_CHROME
      ? { channel: "chrome", args: ["--enable-gpu"] }
      : { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  );
  const viewport = { width: 1280, height: 720 };
  const p = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const url = server.resolvedUrls.local[0];
  const build = (
    await (await p.request.get(`${url}workbench.html`)).text()
  ).match(/id="build">([a-f0-9]{12})</)?.[1];
  assert.ok(build);
  const views = {
    ridge: [
      [0, 2.65, 5.6],
      [0, 1.65, 0],
    ],
    bridge: [
      [1, 2.65, -6.4],
      [1, 1.65, -12],
    ],
    doorway: [
      [5, 2.65, -16.4],
      [7, 1.65, -23],
    ],
    wheel: [
      [13.5, 2.52, -21],
      [9.2, 1.91, -26],
    ],
    cascade: [
      [12, 1.9, -25.6],
      [12.5, 0.7, -30.1],
    ],
    woodland: [
      [-1, 2.65, -20],
      [-6, 1.65, -27],
    ],
  };
  const runs = {};
  await p.route("**/study.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><link rel="icon" href="data:,"><style>body{margin:0;background:linear-gradient(#70bedf,#ffecca 32%,#b8d4ed 58%,#819acd)} main{height:100vh}</style><main></main>',
    }),
  );
  for (const variant of ["blockout", "grove"]) {
    await p.goto(`${url}study.html`);
    runs[variant] = await p.evaluate(async (variant) => {
      const { Raycaster, Vector3 } = await import(
        "/node_modules/three/build/three.module.js"
      );
      const { createCliff } = await import("/src/rendering/cliff.ts");
      const { loadGrove } = await import("/src/rendering/grove.ts");
      const { activateFirstLight } = await import("/src/world/first-light.ts");
      const { cliffLayout } = await import("/src/simulation/cliff-layout.ts");
      const { mountViewport } = await import("/src/rendering/viewport.ts");
      const source = await (
        await fetch("/src/fixtures/first-light.openui")
      ).text();
      const scene = activateFirstLight(null, source, 0).active.scenario,
        layout = cliffLayout(scene);
      const kit = variant === "grove" ? await loadGrove() : undefined;
      const view = mountViewport(
        document.querySelector("main"),
        () => createCliff(scene, layout, true, kit),
        () => {
          throw Error("graphics lost");
        },
      );
      view.scene.getObjectByName("Companion").visible = false;
      const wheel = view.scene.getObjectByName("Waterwheel");
      view.camera.fov = 48;
      view.camera.updateProjectionMatrix();
      window.frame = (eye, target) => {
        view.camera.position.set(...eye);
        view.camera.lookAt(...target);
        view.drawInitialFrame();
        return { matrix: view.camera.matrixWorld.toArray(), ...view.measure() };
      };
      window.visibleStones = () => {
        const ray = new Raycaster();
        const seen = new Set();
        for (const mesh of view.scene.children.filter(
          (n) => n.name === "MossStone",
        )) {
          const pos = mesh.position.clone();
          for (const height of [0.1, 0.2, 0.35]) {
            const ndc = new Vector3(pos.x, height, pos.z).project(view.camera);
            if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) continue;
            ray.setFromCamera(ndc, view.camera);
            if (ray.intersectObjects(view.scene.children)[0]?.object === mesh)
              seen.add(mesh);
          }
        }
        return seen.size;
      };
      window.turn = () => {
        view.setFrame((time) => {
          wheel.rotation.x = -time * 0.00042;
        });
      };
      const transforms = {};
      for (const name of [
        "MillHouse",
        "Waterwheel",
        "Footbridge",
        "GroveTree",
        "FernBush",
        "MossStone",
      ]) {
        transforms[name] = view.scene.children
          .filter((n) => n.name === name)
          .map((n) => n.position.toArray());
      }
      return { solids: layout.solids, transforms, frames: {} };
    }, variant);
    for (const [key, points] of Object.entries(views)) {
      const frame = await p.evaluate(
        (points) => window.frame(...points),
        points,
      );
      if (variant === "grove" && key === "cascade") {
        frame.visibleStones = await p.evaluate(() => window.visibleStones());
        assert.ok(
          frame.visibleStones === 4,
          "all four stones should be visible at the cascade",
        );
      }
      runs[variant].frames[key] = frame;
      if (variant === "grove")
        assert.deepEqual(frame.matrix, runs.blockout.frames[key].matrix);
      await p.waitForTimeout(420);
      await p.screenshot({ path: `${dir}/${variant}-${key}.png` });
    }
  }
  assert.deepEqual(runs.grove.solids, runs.blockout.solids);
  const { solids, transforms } = runs.grove;
  for (const [kind, id] of [
    ["deck", "Footbridge"],
    ["wheel", "Waterwheel"],
    ["cottage", "MillHouse"],
    ["trunk", "GroveTree"],
  ]) {
    assert.deepEqual(
      transforms[id],
      solids
        .filter((s) => s.kind === kind)
        .map((s) => [s.x, kind === "wheel" ? s.y : 0, s.z]),
    );
  }
  assert.ok(transforms.FernBush.length > 0 && transforms.MossStone.length > 0);
  await p.evaluate((points) => {
    window.frame(...points);
    window.turn();
  }, views.wheel);
  await p.waitForTimeout(4400);
  await p.screenshot({ path: `${dir}/turning.png` });
  assert.deepEqual(errors, []);
  const report = {
    build,
    commit:
      process.env.LI_GAME_REVISION ??
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    catalogue: JSON.parse(await readFile("assets/grove/grove.json", "utf8")),
    browser: browser.version(),
    machine: cpus()[0].model,
    os: [platform(), release()],
    viewport,
    seed: 42,
    views,
    runs,
  };
  await writeFile(`${dir}/compared.json`, JSON.stringify(report, null, 2));
  const video = p.video();
  await p.close();
  await video.saveAs(`${dir}/study.webm`);
  await video.delete();
  console.log("Scenery compared", build);
} finally {
  await browser?.close();
  await server.close();
}
