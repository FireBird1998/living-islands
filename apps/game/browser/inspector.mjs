import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { cpus } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = "../../.workspace/l17";
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch(
    process.env.LOCAL_CHROME
      ? { channel: "chrome", args: ["--enable-gpu"] }
      : { args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] },
  );
  const viewport = { width: 1440, height: 960 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const root = server.resolvedUrls.local[0];
  const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
  const get = (id) => page.locator(`#${id}`);
  const canvas = page.locator("canvas[data-pose]");
  await page.goto(`${root}workbench.html`);
  await get("seed").fill("77");
  const build = await get("build").textContent();
  const url = new URL(await get("inspect").getAttribute("href"), root);
  assert.equal(url.searchParams.get("seed"), "77");
  url.searchParams.set("trace", "");
  await page.goto(url.href);
  const records = [];
  async function snapshot(label, prior) {
    await page.waitForFunction((old) => {
      const node = document.querySelector("#inspector");
      const data = document.querySelector("canvas")?.dataset.pose;
      if (!data || !node) return false;
      const p = JSON.parse(data);
      return (
        p.tick > 10 &&
        p.sessionId !== old &&
        node.dataset.session === p.sessionId &&
        Number(node.dataset.tick) === p.tick
      );
    }, prior ?? null);
    const result = await page.evaluate(() => {
      const text = (id) => document.getElementById(id).textContent;
      return {
        pose: JSON.parse(document.querySelector("canvas").dataset.pose),
        status: text("status"),
        performance: text("performance"),
        tick: Number(document.querySelector("#inspector").dataset.tick),
        activation: text("activation"),
        seed: text("liveSeed"),
        content: text("content"),
        identity: text("identity"),
        selection: document.getElementById("entities").value,
        collision: text("collision"),
        diagnostic: text("diagnostic"),
      };
    });
    assert.ok(result.identity.includes(build));
    assert.ok(
      result.tick <= result.pose.tick && result.pose.tick - result.tick < 25,
    );
    assert.ok(
      result.status.includes(`Tick ${result.tick} `) &&
        result.status.includes(`Revision ${result.pose.revision}`),
    );
    assert.ok(result.status.includes(`Sight  ${result.pose.sighting}`));
    assert.ok(result.status.includes(`Journal ${result.pose.discoveries}`));
    assert.ok(
      result.performance.includes(`${result.pose.calls} calls`) &&
        result.performance.includes(`${result.pose.triangles} triangles`),
    );
    records.push({ label, ...result });
    await shot(label);
    return result;
  }
  await canvas.waitFor();
  await get("entities").selectOption("footbridge");
  const first = await snapshot("bridge");
  assert.equal(first.seed, "77");
  assert.equal(first.activation, "1");
  assert.match(first.collision, /deck {2}3 × 0.28 × 8/);
  const original = await get("program").inputValue();
  assert.match(original, /77, 1,/);
  await get("program").focus();
  await page.keyboard.press("End");
  await page.keyboard.type("wasdej");
  await get("apply").click();
  await page.waitForTimeout(420);
  const refused = await snapshot("invalid");
  assert.ok(refused.diagnostic);
  assert.equal(refused.pose.sessionId, first.pose.sessionId);
  assert.equal(refused.activation, "1");
  assert.ok(refused.tick > first.tick);
  assert.equal(refused.selection, "footbridge");
  assert.ok(
    Math.hypot(refused.pose.x - first.pose.x, refused.pose.z - first.pose.z) <
      0.01,
  );
  const next = original
    .replace("77, 1,", "42, 2,")
    .replace('"footbridge"', '"meadow-crossing"');
  await get("program").fill(next);
  // Inspect the loading state in the same task, before a cached model
  // can resolve. Slow responses must never leave the previous link live.
  const loading = await page.evaluate(() => {
    document.querySelector("#apply").click();
    return {
      seed: document.querySelector("#liveSeed").textContent,
      source: new URLSearchParams(
        new URL(document.querySelector("#scenario").href).hash.slice(1),
      ).get("source"),
      locked: document.querySelector("#program").readOnly,
      disabled: document.querySelector("#reset").disabled,
      session: document.querySelector("#inspector").dataset.session ?? null,
    };
  });
  assert.deepEqual(loading, {
    seed: "42",
    source: next,
    locked: true,
    disabled: true,
    session: null,
  });
  const accepted = await snapshot("accepted", first.pose.sessionId);
  assert.ok(await get("program").isEditable());
  assert.equal(accepted.activation, "2");
  assert.equal(accepted.content, "2");
  assert.equal(accepted.seed, "42");
  assert.equal(accepted.selection, "");
  assert.equal(accepted.diagnostic, "");
  await get("entities").selectOption("flower-patch");
  await canvas.focus();
  await page.keyboard.down("a");
  await page.waitForFunction(
    () => JSON.parse(document.querySelector("canvas").dataset.pose).x < -2.7,
  );
  await page.keyboard.up("a");
  await page.keyboard.down("w");
  await page.waitForFunction(
    () =>
      JSON.parse(document.querySelector("canvas").dataset.pose).sighting ===
      "visible",
  );
  await page.keyboard.up("w");
  await page.keyboard.press("e");
  await page.waitForFunction(
    () =>
      JSON.parse(document.querySelector("canvas").dataset.pose).discoveries ===
      1,
  );
  await page.waitForTimeout(480);
  const observed = await snapshot("observed");
  assert.equal(observed.pose.revision, 1);
  assert.equal(observed.pose.sessionId, accepted.pose.sessionId);
  const link = await get("scenario").getAttribute("href");
  assert.equal(new URL(link).origin, new URL(root).origin);
  await get("reset").click();
  const reset = await snapshot("reset", observed.pose.sessionId);
  assert.equal(reset.pose.revision + reset.pose.discoveries, 0);
  assert.equal(reset.activation, "2");
  assert.equal(reset.seed, "42");
  assert.equal(reset.selection, "");
  await page.goto(link);
  const linked = await snapshot("linked", reset.pose.sessionId);
  assert.equal(linked.content, "2");
  assert.equal(await get("program").inputValue(), next);
  await get("entities").selectOption("meadow-crossing");
  await page.goto(`${root}cliff.html?seed=42`);
  await page.locator("canvas").waitFor();
  assert.equal(await get("inspector").count(), 0);
  assert.equal(await canvas.count(), 0);
  await page.waitForTimeout(550);
  await shot("clean");
  assert.deepEqual(errors, []);
  const commit =
    process.env.LI_GAME_REVISION ??
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  await writeFile(
    `${dir}/report.json`,
    JSON.stringify(
      {
        commit,
        build,
        browser: browser.version(),
        viewport,
        cpu: cpus()[0].model,
        errors,
        loading,
        records,
      },
      null,
      2,
    ),
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${dir}/inspect.webm`);
  await video.delete();
  console.log(
    commit,
    build,
    "Validated live readouts, invalid edit, accepted edit, observation, reset, link and clean launch.",
  );
} finally {
  await browser?.close();
  await server.close();
}
