import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export async function firstLight({
  page,
  read,
  walk,
  shot,
  route,
  url,
  trace,
  sampled,
}) {
  const markers = [];
  const mark = async (name) => {
    const p = await read();
    markers.push({ name, pose: p });
    assert.equal(p.lumiClip, p.companion.clip);
    await shot(name);
    return p;
  };
  async function until(condition) {
    const end = Date.now() + 24000;
    let p;
    do {
      p = await read();
      if (condition(p)) return p;
      await page.waitForTimeout(25);
    } while (Date.now() < end);
    assert.fail(JSON.stringify(p));
  }
  async function book(state, label = state) {
    await page.keyboard.press("j");
    await page
      .locator(`dialog[open] article[data-state="${state}"]`)
      .waitFor({ timeout: 5000 });
    assert.equal(await page.locator("dialog[open] article").count(), 1);
    await page.waitForTimeout(640);
    await shot(`journal-${label}`);
    await page.keyboard.press("Escape");
    await until((p) => !p.paused);
  }
  async function change(detail) {
    const before = await read();
    await page.keyboard.press("Escape");
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: /Scene detail/ }).click();
    await panel.getByRole("button", { name: "Resume" }).click();
    await until((p) => !p.paused && p.quality === detail);
    await page.waitForTimeout(320);
    const after = await mark(`detail-${detail}`);
    for (const key of ["sessionId", "revision", "discoveries"])
      assert.equal(after[key], before[key]);
    assert.equal(after.passage.start, before.passage.start);
    assert.equal(after.sound.call, 1);
    assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < 0.01);
    return after;
  }
  const first = await mark("start");
  assert.equal(first.discoveries, 0);
  await walk(-1, -5.5);
  await until((p) => p.lumiClip === "Investigate");
  await mark("investigate");
  await until((p) => p.lumiClip === "LookBack");
  await page.waitForTimeout(410);
  await mark("look-back");
  await until((p) => p.companion.state === "rejoin");
  for (const [index, [x, z]] of route.entries()) {
    if (!index) continue;
    await walk(x, z);
    if (index === 1) {
      await mark("flowers");
      await page.keyboard.press("e");
      await until((p) => p.discoveries === 1);
      await page.waitForTimeout(540);
      await book("new");
    }
    if (index === 3) await mark("bridge");
    if (index === 6) {
      await mark("mill");
      await walk(x, z + 1.8);
      await walk(x, z);
    }
    if (index === 9) await mark("falls");
  }
  const cue = await until((p) => p.sound.call === 1);
  assert.ok(
    cue.passage.elapsed >= 54 && cue.passage.elapsed < 105,
    JSON.stringify(cue),
  );
  assert.ok(cue.headPitch < -0.25 && cue.sound.sources >= 7);
  assert.match(cue.sound.caption, /deep call/);
  await mark("call");
  await until((p) => p.passage.elapsed >= 288);
  await mark("rise");
  await until((p) => p.passage.elapsed >= 437);
  const bank = await mark("outlook");
  assert.ok(
    bank.visitor && bank.wheel < first.wheel - 1 && bank.discoveries === 1,
  );
  assert.ok(
    Math.abs(bank.companion.x - bank.x) > 0.94 &&
      bank.companion.clip === "Wait",
  );
  assert.ok(bank.sound.grass > 10 && bank.sound.wood > 4);
  assert.ok(sampled.some((p) => p.reach < 5.5 || p.hidden > 0));
  assert.ok(sampled.some((p) => p.contact));
  await until((p) => p.passage.cue === "gone");
  const high = await mark("gone");
  const low = await change("low");
  const restored = await change("high");
  assert.ok(
    low.triangles < high.triangles && low.triangles < restored.triangles,
  );
  await book("known");
  await page.goto(`${url}&quality=low`);
  await page.locator("canvas[data-pose]").waitFor();
  const fresh = await mark("reset");
  assert.notEqual(fresh.sessionId, first.sessionId);
  assert.equal(fresh.discoveries + fresh.sound.call + fresh.revision, 0);
  await book("empty");
  // Skip the observation and approach the far bank before returning.
  await walk(5, -3);
  await walk(1, -12);
  await walk(1, -22);
  await mark("detour");
  await walk(1, -12);
  await walk(...route[1]);
  await page.keyboard.press("e");
  await until((p) => p.discoveries === 1);
  await book("new", "detour");
  for (const [x, z] of route.slice(2)) await walk(x, z);
  const again = await until((p) => p.sound.call === 1);
  assert.ok(
    again.passage.elapsed >= 54 &&
      again.passage.elapsed < 105 &&
      again.headPitch < -0.25,
  );
  assert.match(again.sound.caption, /deep call/);
  await until((p) => p.passage.elapsed >= 438);
  const end = await mark("return");
  assert.ok(
    end.visitor && end.sessionId === fresh.sessionId && end.discoveries === 1,
  );
  assert.ok(
    Math.hypot(end.companion.x - end.x, end.companion.z - end.z) < 1.65,
  );
  assert.ok(
    Math.abs(end.companion.x - end.x) > 0.94 && end.companion.clip === "Wait",
  );
  assert.ok(trace.every((point) => !point.pose.returns));
  const manifest = [];
  const ledger = async (name) =>
    JSON.parse(await readFile(`assets/${name}.json`, "utf8"));
  const grove = await ledger("grove/grove");
  for (const item of [
    ...(await Promise.all(["explorer", "lumi", "driftwhale"].map(ledger))),
    ...grove.models,
  ]) {
    const path = (grove.models.includes(item) ? "grove/" : "") + item.file;
    const bytes = await readFile(`assets/${path}`);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    assert.equal(item.sha256, sha256);
    manifest.push({
      path,
      sha256,
      bytes: bytes.length,
      clips: item.clips ?? [],
    });
  }
  return {
    markers,
    manifest,
    cue,
    again,
    minimumReach: Math.min(...sampled.map((p) => p.reach)),
    contacts: sampled
      .filter((p) => p.contact)
      .map((p) => ({ tick: p.tick, foot: p.contact })),
  };
}
