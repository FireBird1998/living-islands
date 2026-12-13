import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { arch, platform, release } from "node:os";
import { chromium } from "playwright";
import { build, preview } from "vite";
import { readReference, validateReference } from "../assets/reference.mjs";

const { entries, bytes } = await readReference("reference");
const reference = await validateReference(entries, bytes);
const evidence = "../../.workspace/f08";
const outDir = `${evidence}/build`;
await mkdir(evidence, { recursive: true });
const config = {
  build: { outDir, rollupOptions: { input: "browser/scale.html" } },
};
const { output } = await build(config);
const entry = output.find((item) => item.type === "chunk" && item.isEntry);
const buildId = createHash("sha256").update(entry.code).digest("hex");
await writeFile(`${outDir}/reference.glb`, bytes);
await writeFile(`${outDir}/broken.glb`, bytes.subarray(0, 20));
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
let server;
try {
  server = await preview({
    ...config,
    preview: {
      host: "127.0.0.1",
      port: 0,
      headers: { "Cache-Control": "public, max-age=600" },
    },
  });
  const page = await browser.newPage({
    viewport: { width: 1024, height: 640 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = new URL("browser/scale.html", server.resolvedUrls.local[0]);
  const measurements = {};
  for (const run of ["cold", "warm", "broken"]) {
    await page.goto(run === "broken" ? `${url}?broken` : url.href);
    const output = page.locator("output[data-result],output[data-error]");
    await output.waitFor({ timeout: 20000 });
    await page.screenshot({ path: `${evidence}/${run}.png` });
    if (run === "broken") {
      const diagnostic = await output.getAttribute("data-error");
      assert.match(diagnostic, /Cannot load \/broken.glb/);
      measurements.broken = { diagnostic, bytes: 20 };
      break;
    }
    assert.equal(await output.getAttribute("data-error"), null);
    const data = JSON.parse(await output.getAttribute("data-result"));
    const resource = await page.evaluate(() => {
      const item = performance
        .getEntriesByType("resource")
        .find((item) => item.name.endsWith("/reference.glb"));
      return {
        transferBytes: item.transferSize,
        bodyBytes: item.decodedBodySize,
        durationMs: item.duration,
      };
    });
    assert.equal(resource.bodyBytes, reference.bytes);
    assert.equal(resource.transferBytes > 0, run === "cold");
    assert.equal(data.bytes, reference.bytes);
    assert.equal(data.width, 1024);
    assert.equal(data.heightPixels, 640);
    assert.ok(Math.abs(data.height - 1) < 0.0001);
    assert.equal(data.modelDraws, 60);
    assert.ok(data.calls >= 2 && data.triangles >= reference.triangles);
    assert.equal(data.samples.length, 60);
    assert.ok(
      data.samples.every((value) => Number.isFinite(value) && value > 0),
    );
    const ordered = data.samples.toSorted((a, b) => a - b);
    measurements[run] = {
      ...data,
      resource,
      medianMs: (ordered[29] + ordered[30]) / 2,
      p95Ms: ordered[56],
    };
    console.log(
      run,
      JSON.stringify({ ...measurements[run], samples: undefined }),
    );
    await page.goto("about:blank");
  }
  assert.deepEqual(errors, []);
  const record = {
    buildId,
    commit:
      process.env.LI_GAME_REVISION ??
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    machine: process.env.LI_MACHINE ?? "local",
    fixtureRevision: entries[0].revision,
    environment: [platform(), release(), arch()],
    browser: browser.version(),
    renderer: "SwiftShader WebGL 2",
    reference,
    measurements,
  };
  await writeFile(`${evidence}/results.json`, JSON.stringify(record, null, 2));
} finally {
  await browser.close();
  await server?.close();
}
