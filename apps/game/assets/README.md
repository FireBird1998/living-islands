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

## First Light explorer

Use `pnpm dev` and open `/character.html` for the front, quarter, side and back views. Pick an animation and rotate the figure. On `/cliff.html?seed=42&trace`, moving drives the same rig from actual distance, heading changes and vertical movement. The controller retains authority over contact, speed, collision and recovery. The training stage keeps its simple figure.

The 1.46 m explorer faces +Z in the GLB. The gameplay adapter rotates the model by π to match the controller. The root stays between the feet. The spine carries the pack, the pack carries the brass emblem and the lower cape has its own joint. Walk and Run share a distance phase over 1.44 m and 1.84 m respectively. Attaching the gait to distance lets the same foot remain planted as speed changes. Turn and Land blend over short intervals without blocking player input. Jump and Fall follow vertical motion. Look is available for inspection.

Run `pnpm validate:explorer` to check the catalogue, source hashes, scale, clips, skin, sockets, knee-to-boot distances and planted contact samples. Run `pnpm test:explorer` with installed Chrome and the Playwright recording tools for stills and a video in `.workspace/l07/`. Run `LOCAL_CHROME=1 pnpm test:controls` for both route captures and the observed clip names. When working from a source archive without Git, set `LI_GAME_REVISION` to the exact exported commit.

To rebuild the source, run the scale handoff above first, then `blender --background --factory-startup --python-exit-code 1 --python apps/game/assets/export_explorer.py`. The worker writes an editable Blender scene, GLB and local-review catalogue to `.workspace/models/`. The Python scripts are the reproducible source. Validate a candidate in an isolated branch using the matching GLB and JSON. Compare the report and inspect the clips before replacing a pinned revision. Re-exports require their own clearance.

### Explorer credit

[First Light explorer revision 1](explorer.glb) by Living Islands contributors. Original Codex-assisted Blender design and animation. The model and its eight embedded animation clips are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes when adapting this asset. See the [catalogue](explorer.json) for the digest and clip names. The [generator](export_explorer.py) and [rig tools](character.py) are [MIT licensed](../../../LICENSE).

## Lumi

Use `pnpm dev` and open `/character.html?actor=lumi`. Check the leaf-shaped ears from the front, the plume in profile and the gaze from behind during LookBack. Trail distance uses the cliff camera height of 2.65 m, boom of 5.6 m and 48° vertical field of view on the neutral stage. The pale tip uses vertex colour. Scene lighting and the route behaviour are separate passes.

Lumi stands 0.645 m tall at rest including the ears. The skin faces +Z. All four performances run in place. Wait holds the paws still as the ears flick independently. LookBack turns the head over the shoulder. Investigate lowers the muzzle. Follow uses a 0.48 m stride with diagonally opposite paws in phase. Each pair contacts the ground within 0.2 cycles on either side of its stance centre. At a given speed, advance the gait by distance divided by stride. The viewer uses the authored rate of one cycle per second. A 200 ms smooth blend preserves current weights and phase when interrupted. The viewer demonstrates motion transitions. The companion controller owns route steering.

Run `pnpm validate:lumi` for the catalogue, rig, motion and contact report. Use `pnpm test:lumi` with Chrome and the same recording tools as the explorer. Inspect the four views, clip stills, trail-distance frames and `study.webm` in `.workspace/l08/`. In an archive set `LI_GAME_REVISION` to the exported commit.

Rebuild with `blender --background --factory-startup --python-exit-code 1 --python apps/game/assets/export_lumi.py`. The Blender file, GLB and local-review catalogue go into `.workspace/models/`. Inspect a candidate in isolation and obtain clearance for that exact export.

The runtime keeps each blended paw at least 32 mm above the local floor at its joint, placing the sole at ground height. The validator measures stance drift, leg length, paw tilt and the lowest sole during transitions. It rejects extra geometry and non-rigid weights.

### Lumi credit

[Lumi revision 1](lumi.glb) and the four embedded animations by Living Islands contributors. Original Codex-assisted Blender design and animation licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes when adapting the asset. The [catalogue](lumi.json) records the digest and clips. The [generator](export_lumi.py) and [rig tools](character.py) remain [MIT licensed](../../../LICENSE).

