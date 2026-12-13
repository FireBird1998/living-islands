import assert from "node:assert/strict";
import test from "node:test";
import { build } from "vite";

test("the production page references a bundled entry and local styles", async () => {
  const { output } = await build({
    build: { write: false },
    logLevel: "silent",
  });
  const page = output.find((file) => file.fileName === "index.html");
  const entry = output.find((file) => file.type === "chunk" && file.isEntry);
  const styles = output.find((file) => file.fileName.endsWith(".css"));

  assert.ok(page && entry && styles);
  for (const file of output) {
    assert.doesNotMatch(file.fileName, /workbench|cliff/i);
    if (file.type === "chunk")
      assert.doesNotMatch(
        file.code,
        /Automated explorer|Live inspector|#inspector|Developer workbench|Restored grove|Dense woodland|Blocked crossing/,
      );
  }
  assert.ok(page.source.includes(`src="/${entry.fileName}"`));
  assert.ok(page.source.includes(`href="/${styles.fileName}"`));
  assert.doesNotMatch(page.source, /(?:src|href)="(?:https?:)?\/\//);
});
