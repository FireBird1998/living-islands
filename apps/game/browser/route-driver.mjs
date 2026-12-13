import assert from "node:assert/strict";

// Playwright drives the real polling loop. This standard-layout test pad
// provides deterministic edges without requiring a paired device on CI.
export async function createDriver(page, read, shot, pad) {
  if (pad)
    await page.addInitScript(() => {
      window.testPad = {
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      };
      Object.defineProperty(navigator, "getGamepads", {
        value: () => [window.testPad],
      });
    });
  const held = new Set();
  async function steer(keys) {
    if (pad) {
      await page.evaluate((keys) => {
        const down = (key) => Number(keys.includes(key));
        const p = window.testPad;
        p.axes = [
          down("d") - down("a"),
          down("s") - down("w"),
          down("ArrowRight") - down("ArrowLeft"),
          0,
        ];
        for (const [key, i] of Object.entries({
          Space: 0,
          Escape: 9,
          Shift: 10,
          Down: 13,
          Back: 1,
          New: 3,
        }))
          p.buttons[i].pressed = keys.includes(key);
      }, keys);
      return;
    }
    for (const key of held)
      if (!keys.includes(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    for (const key of keys)
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
  }
  async function until(check) {
    const deadline = Date.now() + 12000;
    let pose;
    while (Date.now() < deadline) {
      pose = await read();
      if (check(pose)) return pose;
      await page.waitForTimeout(25);
    }
    assert.fail(JSON.stringify(pose));
  }
  const ticks = async (count) => {
    const start = (await read()).tick;
    return until((p) => p.tick >= start + count);
  };
  const still = (a, b) =>
    assert.ok(
      Math.hypot(a.x - b.x, a.z - b.z) < 0.003 &&
        Math.abs(a.yaw - b.yaw) < 0.001,
      JSON.stringify([a, b]),
    );
  async function tap(...keys) {
    await steer(keys);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await steer([]);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  }
  async function challenge() {
    await steer(["w", "Shift"]);
    await until((p) => p.z < -38.7);
    await steer(["w", "Shift", "Escape"]);
    const frozen = await until((p) => p.paused);
    await steer(["w", "Shift"]);
    await shot("pause");
    assert.equal((await read()).tick, frozen.tick);
    await steer(["w", "Shift", "Escape"]);
    await until((p) => !p.paused);
    await steer(["w", "Shift"]);
    still(frozen, await ticks(10));
    await steer([]);
    await ticks(4);
    if (pad) {
      await steer(["w"]);
      await ticks(6);
      await page.evaluate(() => {
        window.testPad.connected = false;
      });
      const off = await ticks(4);
      still(off, await ticks(8));
      await steer([]);
      await page.evaluate(() => {
        window.testPad.connected = true;
      });
    }
    await steer(["Shift", "w"]);
    await until((p) => p.z < -40.2);
    await steer(["Shift", "w", "Space"]);
    const jump = await until((p) => !p.grounded && p.y > 0.5);
    await shot("jump");
    const fall = await until((p) => p.clip === "Fall" && p.y < 0);
    const home = await until((p) => p.returns === 1);
    await steer([]);
    assert.ok(
      home.grounded &&
        home.z < -38 &&
        home.z >= -40.85 &&
        Math.abs(home.x - 9) < 0.7,
    );
    await ticks(4);
    await shot("recovery");
    await tap("Escape");
    await until((p) => p.paused);
    if (pad) {
      for (let i = 0; i < 26; i++) {
        if (
          await page.evaluate(
            () => document.activeElement.textContent === "Jump · Pad 0",
          )
        )
          break;
        await tap("Down");
      }
      assert.equal(
        await page.evaluate(() => document.activeElement.textContent),
        "Jump · Pad 0",
      );
      await tap("Space");
      await tap("Back");
      const label = () =>
        page.evaluate(() => document.activeElement.textContent);
      assert.equal(await label(), "Jump · Pad 0");
      await tap("Space");
      await page.evaluate(() => {
        window.testPad.connected = false;
      });
      await page.keyboard.press("Escape");
      assert.equal(await label(), "Jump · Pad 0");
      await page.evaluate(() => {
        window.testPad.connected = true;
        Object.defineProperty(document, "hasFocus", {
          configurable: true,
          value: () => false,
        });
        window.dispatchEvent(new Event("blur"));
      });
      await steer(["Down"]);
      await page.waitForTimeout(180);
      await page.evaluate(() => {
        delete document.hasFocus;
      });
      await page.waitForTimeout(100);
      assert.equal(await label(), "Jump · Pad 0");
      await steer([]);
      await page.waitForTimeout(120);
      // No poll between focus loss and restoration.
      await page.evaluate(() => {
        window.dispatchEvent(new Event("blur"));
        window.testPad.buttons[13].pressed = true;
        window.dispatchEvent(new Event("focus"));
      });
      await page.waitForTimeout(140);
      assert.equal(await label(), "Jump · Pad 0");
      await steer([]);
      await page.waitForTimeout(120);
      await tap("Space");
      await tap("New");
      await tap("Back");
    } else {
      await page.getByText("Jump · Space", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("KeyK");
      await page.getByText("Reduced motion · Off", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await tap("Escape");
    }
    await until((p) => !p.paused);
    await ticks(6);
    await tap(pad ? "New" : "k");
    const remapped = await until((p) => p.y > 0.55);
    if (!pad)
      assert.ok(remapped.reduced && Math.abs(remapped.eyeHeight - 2.65) < 0.05);
    const landing = await until((p) => p.grounded);
    await steer(["ArrowLeft"]);
    await until((p) => p.yaw > 0.5);
    await steer([]);
    console.log(
      "Mid-input pause, recovery, remapped jump and turn passed",
      pad ? "test pad" : "keyboard",
    );
    if (!pad) {
      await tap("Escape");
      await until((p) => p.paused);
      await page.getByText("Pause · Escape", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await tap("Escape");
      await until((p) => !p.paused);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.tagName),
        "A",
      );
      await page.keyboard.press("Enter");
      await page.waitForURL("**/workbench.html", { timeout: 4000 });
    }
    return { frozen, jump, fall, home, remapped, landing };
  }
  return { steer, challenge };
}
