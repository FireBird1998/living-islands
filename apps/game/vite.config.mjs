import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// A content fingerprint also identifies local edits and checkouts without Git.
export default defineConfig({
  plugins: [
    {
      name: "workbench-identity",
      apply: "serve",
      transformIndexHtml(html, ctx) {
        if (!["/workbench.html", "/cliff.html"].includes(ctx.path)) return html;
        const root = ctx.server.config.root;
        const hash = createHash("sha256");
        const files = readdirSync(resolve(root, "src"), {
          recursive: true,
          withFileTypes: true,
        })
          .filter((entry) => entry.isFile())
          .map((entry) => resolve(entry.parentPath, entry.name))
          .sort();
        for (const file of [...files, resolve(root, "../../pnpm-lock.yaml")])
          hash.update(readFileSync(file));
        return html.replace(
          "BUILD_FINGERPRINT",
          hash
            .update(readFileSync(resolve(root, "workbench.html")))
            .digest("hex")
            .slice(0, 12),
        );
      },
    },
  ],
});
