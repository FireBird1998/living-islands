import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { activateFirstLight } from "../src/world/first-light.ts";
import { firstLight } from "./first-light.mjs";
import { createDriver } from "./route-driver.mjs";
import { monitor, prepare, verifySound } from "./sound.mjs";

const source = await readFile("src/fixtures/first-light.openui", "utf8");
const scene = activateFirstLight(null, source, 0).active.scenario;
const layout = cliffLayout(scene);
const mode = process.env.ROUTE_INPUT;
if (mode) assert.ok(["keyboard", "pad"].includes(mode));
const companion = process.env.COMPANION === "1";
const encounter = process.env.ENCOUNTER === "1";
const audio = process.env.AUDIO_STUDY;
const muted = audio === "muted";
if (audio) assert.ok(muted || audio === "audible");
const integrated = process.env.FIRST_LIGHT === "1";
const dir = integrated
  ? "../../.workspace/l19"
  : audio
    ? `../../.workspace/l16/${audio}`
    : encounter
      ? "../../.workspace/l15"
      : companion
        ? "../../.workspace/l09"
        : mode
          ? `../../.workspace/l05/${mode}`
          : "../../.workspace/l04";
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
  const viewport = { width: 1280, height: 720 };
  const page = await browser.newPage({
    viewport,
    reducedMotion: muted ? "reduce" : "no-preference",
    recordVideo: { dir, size: viewport },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const canvas = page.locator("canvas[data-pose]");
  const read = () =>
    canvas.evaluate((canvas) => JSON.parse(canvas.dataset.pose));
  const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
  const seen = new Set();
  const trace = [],
    sampled = [];
  let recording = true;
  const { steer, challenge } = await createDriver(
    page,
    read,
    shot,
    mode === "pad",
  );
  async function walk(x, z, barrier = false) {
    const stop = Date.now() + 12500;
    let pose;
    const start = (await read()).tick;
    while (Date.now() < stop) {
      pose = await read();
      if (recording) {
        sampled.push(pose);
        seen.add(pose.clip);
      }
      assert.equal(pose.returns, 0);
      const dx = x - pose.x,
        dz = z - pose.z;
      if (Math.hypot(dx, dz) < 0.34) break;
      if (barrier && pose.tick - start > 155) break;
      const keys = [];
      if (Math.abs(dx) > 0.2) keys.push(dx < 0 ? "a" : "d");
      if (Math.abs(dz) > 0.2) keys.push(dz < 0 ? "w" : "s");
      if (mode && Math.hypot(dx, dz) > 1.4) keys.push("Shift");
      await steer(keys);
      await page.waitForTimeout(32);
    }
    await steer([]);
    trace.push({ x, z, pose, barrier });
    console.log(x, z, pose.x.toFixed(2), pose.z.toFixed(2), pose.tick);
    if (barrier) {
      assert.ok(
        pose.z > -17 && pose.z < -16 && pose.tick - start > 155,
        JSON.stringify(pose),
      );
    } else
      assert.ok(
        Math.hypot(x - pose.x, z - pose.z) < 0.34,
        JSON.stringify(pose),
      );
  }
  const url = `${server.resolvedUrls.local[0]}cliff.html?trace&scale`;
  const buildPage = await page.request.get(
    `${server.resolvedUrls.local[0]}workbench.html`,
  );
  const build = (await buildPage.text()).match(
    /id="build">([a-f0-9]{12})</,
  )?.[1];
  assert.ok(build);
  const commit =
    process.env.LI_GAME_REVISION ??
    execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  const startMix = audio ? await monitor(page, dir) : null;
  await page.goto(url);
  if (muted) await page.addStyleTag({ content: "html,body{font-size:150%}" });
  await canvas.waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  const renderer = await canvas.evaluate((node) => {
    const gl = node.getContext("webgl2");
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "undisclosed";
  });
  const initialDrawMs = Number(
    await canvas.getAttribute("data-initial-draw-ms"),
  );
  assert.ok(Number.isFinite(initialDrawMs));
  await shot("ridge");
  const peak = audio ? await prepare(page, read, muted) : 0;
  const stopMix = await startMix?.();
  const route = layout.trail.slice(1);
  const stops = new Map([
    [1, "flowers"],
    [5, "bridge"],
    [6, "cottage"],
    [9, "falls"],
    [10, "outlook"],
  ]);
  const reactions = [];
  let checks;
  if (integrated) {
    checks = await firstLight({
      page,
      read,
      walk,
      shot,
      route,
      url,
      trace,
      sampled,
    });
  } else if (companion) {
    await walk(5, -3);
    await shot("detour");
    await walk(-1, -5.5);
    for (const state of ["curiosity", "look-back", "rejoin", "wait"]) {
      await page.waitForFunction(
        (state) =>
          JSON.parse(document.querySelector("canvas").dataset.pose).companion
            .state === state,
        state,
        { timeout: 6000 },
      );
      if (state === "look-back") await page.waitForTimeout(425);
      reactions.push(await read());
      await shot(state);
    }
    await walk(1, -12);
    await walk(1, -17);
    await shot("middle");
    await walk(1, -11);
    await shot("reversal");
    await walk(1, -22);
    await shot("crossed");
    await walk(3, -29);
    await walk(7, -30);
    await page.waitForFunction(
      () => {
        const p = JSON.parse(document.querySelector("canvas").dataset.pose);
        return Math.hypot(p.x - p.companion.x, p.z - p.companion.z) < 1.6;
      },
      null,
      { timeout: 4000 },
    );
    reactions.push(await read());
    const states = new Set(
      [...sampled, ...reactions].map((p) => p.companion.state),
    );
    for (const s of ["follow", "wait", "curiosity", "look-back", "rejoin"])
      assert.ok(states.has(s), s);
    assert.ok(sampled.some((p) => p.companion.z < -21));
    assert.ok(sampled.every((p) => !p.returns));
    const clearance = Math.min(
      ...sampled
        .filter((p) => Math.abs(p.z + 17) < 4)
        .map((p) => Math.hypot(p.x - p.companion.x, p.z - p.companion.z)),
    );
    assert.ok(
      Number.isFinite(clearance) && clearance > 0.65,
      `bridge separation ${clearance}`,
    );
    console.log("Minimum sampled bridge separation", clearance);
    await shot("together");
    console.log("Unobstructed crossing and rejoin", states);
  } else
    for (const [i, [x, z]] of route.entries()) {
      await walk(x, z);
      if (mode && i === 6) {
        await walk(x, z + 1.8);
        await walk(x, z);
      }
      if (stops.has(i)) {
        await page.waitForTimeout(230);
        await shot(stops.get(i));
      }
    }
  await page.waitForTimeout(650);
  if (integrated) {
    assert.equal(checks.manifest.length, 9);
  } else if (audio) {
    checks = await verifySound({
      page,
      read,
      shot,
      sampled,
      stopMix,
      muted,
      url,
      peak,
    });
  } else if (encounter) {
    const history = [];
    const capture = async (name, min) => {
      const deadline = Date.now() + 22000;
      let pose = await read();
      while ((pose.passage?.elapsed ?? -1) < min) {
        assert.ok(Date.now() < deadline, JSON.stringify(pose));
        await page.waitForTimeout(50);
        pose = await read();
        history.push(pose);
      }
      await shot(name);
      return pose;
    };
    const rising = await capture("rise", 294);
    const bank = await capture("bank", 436);
    const dive = await capture("dive", 627);
    const gone = await capture("gone", 930);
    assert.ok(bank.visitor && rising.visitor && dive.visitor);
    const approach = sampled.filter((p) => p.passage);
    assert.ok(
      [...approach, ...history].some(
        (p) => p.passage.elapsed < 105 && p.headPitch < -0.25,
      ),
      "Lumi should look up before the rise",
    );
    assert.ok(
      Math.abs(bank.headPitch) < 0.03 && Math.abs(gone.headPitch) < 0.03,
    );
    assert.equal(gone.visitor, undefined);
    assert.equal(gone.yaw, bank.yaw);
    assert.equal(gone.discoveries, 0);
    await walk(10, -31);
    await walk(9, -38);
    assert.equal((await read()).passage.cue, "gone");
    await page.goto(`${url}&quality=low`);
    await canvas.waitFor();
    assert.equal((await read()).passage, undefined);
    for (const [i, [x, z]] of route.entries()) {
      await walk(x, z);
      if (i === 1) {
        await page.keyboard.press("e");
        await page.waitForFunction(
          () =>
            JSON.parse(document.querySelector("canvas").dataset.pose)
              .discoveries === 1,
        );
        await page.keyboard.press("j");
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "hidden" });
      }
    }
    const repeat = await capture("again", 436);
    assert.ok(repeat.visitor && repeat.discoveries === 1);
    await steer(["ArrowRight"]);
    await page.waitForTimeout(920);
    await steer([]);
    const turned = await read();
    assert.ok(Math.abs(turned.yaw - repeat.yaw) > 0.6);
    await shot("away");
    await steer(["w", "Shift"]);
    await page.waitForTimeout(620);
    await steer([]);
    const left = await read();
    assert.ok(Math.hypot(left.x - turned.x, left.z - turned.z) > 1);
    assert.equal(left.passage.start, repeat.passage.start);
    checks = {
      bank,
      repeat,
      turned,
      left,
      history,
      approach,
    };
  } else if (companion) {
    checks = { reactions, sampled };
  } else if (mode) {
    assert.ok(sampled.some((p) => p.reach < 5.5 || p.hidden > 0));
    recording = false;
    checks = await challenge();
    for (const pose of Object.values(checks)) seen.add(pose.clip);
    for (const name of ["Idle", "Turn", "Walk", "Run", "Jump", "Fall", "Land"])
      assert.ok(seen.has(name), `Missing ${name} in ${[...seen]}`);
  } else {
    for (const [x, z] of route.slice().reverse()) await walk(x, z);
    await shot("return");
    console.log("Uninterrupted return complete");
    recording = false;
    await page.goto(`${url}&blocked`);
    await canvas.waitFor();
    await walk(1, -14);
    await walk(1, -21, true);
    await shot("blocked");
  }
  const turned = sampled.at(-1).wheel - sampled[0].wheel;
  assert.ok(
    Number.isFinite(turned) && turned < -1,
    "the wheel should turn during the walk",
  );
  assert.deepEqual(errors, []);
  await writeFile(
    `${dir}/walk.json`,
    JSON.stringify(
      {
        commit,
        initialDrawMs,
        errors,
        explorer: JSON.parse(await readFile("assets/explorer.json", "utf8"))
          .sha256,
        clips: [...seen],
        modeInput: mode ?? "walk",
        checks,
        minimumReach: Math.min(...sampled.map((p) => p.reach)),
        build,
        machine: cpus()[0].model,
        os: [platform(), release(), arch()].join(" "),
        mode: process.env.LOCAL_CHROME
          ? "Chrome with GPU enabled"
          : "Chromium with SwiftShader",
        renderer,
        scaleStudy: false,
        browser: browser.version(),
        seed: scene.seed,
        revision: scene.contentRevision,
        viewport,
        trace,
      },
      null,
      2,
    ),
  );
  // Plot the observed positions, not the authored route.
  const points = sampled.map(({ x, z }) => `${x},${z}`).join(" ");
  const palette = {
    bank: "#598063",
    deck: "#ffc56d",
    rail: "#744826",
    trunk: "#1a463d",
    cottage: "#1e4046",
    wheel: "#945933",
    cascade: "#60b8ca",
  };
  const blocks = layout.solids.map(
    ({ kind, x, z, w, d }) =>
      `<rect x="${x - w / 2}" y="${z - d / 2}" width="${w}" height="${d}" fill="${palette[kind]}"/>`,
  );
  const labels = Object.values(scene.landmarks).map(
    ({ id, position: [x, , z] }) =>
      `<circle cx="${x}" cy="${z}" r=".34" fill="#fff2bd"/><text x="${x + 0.6}" y="${z - 0.25}">${id}</text>`,
  );
  await writeFile(
    `${dir}/path.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="920" viewBox="-21 -48 46 56"><rect x="-21" y="-48" width="46" height="56" fill="#122b34"/><g font-family="system-ui" font-size="1" fill="white"><text x="-18" y="-44" font-size="1.7">First Light · Recorded walk · Seed ${scene.seed}</text>${blocks.join("")}<polyline fill="none" stroke="#fff09b" stroke-width=".18" points="${points}"/>${labels.join("")}</g></svg>`,
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${dir}/walk.webm`);
  await video.delete();
} finally {
  await browser?.close();
  await server.close();
}
