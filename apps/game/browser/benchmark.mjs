import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { build, preview } from "vite";

const startup = process.argv.includes("--startup");
const dir = startup ? "../../.workspace/l21/startup" : "../../.workspace/l21";
await mkdir(dir, { recursive: true });
const quick = process.argv.includes("--quick");
const runs = quick ? 1 : 3;
const viewport = { width: 1920, height: 1080 };
const outDir = `${dir}/fixture`;
const root = process.cwd();
const commit =
  process.env.LI_GAME_REVISION ??
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const key = createHash("sha256");
// Instrument only the isolated comparison build. Fail if an insertion
// point changed rather than silently publishing zero timings.
function probe() {
  return {
    name: "measure-frame",
    enforce: "pre",
    transform(source, id) {
      // Keep automation active without narrowing the canvas for the inspector.
      if (id.endsWith("/src/workbench/inspector.css"))
        return `${source}\n.inspecting{--dock:0px!important} #inspector{visibility:hidden}`;
      if (!id.startsWith(`${root}/src/`)) return;
      let code = source;
      function wrap(statement, before, after) {
        assert.equal(code.split(statement).length, 2, statement);
        code = code.replace(statement, `${before}\n${statement}\n${after}`);
      }
      if (id.endsWith("/play/course.ts")) {
        wrap(
          "const { alpha, dropped } = session.frame(now, step);",
          "const begin = performance.now();",
          "globalThis.simMs = performance.now()-begin;",
        );
      }
      if (id.endsWith("/rendering/viewport.ts")) {
        wrap(
          "frame?.(now);",
          "const begin=performance.now();",
          "const submit=performance.now();",
        );
        const call = "renderer.render(stage.scene, camera);";
        assert.ok(code.includes(call));
        code = code.replace(
          call,
          `${call}
 const end=performance.now();
 const {render, memory, programs}=renderer.info;
 globalThis.recordFrame?.(canvas,now,submit-begin,end-submit,render,memory,programs.length,cameraMount.position);`,
        );
      }
      if (code !== source) return code;
    },
  };
}
const config = {
  configFile: false,
  mode: "benchmark",
  plugins: [probe()],
  define: { "import.meta.env.DEV": "true" },
  build: {
    outDir,
    rollupOptions: { input: ["cliff.html", "browser/compare.html"] },
  },
  logLevel: "error",
};
const { output } = await build(config);
for (const file of output)
  key
    .update(file.fileName)
    .update(file.type === "chunk" ? file.code : file.source);
const buildId = key.digest("hex").slice(0, 16);
const server = await preview({
  ...config,
  preview: {
    host: "127.0.0.1",
    port: 0,
    headers: { "Cache-Control": "public,max-age=900" },
  },
});
const base = server.resolvedUrls.local[0];
let browser;
function stats(input) {
  const a = [...input].sort((x, y) => x - y);
  assert.ok(a.length > 0 && a.every(Number.isFinite));
  return [0.5, 0.95, 0.99, 1].map(
    (q) => +a[Math.ceil(q * a.length) - 1].toFixed(3),
  );
}
function intervals(a) {
  return stats(a.slice(1).map((f, i) => f[0] - a[i][0]));
}
const report = {
  commit,
  buildId,
  seed: 42,
  mode: quick ? "smoke" : "measured",
  cpu: cpus()[0].model,
  os: [platform(), release()],
  viewport,
  renderer: [],
  loads: [],
  walks: [],
  materials: [],
  errors: [],
};
const save = async () =>
  writeFile(`${dir}/benchmark.json`, JSON.stringify(report, null, 2));
