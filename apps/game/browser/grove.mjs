import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const meadow = process.argv.includes("--meadow");
const water = process.argv.includes("--water");
const dir = water
  ? "../../.workspace/l14"
  : meadow
    ? "../../.workspace/l13"
    : "../../.workspace/l12";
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
  const views = water
    ? {
        ridge: [
          [0, 2.65, 5.6],
          [0, 1.65, 0],
        ],
        sunset: [
          [9, 2.65, -38],
          [-23, 2.65, -42],
        ],
        crossing: [
          [1, 2.65, -13],
          [6, 0.35, -17],
        ],
        race: [
          [13.6, 2.5, -21],
          [10.6, 1.4, -26],
        ],
        cascade: [
          [11.7, 1.6, -26.9],
          [12.5, 1, -30.1],
        ],
        outlook: [
          [9, 2.65, -32.4],
          [9, 1.65, -38],
        ],
      }
    : meadow
      ? {
          ridge: [
            [0, 2.65, 5.6],
            [0, 1.65, 0],
          ],
          flowers: [
            [-1.6, 2.65, -2.4],
            [-1.6, 1.65, -8],
          ],
          outlook: [
            [9, 2.65, -32.4],
            [9, 1.65, -38],
          ],
        }
      : {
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
  const variants = water
    ? ["reduced", "full"]
    : meadow
      ? ["low", "high"]
      : ["blockout", "grove"];
  for (const variant of variants) {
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
      const effects =
        variant === "full" ? "high" : variant === "reduced" ? "low" : undefined;
      const detail = effects
        ? "high"
        : ["low", "high"].includes(variant)
          ? variant
          : undefined;
      const kit = variant !== "blockout" ? await loadGrove() : undefined;
      const view = mountViewport(
        document.querySelector("main"),
        () => createCliff(scene, layout, !effects, kit, detail, effects),
        () => {
          throw Error("graphics lost");
        },
      );
      view.scene.getObjectByName("Companion").visible = false;
      const wheel = view.scene.getObjectByName("Waterwheel");
      view.camera.fov = 48;
      view.camera.updateProjectionMatrix();
      window.frame = (eye, target, seconds = 1.2, reduced = false) => {
        view.environment?.(seconds, reduced, 0, 0);
        view.camera.position.set(...eye);
        view.camera.lookAt(...target);
        view.drawInitialFrame();
        return {
          matrix: view.camera.matrixWorld.toArray(),
          ...view.measure(),
          spray: view.scene.children.find((n) => n.isPoints)?.geometry
            .attributes.position.count,
        };
      };
      window.horizon = () => {
        // Isolate the sky so a distant silhouette cannot mask a seam.
        const hidden = view.scene.children.filter(
          (child) =>
            child.visible &&
            child.name !== "Veil" &&
            child !== view.cameraMount,
        );
        for (const child of hidden) child.visible = false;
        view.drawInitialFrame();
        const gl = view.canvas.getContext("webgl2"),
          pixels = new Uint8Array(8);
        gl.readPixels(
          gl.drawingBufferWidth / 2,
          gl.drawingBufferHeight / 2 - 1,
          1,
          2,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        for (const child of hidden) child.visible = true;
        view.drawInitialFrame();
        return [...pixels];
      };
      window.sweep = () =>
        new Promise((resolve) => {
          const start = performance.now(),
            samples = [];
          view.camera.position.set(9, 2.65, -38);
          view.setFrame((now) => {
            const progress = Math.min(1, Math.max(0, (now - start) / 8000));
            const a = 2 * Math.PI * progress;
            view.camera.lookAt(
              9 + Math.sin(a) * 6,
              1.45,
              -38 - Math.cos(a) * 6,
            );
            view.environment(progress * 8, false, 9, -38);
            wheel.rotation.x = -progress * 8 * 0.42;
            samples.push(now - start);
            if (progress === 1) {
              view.setFrame(null);
              resolve(samples);
            }
          });
        });
      window.wind = () => {
        const t = performance.now();
        view.setFrame((now) => view.environment((now - t) / 1000, false, 0, 0));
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
      return {
        solids: layout.solids,
        transforms,
        frames: {},
        grass: view.scene.getObjectByName("MeadowGrass")?.count,
      };
    }, variant);
    for (const [key, points] of Object.entries(views)) {
      const frame = await p.evaluate(
        (points) => window.frame(...points),
        points,
      );
      if (water && key === "sunset") {
        const rgba = await p.evaluate(() => window.horizon());
        assert.ok(rgba[0] > 200 && rgba[3] === 255 && rgba[7] === 255);
        for (let i = 0; i < 3; i++)
          assert.ok(Math.abs(rgba[i] - rgba[i + 4]) <= 2, JSON.stringify(rgba));
        frame.horizon = rgba;
      }
      if (variant === "grove" && key === "cascade") {
        frame.visibleStones = await p.evaluate(() => window.visibleStones());
        assert.ok(
          frame.visibleStones === 4,
          "all four stones should be visible at the cascade",
        );
      }
      runs[variant].frames[key] = frame;
      if (variant === variants[1])
        assert.deepEqual(frame.matrix, runs[variants[0]].frames[key].matrix);
      await p.waitForTimeout(420);
      await p.screenshot({ path: `${dir}/${variant}-${key}.png` });
    }
    if (water) {
      const photo = async (t, reduced) => {
        await p.evaluate(
          ([points, t, reduced]) => window.frame(...points, t, reduced),
          [views.cascade, t, reduced],
        );
        return p.screenshot();
      };
      assert.ok(!(await photo(0, false)).equals(await photo(0.4, false)));
      assert.ok((await photo(0, true)).equals(await photo(0.4, true)));
      await p.evaluate(() => window.wind());
      await p.waitForTimeout(1800);
      runs[variant].samples = await p.evaluate(() => window.sweep());
      assert.ok(runs[variant].samples.length > 30);
    }
    if (meadow) {
      const capture = async (seconds, reduced, name) => {
        await p.evaluate(
          ([points, seconds, reduced]) =>
            window.frame(...points, seconds, reduced),
          [views.flowers, seconds, reduced],
        );
        return p.screenshot({
          path: name ? `${dir}/${variant}-${name}.png` : undefined,
        });
      };
      assert.ok(
        !(await capture(0, false)).equals(await capture(1, false)),
        "wind must move grass",
      );
      assert.ok(
        (await capture(0, true, "reduced")).equals(await capture(1, true)),
        "reduced motion must still grass",
      );
    }
  }
  assert.deepEqual(runs[variants[0]].solids, runs[variants[1]].solids);
  if (water) {
    for (const key of Object.keys(views)) {
      const a = runs.reduced.frames[key],
        b = runs.full.frames[key];
      console.log(
        key,
        a.calls,
        b.calls,
        a.triangles,
        b.triangles,
        a.spray,
        b.spray,
      );
      assert.ok(a.spray < b.spray);
    }
  } else if (meadow) {
    assert.ok(runs.high.grass > runs.low.grass * 2.9);
    assert.deepEqual(runs.low.transforms, runs.high.transforms);
    for (const key of Object.keys(views)) {
      const a = runs.low.frames[key],
        b = runs.high.frames[key];
      console.log(
        key,
        a.calls,
        b.calls,
        b.calls - a.calls,
        a.triangles,
        b.triangles,
      );
      assert.ok(a.calls < b.calls);
    }
    await p.evaluate(() => window.wind());
    await p.waitForTimeout(4700);
  } else {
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
    assert.ok(
      transforms.FernBush.length > 0 && transforms.MossStone.length > 0,
    );
    await p.evaluate((points) => {
      window.frame(...points);
      window.turn();
    }, views.wheel);
    await p.waitForTimeout(4400);
    await p.screenshot({ path: `${dir}/turning.png` });
  }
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
