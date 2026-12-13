# Scale reference

The F04 fixture checks the Blender to Three.js handoff. It is a local synthetic test. Keep generated models and manifests in `.workspace/f04/` and out of releases. The generator is project code. Asset clearance remains separate.

Run from the repository root after the [normal install](../../../CONTRIBUTING.md#run-the-contributor-build). The export step requires a separate background process with Blender 5.2.5 LTS. The script rejects interactive sessions and clears its own background scene. Use the path to the Blender executable on your machine.

```sh
blender --background --factory-startup --python-exit-code 1 --python apps/game/assets/export_reference.py
pnpm validate:assets
```

The export produces six uncompressed binary glTF files with matching JSON catalogues. The valid reference must pass. The other exports must fail for incorrect height, incorrect width, reversed facing, a rotated socket and a missing socket respectively. The test also mutates catalogue entries in memory to verify missing credit, duplicate IDs and source revision checks. A damaged file must fail the digest check. Re-export after changing the generator.

## Authoring guide

- One Blender unit is one metre. Use metric scale 1, Z up and front toward −Y in Blender. Export with Y up. The runtime uses metres, Y up and front toward +Z.
- Centre the origin on the floor. Keep transforms at identity. The `ScalePost` mesh spans 0.2 × 1 × 0.2 metres in runtime coordinates. Its child empty `SocketTop` sits at (0, 1, 0). Compare world bounds and socket alignment to 0.1 mm.
- Use a named material slot, here `ReferenceOchre`. Use stable, case-sensitive action names for animated models, for example `Idle` and `Walk`, and list exported clips in the manifest. This reference is static and exports no animations, lights or cameras.
- Use one manifest entry per stable ID and revision. Record units, origin, bounds, dependencies, measured triangle count, byte size, material slots, sockets and clips. Retain the credit, clearance, generator path, generator SHA-256 and GLB SHA-256 with each handoff. The validator is specific to this reference.

## Measure the scale reference in Chromium

After exporting and [installing the browser](../../../CONTRIBUTING.md#check-the-classic-viewport), run `pnpm test:scale`. This builds an isolated measurement page with the game viewport. It serves the verified export and a deliberately truncated copy on loopback. The normal game build contains neither file.

The first visit uses a fresh browser context. The second reuses its cache. Compare the cold and warm screenshots in `.workspace/f08/` and check that the post spans the metre guide. The test checks the model bounds, rendered dimensions, draw calls, asset body and transfer sizes and 60 frame intervals per visit. The broken-file screenshot must identify the rejected model.

Keep `results.json` with the screenshots. It records the Git revision, fixture revision, machine label and digests for the built JavaScript and model. Set `LI_MACHINE` to a nonpersonal label such as `main-mac`. For an exported checkout without Git metadata, set `LI_GAME_REVISION` to the exact commit used for the export. The post must draw on every sampled frame. Timing starts at navigation. The first draw estimate is sampled at the frame callback following the first render with the model. Intervals measure animation callbacks, not GPU durations. Chromium uses SwiftShader at 1024 × 640. These results describe the local scale page only.
