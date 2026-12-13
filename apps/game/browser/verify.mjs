import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const dir = ".workspace/f09";
mkdirSync(dir, { recursive: true });
const log = [];
const commands = ["check", "build", "test:browser", "test:route"];
for (const command of commands) {
  console.log(`Running pnpm ${command}`);
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, command],
    {
      encoding: "utf8",
      env: { ...process.env, CI: "true" },
    },
  );
  const text = [result.stdout, result.stderr, result.error?.message]
    .filter(Boolean)
    .join("\n");
  console.log(text);
  log.push(`pnpm ${command}\n${text}`);
  writeFileSync(`${dir}/latest.log`, log.join("\n"));
  if (result.status !== 0) {
    const path = `${dir}/failure-${Date.now()}.log`;
    writeFileSync(path, log.join("\n"));
    console.error(`Stopped at ${command}. See ${path}`);
    process.exitCode = 1;
    break;
  }
}
