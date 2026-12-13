import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

// Observe the browser's actual contexts, draws and event registrations.
function observeViewport() {
  const frames = new Set();
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    const id = request((time) => {
      frames.delete(id);
      callback(time);
    });
    frames.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    frames.delete(id);
    cancel(id);
  };
  const contexts = new Map();
  const listeners = [];
  const events = EventTarget.prototype;
  const add = events.addEventListener,
    remove = events.removeEventListener;
  events.addEventListener = function (type, handler, ...rest) {
    if (
      (this === window && type === "resize") ||
      (this instanceof HTMLCanvasElement && type.startsWith("webglcontext"))
    )
      listeners.push({ target: this, type, handler });
    return add.call(this, type, handler, ...rest);
  };
  events.removeEventListener = function (type, handler, ...rest) {
    const index = listeners.findIndex(
      (item) =>
        item.target === this && item.type === type && item.handler === handler,
    );
    if (index >= 0) listeners.splice(index, 1);
    return remove.call(this, type, handler, ...rest);
  };
  const canvas = HTMLCanvasElement.prototype;
  const get = canvas.getContext;
  canvas.getContext = function (type, ...args) {
    if (type === "webgl2" && window.denyGraphics) return null;
    const gl = get.call(this, type, ...args);
    if (type === "webgl2" && gl && !contexts.has(gl)) {
      contexts.set(gl, 0);
      for (const method of ["drawArrays", "drawElements"]) {
        const draw = gl[method].bind(gl);
        gl[method] = (...params) => {
          contexts.set(gl, contexts.get(gl) + 1);
          return draw(...params);
        };
      }
    }
    return gl;
  };
  window.measure = () => {
    const active = [...contexts.keys()].filter((gl) => !gl.isContextLost());
    const gl = active[0];
    return {
      contexts: active.length,
      frames: frames.size,
      listeners: listeners.length,
      canvases: document.querySelectorAll("canvas").length,
      drawn: (contexts.get(gl) ?? 0) > 0,
      width: gl?.drawingBufferWidth,
      height: gl?.drawingBufferHeight,
    };
  };
}
const evidence = "../../.workspace/f03";
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
let server;
try {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const viewport = { width: 1280, height: 720 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir: evidence, size: viewport },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.addInitScript(observeViewport);
  await page.addInitScript(() => {
    window.denyGraphics = true;
  });
  await page.goto(server.resolvedUrls.local[0]);
  console.log(browser.version(), await page.locator("#build").innerText());
  const retry = page.getByRole("button", { name: "Retry graphics" });
  const restart = page.getByRole("button", { name: "Restart scene" });
  async function checkFailure(message) {
    await retry.waitFor();
    assert.match(await page.getByRole("alert").innerText(), message);
    assert.ok(
      await retry.evaluate((button) => button === document.activeElement),
    );
    const counts = await page.evaluate(() => window.measure());
    console.log("Unavailable", counts);
    assert.equal(
      counts.frames + counts.contexts + counts.listeners + counts.canvases,
      0,
    );
  }
  await checkFailure(/WebGL 2/);
  await page.screenshot({ path: `${evidence}/unsupported.png` });
  await page.keyboard.press("Enter");
  await checkFailure(/WebGL 2/);
  await page.evaluate(() => {
    window.denyGraphics = false;
  });
  await page.keyboard.press("Enter");
  await restart.waitFor();
  async function sample(size) {
    await page.waitForFunction(
      ({ width, height }) => {
        const m = window.measure();
        return m.drawn && m.width === width && m.height === height;
      },
      size,
      { timeout: 6000, polling: 50 },
    );
    const result = await page.evaluate(() => window.measure());
    assert.equal(result.contexts, 1);
    assert.equal(result.frames, 1);
    assert.equal(result.canvases, 1);
    return result;
  }
  const first = await sample(viewport);
  assert.ok(first.listeners >= 2);
  console.log("Initial", first);
  await page.screenshot({ path: `${evidence}/stage.png` });
  for (let n = 1; n <= 10; n++) {
    const size = n % 2 ? { width: 390, height: 780 } : viewport;
    await page.setViewportSize(size);
    assert.deepEqual(await sample(size), { ...first, ...size });
    const oldCanvas = await page.locator("canvas").elementHandle();
    await restart.click();
    assert.equal(
      await oldCanvas.evaluate((canvas) => canvas.isConnected),
      false,
    );
    await oldCanvas.dispose();
    const result = await sample(size);
    console.log("Restart", n, JSON.stringify(result));
    assert.deepEqual(result, { ...first, ...size });
    if (n === 1) await page.screenshot({ path: `${evidence}/portrait.png` });
  }
  await page
    .locator("canvas")
    .evaluate((canvas) =>
      canvas
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context")
        .loseContext(),
    );
  await checkFailure(/lost/);
  await page.screenshot({ path: `${evidence}/lost.png` });
  await page.keyboard.press("Enter");
  assert.deepEqual(await sample(viewport), first);
  await page.screenshot({ path: `${evidence}/restored.png` });
  const video = page.video();
  await page.close();
  await video.saveAs(`${evidence}/recovery.webm`);
  await video.delete();
  assert.deepEqual(errors, []);
  console.log("Keyboard recovery passed. No console or page errors.");
} finally {
  await browser.close();
  await server?.close();
}
