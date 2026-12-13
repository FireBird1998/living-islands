import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

// Only the test page taps the final game bus. No microphone, desktop
// capture or system audio settings are involved.
export async function monitor(page, dir) {
  const chunks = [];
  await page.exposeFunction("saveChunk", (data) => {
    chunks.push(Buffer.from(data, "base64"));
  });
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.buses = [];
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination) {
        const tap = this.context.createMediaStreamDestination();
        const meter = this.context.createAnalyser();
        connect.call(this, tap);
        connect.call(this, meter);
        window.buses.push({ context: this.context, meter, tap });
      }
      return connect.call(this, destination, ...args);
    };
    window.peak = () => {
      const meter = window.buses.at(-1).meter;
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    };
  });
  return async () => {
    await page.evaluate(async () => {
      const stream = document.querySelector("canvas").captureStream(30);
      stream.addTrack(window.buses[0].tap.stream.getAudioTracks()[0]);
      const recorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp8,opus",
        videoBitsPerSecond: 5500000,
      });
      const parts = [];
      recorder.ondataavailable = ({ data }) => parts.push(data);
      window.finish = async () => {
        const done = new Promise((resolve) => {
          recorder.onstop = resolve;
        });
        recorder.stop();
        await done;
        const data = new Blob(parts);
        for (let i = 0; i < data.size; i += 256 * 1024) {
          const reader = new FileReader();
          const done = new Promise((resolve) => {
            reader.onload = resolve;
          });
          reader.readAsDataURL(data.slice(i, i + 256 * 1024));
          await done;
          await window.saveChunk(reader.result.split(",")[1]);
        }
      };
      recorder.start();
    });
    return async () => {
      await page.evaluate(() => window.finish());
      await writeFile(`${dir}/mix.webm`, Buffer.concat(chunks));
    };
  };
}

export async function prepare(page, read, muted) {
  const button = (name) =>
    page.getByRole("dialog").getByRole("button", { name }).click();
  assert.equal((await read()).sound.state, "idle");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor();
  if (muted) await button(/Mute · Off/);
  await button(/Ambience · 75/);
  await button(/Effects · 85/);
  await button("Resume");
  await page.waitForTimeout(280);
  const sound = (await read()).sound;
  assert.equal(sound.ambient, 85);
  assert.equal(sound.effects, 100);
  assert.equal(sound.state, "running");
  assert.equal(sound.muted, muted);
  const peak = await page.evaluate(() => window.peak());
  assert.equal(peak > 0, !muted);
  return peak;
}

export async function verifySound({
  page,
  read,
  shot,
  sampled,
  stopMix,
  muted,
  url,
  peak,
}) {
  await page.waitForFunction(
    () =>
      JSON.parse(document.querySelector("canvas").dataset.pose).sound.call ===
      1,
    null,
    { timeout: 8000 },
  );
  const cue = await read();
  assert.match(
    cue.sound.caption,
    /^A deep call rises from below the cliff\. · (left|right|ahead|behind)$/,
  );
  assert.ok(cue.passage.elapsed >= 54);
  if (muted) {
    assert.equal(cue.reduced, true);
    const caption = await page
      .locator(".trail-caption")
      .evaluate((el) => ({
        font: parseFloat(getComputedStyle(el).fontSize),
        fits:
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().bottom < window.innerHeight,
      }));
    assert.ok(caption.font >= 24 && caption.fits, JSON.stringify(caption));
  }
  await shot("call");
  assert.ok(
    await page.evaluate(() => {
      const caption = document
        .querySelector(".trail-caption")
        .getBoundingClientRect();
      const nav = document.querySelector("nav").getBoundingClientRect();
      return caption.top > nav.bottom && caption.bottom < innerHeight;
    }),
  );
  assert.ok(
    cue.sound.wood > 3 && cue.sound.grass > 12,
    JSON.stringify(cue.sound),
  );
  assert.equal(cue.sound.chirp, 1);
  const captions = [...new Set([...sampled, cue].map((p) => p.sound.caption))];
  assert.ok(captions.some((s) => s.includes("Lumi chirps")));
  assert.ok(captions.some((s) => s.includes("Water rushes")));
  assert.doesNotMatch(captions.join(" "), /whale/i);
  await page.waitForTimeout(640);
  const callPeak = await page.evaluate(() => window.peak());
  assert.equal(callPeak > 0, !muted);
  assert.equal((await read()).sound.sources, muted ? 3 : 7);
  await page.waitForTimeout(5400);
  assert.equal((await read()).sound.sources, 3);
  await stopMix();
  const resets = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(160);
    const paused = await read();
    assert.ok(paused.paused);
    assert.equal(paused.sound.level, 0);
    assert.equal(await page.evaluate(() => window.peak()), 0);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Resume" })
      .click();
    await page.waitForTimeout(180);
    assert.equal((await read()).paused, false);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent("pagehide")),
    );
    await page.waitForFunction(
      () =>
        window.buses.length === 1 && window.buses[0].context.state === "closed",
    );
    assert.equal(await page.locator(".trail-caption").count(), 0);
    resets.push({ paused: paused.sound, closed: true });
    await page.goto(url);
    await page.locator("canvas[data-pose]").waitFor();
    const reset = (await read()).sound;
    assert.equal(
      reset.sources + reset.grass + reset.wood + reset.call + reset.chirp,
      0,
    );
    assert.equal(reset.state, "idle");
    if (i < 4) await prepare(page, read, muted);
  }
  // No keyboard or pointer action since the last reset.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [{ connected: true, axes: [0, -0.7, 0, 0], buttons: [] }],
    }),
  );
  await page.waitForFunction(() => window.buses.length === 1);
  await page.waitForTimeout(240);
  const pad = (await read()).sound;
  if (pad.state === "suspended")
    assert.match(
      await page.locator(".sound-hint").textContent(),
      /press a key/,
    );
  else assert.equal(pad.state, "running");
  return { peak, callPeak, captions, cue, resets, pad };
}