async function fresh() {
  const p = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => report.errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  return p;
}
async function shots(a, b) {
  const p = await fresh();
  try {
    return await p.evaluate(
      async (data) => {
        const imgs = await Promise.all(
          data.map(async (src) => {
            const img = new Image();
            img.src = `data:image/png;base64,${src}`;
            await img.decode();
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            return ctx.getImageData(0, 0, c.width, c.height).data;
          }),
        );
        let maximum = 0,
          sum = 0,
          above = 0;
        for (let i = 0; i < imgs[0].length; i += 4) {
          let largest = 0;
          for (let j = 0; j < 3; j++) {
            const d = Math.abs(imgs[0][i + j] - imgs[1][i + j]);
            largest = Math.max(largest, d);
            sum += d;
          }
          maximum = Math.max(maximum, largest);
          if (largest > 3) above++;
        }
        return {
          maximum,
          mean: (sum * 4) / (imgs[0].length * 3),
          pixelsOverThree: above,
        };
      },
      [a, b].map((v) => v.toString("base64")),
    );
  } finally {
    await p.close();
  }
}
async function comparisons() {
  const captures = {};
  for (let i = quick ? 1 : 0; i <= runs; i++) {
    for (const name of i % 2 ? ["direct", "fiber"] : ["fiber", "direct"]) {
      const p = await fresh();
      try {
        await p.goto(`${base}browser/compare.html?${name}`);
        const r = await p.evaluate(() => window.result);
        assert.equal(r.width, viewport.width);
        assert.equal(r.height, viewport.height);
        const summary = {
          frame: intervals(r.samples),
          cpu: stats(r.samples.map((s) => s[1])),
          draws: r.samples[0].slice(2),
        };
        console.log(name, i, summary);
        if (i === 1)
          captures[name] = await p.screenshot({ path: `${dir}/${name}.png` });
        report.renderer.push({ name, i, summary, ...r });
        await save();
      } finally {
        await p.close();
      }
    }
  }
  const first = report.renderer[0].samples.map((s) => s.slice(2));
  for (const r of report.renderer)
    assert.deepEqual(
      r.samples.map((s) => s.slice(2)),
      first,
    );
  report.sceneDiff = await shots(captures.direct, captures.fiber);
  console.log("Scene delta", report.sceneDiff);
  for (const name of ["webgl", "webgpu"]) {
    const p = await fresh();
    try {
      await p.goto(`${base}browser/compare.html?material&${name}`);
      const result = await p.evaluate(() => window.result);
      const available =
        result.backend === (name === "webgpu" ? "WebGPU" : "WebGL2");
      report.materials.push({ name, available, ...result });
      console.log("Material", result);
      if (available)
        captures[name] = await p
          .locator("canvas")
          .screenshot({ path: `${dir}/${name}.png` });
    } finally {
      await p.close();
    }
  }
  if (captures.webgl && captures.webgpu)
    report.materialDiff = await shots(captures.webgl, captures.webgpu);
  await save();
}
function instrument() {
  window.samples = [];
  window.compile = [];
  window.compileMs = 0;
  const proto = WebGL2RenderingContext.prototype;
  for (const method of ["compileShader", "linkProgram"]) {
    const fn = proto[method];
    proto[method] = function (...args) {
      const begin = performance.now();
      const result = fn.apply(this, args);
      const elapsed = performance.now() - begin;
      window.compileMs += elapsed;
      window.compile.push([method, elapsed, begin]);
      return result;
    };
  }
  let origin;
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "KeyW" && !window.keydown)
        window.keydown = performance.now();
    },
    true,
  );
  window.recordFrame = (
    canvas,
    now,
    update,
    submit,
    r,
    m,
    programs,
    position,
  ) => {
    // The camera mount follows the interpolated character. Simulation
    // coordinates alone can report movement one presented frame early.
    if (!window.keydown) origin = { x: position.x, z: position.z };
    else if (
      origin &&
      !window.moved &&
      Math.hypot(position.x - origin.x, position.z - origin.z) > 0.04
    )
      window.moved = performance.now();
    const pose = JSON.parse(canvas.dataset.pose ?? "null");
    if (!pose) return;
    const { tick, sessionId, x, z, paused, droppedTicks } = pose;
    window.samples.push([
      now,
      update,
      submit,
      r.calls,
      r.triangles,
      window.simMs,
      tick,
      sessionId,
      x,
      z,
      paused,
      droppedTicks,
      m.geometries,
      m.textures,
      programs,
    ]);
  };
}
async function route() {
  const page = await fresh();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await page.addInitScript(instrument);
  const url = `${base}cliff.html?seed=42&trace&inspect`;
  const pose = page.locator("canvas[data-pose]");
  for (let attempt = 1; attempt <= runs; attempt++)
    for (const [speed, latency] of [
      [100, 40],
      [10, 100],
    ]) {
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency,
        downloadThroughput: speed * 125000,
        uploadThroughput: speed * 125000,
      });
      await cdp.send("Network.clearBrowserCache");
      for (const cache of ["cold", "warm"]) {
        await page.goto(url, { waitUntil: "commit" });
        await pose.waitFor({ timeout: 60000 });
        await page.keyboard.down("w");
        await page.waitForFunction(() => !!window.moved);
        await page.keyboard.up("w");
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const load = await page.evaluate(() => {
          const canvas = document.querySelector("canvas");
          const gl = canvas.getContext("webgl2"),
            ext = gl.getExtension("WEBGL_debug_renderer_info");
          const assets = ["navigation", "resource"]
            .flatMap((t) => performance.getEntriesByType(t))
            .map((r) => ({
              file: new URL(r.name).pathname,
              wire: r.transferSize,
              encoded: r.encodedBodySize,
              end: r.responseEnd,
            }));
          return {
            control: window.moved,
            keydown: window.keydown,
            response: window.moved - window.keydown,
            initialDraw: Number(canvas.dataset.initialDrawMs),
            ui: performance.getEntriesByName("first-contentful-paint")[0]
              ?.startTime,
            firstFrame: window.samples[0],
            compileMs: window.compileMs,
            commands: window.compile,
            assets,
            bytes: assets.reduce((n, a) => n + a.wire, 0),
            width: canvas.width,
            height: canvas.height,
            gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
          };
        });
        assert.equal(load.bytes > 0, cache === "cold");
        assert.ok(load.ui > 0 && load.initialDraw > 0 && load.response > 0);
        assert.equal(
          load.assets.filter((a) => a.file.endsWith(".glb")).length,
          9,
        );
        report.loads.push({ attempt, speed, latency, cache, ...load });
        console.log(
          speed,
          cache,
          load.control,
          load.ui,
          load.bytes,
          load.width,
          load.height,
        );
        assert.equal(load.width, viewport.width);
        assert.equal(load.height, viewport.height);
        assert.ok(load.firstFrame[3] > 0);
        await save();
      }
    }
  if (startup) {
    await page.close();
    return;
  }
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  for (const low of quick ? [false] : [false, true]) {
    if (low) await page.goto(`${url}&quality=low`);
    const once = async (index) => {
      await page.evaluate(() => {
        window.samples = [];
        window.compile = [];
      });
      await page.locator("#run-route:enabled").evaluate((b) => b.click());
      await page
        .locator('#journey[data-result="running"]')
        .waitFor({ state: "attached" });
      await page.waitForFunction(
        () =>
          ["failed", "passed"].includes(
            document.querySelector("#journey").dataset.result,
          ),
        null,
        { timeout: 100000 },
      );
      const data = await page.evaluate(async () => {
        const path = await fetch(document.querySelector("#report").href).then(
          (r) => r.json(),
        );
        const canvas = document.querySelector("canvas");
        const id = JSON.parse(canvas.dataset.pose).sessionId;
        return {
          samples: window.samples.filter((f) => f[7] === id),
          path,
          compile: window.compile,
          width: canvas.width,
          height: canvas.height,
        };
      });
      assert.equal(
        data.path.result,
        "passed",
        JSON.stringify(data.path.failure),
      );
      assert.equal(data.width, viewport.width);
      assert.equal(data.height, viewport.height);
      const s = data.samples;
      assert.ok(s.length > 200 && s.at(-1)[6] > 1200);
      const summary = {
        frame: intervals(s),
        simulation: stats(s.map((f) => f[5])),
        update: stats(s.map((f) => f[1])),
        submit: stats(s.map((f) => f[2])),
        calls: stats(s.map((f) => f[3])),
        triangles: stats(s.map((f) => f[4])),
        dropped: s.at(-1)[11],
        resources: s.at(-1).slice(12),
      };
      await cdp.send("HeapProfiler.collectGarbage");
      const heap = await cdp.send("Runtime.getHeapUsage");
      console.log("route", low ? "low" : "high", index, summary, heap.usedSize);
      report.walks.push({ low, index, summary, heap, ...data });
      await save();
    };
    for (let j = 0; j <= runs; j++) await once(j);
  }
  await page.close();
}
try {
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu"],
  });
  report.browser = browser.version();
  // On the headless worker Chrome can exit when the last page closes.
  // Keep an empty page while each measured case gets a fresh context.
  if (!startup) {
    await browser.newPage();
    await comparisons();
  }
  await route();
  assert.deepEqual(report.errors, []);
} finally {
  await save();
  await browser?.close();
  server.httpServer.close();
}
