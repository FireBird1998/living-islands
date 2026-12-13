import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const fox = process.argv.includes("--lumi");
const dir = fox ? "../../.workspace/l08" : "../../.workspace/l07";
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu"],
  });
  const viewport = { width: 1280, height: 800 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
  await page.goto(
    `${server.resolvedUrls.local[0]}character.html${fox ? "?actor=lumi" : ""}`,
  );
  for (const name of ["Front", "Quarter", "Back", "Side"]) {
    await click(name);
    await page.waitForTimeout(550);
    await page.screenshot({ path: `${dir}/${name}.png` });
  }
  if (fox) {
    await click("Quarter");
    for (const name of ["Wait", "Follow", "Wait", "LookBack", "Investigate"]) {
      if (name === "LookBack") await click("Back");
      if (name === "Investigate") await click("Side");
      await click(name);
      await page.waitForTimeout(name === "Follow" ? 1500 : 1030);
      await page.screenshot({ path: `${dir}/${name}.png` });
      await page.waitForTimeout(900);
    }
    await click("Trail distance");
    for (const name of ["Wait", "Follow", "LookBack", "Investigate"]) {
      await click(name);
      await page.waitForTimeout(1000);
      await page.screenshot({ path: `${dir}/trail-${name}.png` });
      await page.waitForTimeout(950);
    }
  } else {
    await click("Rotate");
    for (const name of [
      "Walk",
      "Run",
      "Turn",
      "Jump",
      "Fall",
      "Land",
      "Look",
      "Idle",
    ]) {
      await click(name);
      await page.waitForTimeout(
        name === "Walk" || name === "Run" ? 2000 : 1150,
      );
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `${dir}/study.json`,
    JSON.stringify(
      {
        commit:
          process.env.LI_GAME_REVISION ??
          execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
          }).trim(),
        model: JSON.parse(
          await readFile(
            fox ? "assets/lumi.json" : "assets/explorer.json",
            "utf8",
          ),
        ).sha256,
        browser: browser.version(),
        machine: cpus()[0].model,
        os: `${platform()} ${release()}`,
        viewport,
        seed: null,
      },
      null,
      2,
    ),
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${dir}/study.webm`);
  await video.delete();
  console.log("Study captured", browser.version());
} finally {
  await browser?.close();
  await server.close();
}