### Meadow butterfly credit

The [journal plate](../src/workbench/journal.tsx) and [in-world butterfly](../src/rendering/cliff.ts) are original artwork by Living Islands contributors, created with Codex-assisted SVG and Three.js drawing. These two depictions are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes when adapting the artwork. The interface and rendering code remain [MIT licensed](../../../LICENSE).

## Whispering Grove scenery

Run `pnpm dev` and open `/cliff.html?seed=42`. Compare with `&blockout`. Both use the same validated banks, trunk locations, bridge, rails, mill and wheel colliders. The house sits on its foundation centre and the bridge origin is the centre of its level walking surface. The wheel turns around local X at the authored 1.55 m axle height, driven by the simulation clock. The shrub and mossy stone are decorative. The wheel and the water effects can be reviewed separately.

Rebuild the scale reference first. Use `blender --background --factory-startup --python-exit-code 1 --python apps/game/assets/export_grove.py` in a separate process. The editable study, six GLBs and manifest are under `.workspace/grove/`. Only copy a candidate into the development catalogue on an isolated branch. Re-exporting requires fresh review and clearance.

Use `pnpm validate:grove` for source and model digests, offsets, geometry, deck edges, foundation and rotating clearance. After browser setup, run `LOCAL_CHROME=1 pnpm test:grove` for six matched camera pairs, scene counters and a rotating wheel study in `.workspace/l12/`. Use `pnpm test:controls` for real walks across the bridge and `pnpm test` for rail, threshold and obstruction regressions. Use `LI_GAME_REVISION` for the exact revision when testing a source archive.

### Grove scenery credit

The [mill house](grove/MillHouse.glb), [waterwheel](grove/Waterwheel.glb), [footbridge](grove/Footbridge.glb), [grove tree](grove/GroveTree.glb), [fern bush](grove/FernBush.glb) and [mossy stone](grove/MossStone.glb) are original models by Living Islands contributors, created with Codex-assisted Blender modeling. These six revision 1 exports are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes when adapting the models. The [catalogue](grove/grove.json) lists their SHA-256 digests. The [generator](export_grove.py) and rendering code remain [MIT licensed](../../../LICENSE).

### Distant visitor credit

**Development spoiler** · [Driftwhale revision 1](driftwhale.glb) and its embedded Bank animation by Living Islands contributors, created with Codex-assisted Blender modeling and animation. Both are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes when adapting the asset. The [generator](export_driftwhale.py) and [rig tools](character.py) remain [MIT licensed](../../../LICENSE).

Use `blender --background --factory-startup --python-exit-code 1 --python apps/game/assets/export_driftwhale.py` in a separate process. Inspect the editable source and export under `.workspace/models/`. Re-exported candidates need fresh clearance. The [catalogue](driftwhale.json) records the approved digests. The origin lies at the centre of buoyancy. The 13-joint skin faces +Z, has no collision and performs the ten-second bank in place. The simulation supplies the path. Run `pnpm test` to check all weights and indices, clip continuity and mesh identity. Use the [outlook test](../../../CONTRIBUTING.md#test-the-outlook) to inspect it at play distance.

### First Light sound sources

The [Web Audio synthesizer](../src/audio/synth.ts) creates each sound locally from arithmetic and oscillators. There are no recordings, sample libraries, voice models or external arrangements. These are development effects. The watermill has no mechanical track.

| Sound        | Source and trigger                                                       |
| ------------ | ------------------------------------------------------------------------ |
| Wind         | Filtered seeded noise shaped by walking speed and a slow oscillation     |
| Water        | Two bands of noise positioned at the waterfall with distance attenuation |
| Grass        | A brief high rustle with a soft falling tone at boot contact             |
| Wood         | A lower tap with two resonances when the planted boot is on the deck     |
| Lumi         | Two short rising tones at the first curious approach                     |
| Distant call | Four descending partials at the outlook cue                              |

Original sound design by Living Islands contributors with Codex-assisted Web Audio synthesis. The six sounds in revision 1 are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit the contributors, link the license and indicate changes if adapting them. The synthesizer source remains [MIT licensed](../../../LICENSE). Private review recordings are excluded.
