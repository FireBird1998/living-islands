# Contributing to Living Islands

We are working out how exploration and restoration should feel in the first island, Whispering Grove. Design feedback is welcome in [GitHub Issues](https://github.com/FireBird1998/living-islands/issues).

A useful suggestion starts with a moment in the game. Describe what the player notices, what they can try and how the island responds. For example, if restoring a stream turns a waterwheel, what does the player discover when the wheel starts moving?

Please discuss implementation ideas in an issue before starting a large change.

Please hold off on submitting artwork, music, 3D models and other media until the project has published asset contribution terms. Code contributions use the project's [MIT License](LICENSE).

## Run the contributor build

Use Node.js **24.22.3** (see `.node-version`) and pnpm **10.3.0**. Start in the repository root. No account, inference provider, API credentials or Blender installation is required. The first install needs access to the public npm registry.

If `pnpm --version` already prints `10.3.0`, skip this setup. Otherwise use Corepack from Node 24 to put a pnpm shim on your PATH. This example for macOS and Linux uses a local ignored folder and changes only the current shell.

```sh
mkdir -p .workspace/bin
corepack enable --install-directory .workspace/bin pnpm
export PATH="$PWD/.workspace/bin:$PATH"
```

Run the export again in a new shell. The shim reads the repository's `packageManager` pin. A standalone `corepack pnpm` invocation alone leaves nested scripts without the `pnpm` command.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

Use `pnpm dev` for the development server. Open the local URL Vite prints and check for **Development build** under Living Islands. Stop it with Ctrl+C. After building, run `pnpm preview` and check for **Production build** at the new URL. A page stuck on “Loading app…” means the entry script failed to run.

| Command          | What it checks                                                                     |
| ---------------- | ---------------------------------------------------------------------------------- |
| `pnpm lint`      | Biome checks source formatting, imports and lint rules.                            |
| `pnpm typecheck` | TypeScript checks `apps/game/src` without emitting files.                          |
| `pnpm test`      | Node's test runner builds the app in memory and checks its local asset references. |
| `pnpm check`     | Lint, type checking and tests in order.                                            |
| `pnpm build`     | Type checking followed by the Vite production build in `apps/game/dist`.           |

Commit dependency changes together with `pnpm-lock.yaml`. Keep installed dependencies, build output and local setup files out of version control.
