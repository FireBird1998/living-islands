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
