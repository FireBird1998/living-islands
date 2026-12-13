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

Use `pnpm dev` for the development server. Open the local URL Vite prints and check for **Development build** beside the training ground. Stop it with Ctrl+C. After building, run `pnpm preview` and check for **Production build** at the new URL. A page stuck on “Loading app…” means the entry script failed to run.

| Command          | What it checks                                                                     |
| ---------------- | ---------------------------------------------------------------------------------- |
| `pnpm lint`      | Biome checks source formatting, imports and lint rules.                            |
| `pnpm typecheck` | TypeScript checks `apps/game/src` without emitting files.                          |
| `pnpm test`      | Check bundled assets and validate scenarios with Node’s test runner. |
| `pnpm check`     | Lint, type checking and tests in order.                                            |
| `pnpm build`     | Type checking followed by the Vite production build in `apps/game/dist`.           |

Commit dependency changes together with `pnpm-lock.yaml`. Keep installed dependencies, build output and local setup files out of version control.

## Check the Classic viewport

The training ground uses seed 42 and content revision 1. Its stone arch marks the landmark and the round pad marks the spawn. The viewport uses WebGL 2. If graphics are unavailable, the page explains how to retry. Press Enter on **Retry graphics** after graphics become available. **Restart scene** creates a fresh viewport.

After installing dependencies, run these commands from the repository root.

```sh
pnpm --filter @living-islands/game exec playwright install chromium --only-shell
pnpm build
pnpm test:browser
```

The browser test serves the production build on loopback. It uses Chromium with software rendering, simulates unavailable WebGL 2, retries from the keyboard, alternates landscape and portrait across ten restarts, forces context loss and recovers. It checks draw calls, canvas replacement, live contexts, pending animation callbacks and listener counts. Screenshots, logs when redirected and real browser video belong in the ignored `.workspace/f03/` folder. These runs do not measure hardware performance.

## Replay the training ground

Run `pnpm test` for the headless replay. Look for the seed 42 trace. At 30, 60 and 120 display updates per second the same one-second input recording should produce 60 simulation ticks, inspections at ticks 1, 3 and 59, and final revision 3.

Live input targets the next simulation tick. Recorded samples use their original tick. Call `pause()` on suspension and `resume()` on return. Pause clears both held and queued input. The first frame after returning sets the clock without simulating the hidden interval. During a visible stall the driver runs up to five ticks and reports discarded wall time in tick units. Reset replaces the session and invalidates its old callbacks.

## Author a training ground

The [sample program](apps/game/src/fixtures/training-ground.openui) uses published `@openuidev/lang-core` 1.3.0 with Zod 4.6.7 in the lockfile. The game loads this small static subset in the fixture tests without React, a model or network access.

```text
root = Fixture("training-ground", 42, 1, [arrival, marker])
arrival = Spawn("start", 0, 0)
marker = Landmark("stone", 1, -2)
```

Use one call per line, double-quoted IDs, commas, and numbers in JavaScript’s standard string form. Name each declaration once, starting with a lowercase letter. The root takes an ID, seed, content revision and ordered references. Each entity takes an ID and X and Z coordinates in metres. Use one spawn and keep every point within 4.5 metres of the centre. The fixture supports up to 16 entities and 4,096 characters.

Run `pnpm test` to compare the decoded program with the JSON fixture and see the rejection diagnostics. The [broken program](apps/game/src/fixtures/missing-reference.openui) references an undefined name. Invalid or incomplete programs leave the accepted program, scenario and edit revision intact. Use revision zero for the first activation. Each successful edit advances the edit revision independently of the authored content revision.

## Explore the training ground

Run `pnpm dev` and select **Explore**. The training ground uses a temporary figure and a checkpoint on the round pad. Run into an arch pillar to test the collision. Walk backwards over the ledge to test the safe return. **Restart scene** exits the course.

| Action | Keyboard and mouse | Standard gamepad |
| --- | --- | --- |
| Move relative to the camera | WASD | Left stick |
| Turn camera | Drag or left and right arrows | Right stick horizontally |
| Jump | Space | A |
| Pause and resume | Escape | Menu |

The course pauses on focus loss. Resume explicitly, then press a movement key again or return the stick to neutral before moving. The controller uses Rapier with a 60 Hz fixed step. Cosmetic ground cover and the floating jewel do not block movement.

After the [browser setup](#check-the-classic-viewport), run `pnpm build` and `pnpm test:route`. The test uses a real Chromium page, keyboard events and a simulated standard gamepad. It records a local video, screenshots and a tick-indexed input trace in `.workspace/f07/`. It replays consumed input in a separate Rapier world and checks position within two millimetres, grounding, camera direction and returns. The test uses `?trace` to expose poses and log normalized controls locally. The synthetic gamepad does not verify physical devices.

## Verify Classic offline

After the [normal install](#run-the-contributor-build) and [Chromium setup](#check-the-classic-viewport), run `pnpm verify:classic` from the root. The runner stops at the first failure in `check`, `build`, `test:browser` or `test:route`. It requires no inference service, credentials, hosted environment, Blender or player saves. Each browser test starts a loopback preview and a disposable browser context. The course test blocks requests outside its preview origin.

To inspect the authored fixture manually, add `?trace` to the preview URL. Confirm seed 42 and the IDs `start` and `stone`. Select **Try invalid edit** and check that edit 1 stays active when the reference is missing. Select **Explore** and try the controls. Trace mode records normalized input in the browser console.

Look in `.workspace/f09/latest.log` for the current transcript. Failures also create a separate timestamped log that survives a successful retry. For a deliberate failure, change `marker` to `absent` in the sample program’s root line in a disposable checkout. Verify the command fails, restore the original line and repeat. Keep local paths and logs private.

The separate [Blender handoff and scale checks](apps/game/assets/README.md) run on an asset workstation. Generate the files before running `pnpm validate:assets` and `pnpm test:scale`. They are independent of the regular browser setup.

The [proposed pull request workflow](.github/proposals/classic.yml) is inactive pending authorization for hosted runs. It uses the same Classic command with read-only repository access and no project secrets.

## Inspect the restored First Light route

The [restored scene](apps/game/src/fixtures/first-light.openui) and [denser variant](apps/game/src/fixtures/first-light-dense.openui) describe the same route with seed 42 and content revision 1. Run `node --test apps/game/test/first-light.test.mjs` after installation. The normalized comparison lists landmark IDs and positions, any differences and both tree counts.

The `FirstLight` root takes the scene ID `"first-light"`, seed, content revision and a list of named references. Include one each of `Spawn`, `Observation`, `Bridge`, `Cottage`, `Waterfall`, `Lookout` and `Forest`. Supply a unique ID and X and Z in metres within 64 m of the origin. These are provisional ground anchors for the walk test. Forest also takes an integer from 1 to 96. Try changing 32 to 64. The six landmarks keep their IDs and positions.

Use `activateFirstLight(null, source, 0)` for a new fixture. For edits pass the current active object and its edit revision. Use the returned read-only scenario to inspect `landmarks` by role and `forest.count` for density. A rejected edit returns a diagnostic and the original active object. The authored content revision stays separate from this edit counter. This development scenario has no adventure progress or save access.

## Run the developer workbench

Use `pnpm dev` and open `/workbench.html` on the printed local origin. The separate development entry runs an isolated fixed-step session and shows the authored route as a plan. The dots represent the seeded woodland count. This view tests fixture controls before the 3D route is connected. The regular production build excludes the workbench.

Choose the restored grove, dense woodland or training ground. Changing the scenario or seed discards the current run. Seeds are integers from 0 to 4294967295. Start creates a fresh in-memory session. Reset starts another with the same seed. Abort discards it. Losing focus pauses the clock. Resume explicitly.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Change fixture | Left / right outside seed input | D-pad left / right |
| Adjust seed | Up / down or enter a number | D-pad up / down |
| Start | S | A |
| Pause or resume | P | Menu |
| Reset | R | X |
| Abort | Escape | B |

Record the build fingerprint, variant, seed, content revision and run identifier with each trace. The fingerprint hashes the game source, lockfile and workbench markup at page load. Reload after code changes. The run label shows the last eight characters of a fresh fixture UUID. No player profile is needed.

After installing Chromium, run `pnpm test:workbench` for a disposable keyboard and simulated gamepad session. Inspect the recording, screenshots and reset trace under `.workspace/l03/`. The test compares a synthetic profile byte for byte and detects storage access. Run `pnpm test` for late callback and production exclusion checks.

## Walk the First Light blockout

With `pnpm dev` running, choose either First Light fixture in the workbench and follow **Walk the cliff route** or press Y on a standard controller. This opens a fresh 3D session with the selected variant and seed. You can also open `/cliff.html?seed=42` directly. Use WASD, arrow keys or drag to turn, Space to jump and Escape to pause. The browser Back action or Workbench link leaves the walk.

Follow the flowers to the bridge, then pass the cottage on the left. Turn right toward the falls, follow the path to the outlook and return to the ridge. The deck is 3 m wide and 8 m long. Both side rails block walking. A fall returns the explorer to the last grounded bank position at least 1.5 m from its edge, with the ridge as fallback. Use `&blockout&scale` for a temporary distant silhouette, `&dense` for the second forest count, or `&blocked` for the deliberate crossing barrier. Use `&blockout` to compare the [scenery kit](apps/game/assets/README.md#whispering-grove-scenery) against the original scale proxies. The workbench and cliff page stay out of the production build.

After browser setup, run `pnpm test:cliff`. The default uses Playwright Chromium. Use `LOCAL_CHROME=1 pnpm test:cliff` to select installed Chrome with GPU acceleration. The test follows the authored waypoints using keyboard events and checks the barrier separately. Inspect `.workspace/l04/` for the uninterrupted round trip followed by the blocked pass, screenshots, sampled stops and a top-down plot of observed movement. Run from a Git checkout. The test traces the walk through `?trace&scale` and never writes player data. Run `pnpm test` for headless Rapier checks of both rails, a fall and the return trip.

### First Light controls

In the cliff study hold left Shift or press the left stick to run. The left stick moves and the right stick turns. A jumps and Menu pauses. Press Escape or use **Pause & controls** to change key bindings, pad buttons, stick sides, look speed, dead zone, field of view, automatic running or reduced motion. Select a binding and press the new input. Conflicts swap. B is reserved for cancelling controller capture. Use Tab and Enter or D-pad and A to navigate. Resume via the first button, Escape or B. Changes apply only to the current walk. Release held controls after resuming. Keyboard input remains available if gamepad access is denied or the pad disconnects.

The simulation steps at 60 Hz. Walking starts at 3.6 m/s. Holding run blends to 6.4 m/s over nine ticks with cubic smoothstep. Reversal and release are immediate. Full turn input gives 2.4 radians per second before sensitivity. Stick magnitude on each axis scales linearly from the dead zone (default 0.18) to full deflection. Jump starts at 6 m/s against 18 m/s² gravity. The figure turns along the shortest arc with exponential damping at 24 per second. Limb poses blend at 23 per second. A clear camera sits 5.6 m behind the figure at 48° vertical field of view. It shortens immediately around blockers, recovers at 7 per second and hides a blocking group closer than 2.8 m. Reduced motion removes gait bob and vertical jump tracking.

Run `pnpm test:controls` after the browser setup above. Use `LOCAL_CHROME=1` for installed Chrome. Each input method runs from the ridge to the outlook with a reversal at the cottage, then continues at the outlook for pause under input, a missed jump, recovery, remapping and turning. Inspect `.workspace/l05/keyboard` and `.workspace/l05/pad` for video, frames, path and trace. The controller pass uses a scripted standard Gamepad API device and includes a disconnect check. Physical controller feel needs hands-on review.

### Test the butterfly observation

Run `pnpm --filter @living-islands/game exec node --test test/observation.test.mjs` from the repository root. This headless check uses the authored patch, seed 42 and both woodland densities. It walks the Rapier controller to the patch and checks the projected entry. A separate obstruction fixture places a trunk between the explorer and the butterfly.

The fixture host binds the validated observation landmark, collision layout and current controller pose with `observationSite`. A visible target needs a clear segment from eye level to the butterfly within 2.5 m. A cue alone grants nothing. The session checks the `observe` intent again at commit time. The first success creates one immutable event and advances the revision. `projectJournal` supplies the title, description and illustration text with English fallback. Reset requires a fresh site binding for the new controller and carries no discovery forward. This check needs no UI, account or save.

### Compare meadow settings

Open `/cliff.html?seed=42&quality=high` and repeat with `quality=low`. High is the default. Low samples one in three candidate clusters and disables the directional shadow pass. Both keep the same footpath, violet patch and butterfly. Walk off the trail to part the grass. Watch the breeze roll across the flowers, then enable **Reduced motion** to stop the gusts. Pausing freezes the clock.

Run `LOCAL_CHROME=1 pnpm test:meadow`. Compare the ridge, flower patch and outlook in `.workspace/l13/`. The study matches camera matrices, tests moving and still frames, and records draw calls and triangles for each quality in `compared.json`. Counts include shadow passes and exclude the explorer and companion. Inspect `study.webm` for the moving close view. Run `LOCAL_CHROME=1 pnpm test:controls` for actual walks and `LOCAL_CHROME=1 pnpm test:journal` for the discovery with reduced motion at both qualities. For an exported checkout set `LI_GAME_REVISION` to the source commit.

### Inspect the stream and Veil

Use `/cliff.html?seed=42` in development. Look east from the bridge at the mill race. Follow the trail around the cottage to the waterfall. At the outlook, drag to turn through a full circle. The lit spray, mill channel and cloud banks are visual effects. They do not affect footing or observation. Low reduces the spray and cloud mesh detail, and skips the water glints. Reduced motion stops the moving water texture, spray and drifting sky.

Run `LOCAL_CHROME=1 pnpm test:water` for the six camera pairs, a close view through the mist and an eight-second panorama for each setting. The study holds grass and shadows on High while changing the water and sky. Compare the two runs in `.workspace/l14/compared.json` and inspect `study.webm`. Frame timestamps include browser recording overhead. Use `LOCAL_CHROME=1 pnpm test:cliff` for an uninterrupted walk and return with the real player controls. See the meadow instructions for revision tagging in archives.

### Test the outlook

Walk past the falls and approach the outlook. Keep moving or turn away. Visiting twice during the same walk should result in a single pass. Reload the cliff fixture for a fresh walk. The journal is optional. The fixture does not write an adventure save.

Run `LOCAL_CHROME=1 pnpm test:encounter` for an uninterrupted recording, screenshots and cue samples in `.workspace/l15/`. The second walk uses Low and includes a discovery, opening the journal and turning away. The browser uses real key events. The call event triggers the local sound mix and caption. See the [asset notes](apps/game/assets/README.md#distant-visitor-credit) for production details.

### Read the First Light field journal

Open `/cliff.html?seed=42` in the development server. Press J or View to read the empty page. Return with Escape, B or **Back to the trail**. Approach the violet flowers on the left until **Observe** appears, then use E, X or the button. Open the book again. The new observation becomes a known entry after reading. Each walk starts fresh. Add `&missing-media` to check the text fallback. The D-pad scrolls enlarged pages.

The session checks range and sightlines before recording a discovery. The OpenUI component renders authored local text and art from that discovery. No model, network service or player saves are needed.

After the browser setup run `LOCAL_CHROME=1 pnpm test:journal` with installed Chrome, or omit the variable for Playwright Chromium. Inspect `.workspace/l11/journal.json`, the PNGs and `journal.webm`. The trace includes poses, the accessibility tree and Guidepup virtual screen reader phrases. It checks heading, observation, description and return button order, repeated remounts, camera rotation, focus recovery and a rapid Observe then Journal. The pad uses scripted Gamepad API events. Repeat with a physical controller and native screen reader for the hands-on accessibility pass.

### Play First Light

Open `/cliff.html?seed=42` with `pnpm dev`. Travel from the ridge to the outlook. Watch Lumi near the flowers. Observe with E and check the field journal with J, or cross the bridge first and return later. Pause and change **Scene detail** to adjust grass, water, clouds and shadows. Resume to continue the same walk. Reload to begin a fresh session. This local Classic route needs no AI service or campaign save.

Run `LOCAL_CHROME=1 pnpm test:first-light` to record the walk and a second approach in the opposite order. In `.workspace/l19/`, `walk.webm` captures the browser uncut without sound. `walk.json` records build, seed, model digests, contacts, scene events and console errors. Compare the view before and after the detail change. Use `pnpm test:audio` for a separate canvas recording with the live mix.

### Walk with Lumi

The walk uses Lumi’s four animated clips. The blockout retains the scale proxy. Walk toward the violet flowers, pause a few metres away and watch Lumi investigate and turn back. Leave early, reach the flowers first or reverse halfway across the bridge. There is no escort gate.

The fixed-step companion reads the explorer pose and the authored footprint. It takes direct safe segments or searches the bank and deck grid around obstacles. It cannot change player physics. The trace exposes heading, distance travelled, behaviour and requested clip for later rig integration.

Use `pnpm test:companion` after browser setup. Set `LOCAL_CHROME=1` for installed Chrome. Inspect `.workspace/l09/walk.webm`, `walk.json` and the detour, look-back, reversal and crossing frames. The JSON includes the actual sampled explorer and companion poses. Run `pnpm test` for the dense grove, comparison against the same explorer inputs without a companion, blocked crossing and arrival order.

### Inspect the live scene

Start the development server and choose **Inspect the live scene** from a First Light fixture in `/workbench.html`. Select an entity to read its position and collision boxes in metres. The first triple on each solid is width, height and depth. The second gives the centre. Click the scene to return to walking.

The inspector shows the active seed, content revision and activation number. **Apply source** validates the entire OpenUI document. Invalid edits keep the current walk and selection. An accepted edit starts a new walk and increments the activation number. **Reset walk** clears the selection and journal while keeping the last accepted document. **Open scenario** opens the accepted scene in a new tab. The source travels in the link fragment. Keep this link local and use fixture data only.

The readout samples the current session about six times per second. It shows the last completed render, frame intervals over up to 120 active frames, dropped simulation ticks and time from starting a walk to the first frame callback. Use the dedicated performance runs for qualification.

Run `LOCAL_CHROME=1 pnpm test:inspector` with installed Chrome. Find the video, screenshots and revision assertions in `.workspace/l17/`. Opening the regular route without `inspect` or `trace` leaves both tools off.

### Listen to First Light

Open `/cliff.html?seed=42` on the local development server. Movement on a controller, a button, a key or a pointer action starts the mix. If browser policy blocks controller activation, tap the scene or press a key. Directional captions work even with audio unavailable. Use **Pause & controls** to change Ambience, Effects, Mute and Directional captions for this walk. Restore defaults returns to 75% ambience and 85% effects.

Walk past the flower patch, cross the bridge, approach the falls and reach the outlook. Turn during the distant call. Each caption follows the camera. Pause or open the journal to silence the mix. Resume during a cue to see the remaining caption without replaying the sound.

Use `LOCAL_CHROME=1 pnpm test:audio` and `LOCAL_CHROME=1 pnpm test:muted` after browser setup. Both set ambience to 85% and effects to 100%. Inspect `.workspace/l16/audible/` and `.workspace/l16/muted/`. Each contains the canvas recording with its synchronized post-master track in `mix.webm`, the complete silent browser recording with overlays in `walk.webm`, and `walk.json` with sound levels and five pause, dispose and reload checks. No microphone input is used. See the [source ledger](apps/game/assets/README.md#first-light-sound-sources).

### Run the automated explorer

Open the [live inspector](#inspect-the-live-scene) and select **Run from spawn**. A fresh walk starts from the accepted program and seed. The explorer follows the public trail through the same keyboard handler as the player. It steers toward each stop, waits for a visible observation, uses E, opens the journal with J and checks the rendered entry. It crosses to the outlook, turns during the pass and verifies control again afterwards. Avoid manual inputs during the run. **Abort** releases held keys. Starting again creates a fresh session.

**Save trace** keeps a local JSON record of the build, seed, session, attempted input edges at their dispatch ticks, completed steps and first failure. The clock pauses while the book is open, so its timeout uses elapsed time. A second without forward progress while walking ends that step early. **Save frame** captures the scene on the failure frame. Keep the matching source link with traces from edited scenarios.

Run `LOCAL_CHROME=1 pnpm test:journey` for the abort, two passes and a deliberate blocked crossing. Inspect `.workspace/l18/` for the trace files, consumed simulation inputs, screenshots and browser recording. The runner sends keyboard events through the page. It never moves the explorer directly, writes a discovery or advances the simulation clock.

### Check the integrated First Light route

Use a local checkout and the installed Chrome browser with GPU acceleration. Set `LOCAL_CHROME=1` for the following checks. Keep the reports and recordings under the ignored `.workspace/` directory.

| Command | What to verify | Evidence folder |
| --- | --- | --- |
| `pnpm test:controls` | Keyboard and simulated gamepad walks, held controls across pause, disconnect, remapped jumps, reduced camera movement and edge recovery | `l05/keyboard`, `l05/pad` |
| `pnpm test:recovery` | A missing model stops loading safely. Restore it and reload. Walk, drag to turn, pause, try dragging and resume. Check that the heading stays fixed. Repeat from fixture selection through discovery, the journal, pause and resume using only simulated gamepad inputs. | `l22` |
| `pnpm test:journal` | Focus, keyboard and simulated controller return, enlarged text, missing illustration and virtual reader output | `l11` |
| `pnpm test:muted` | Enlarged captions, reduced motion and silence through the encounter | `l16/muted` |
| `pnpm test:inspector` | Reject an invalid edit without replacing the current walk, apply a valid edit and reset | `l17` |
| `pnpm test:journey` | Abort, two full automated walks and a deliberate obstruction | `l18` |
| `pnpm test:first-light` | Ordinary route, scene detail changes, fresh session and a detour that crosses before observing | `l19` |

Run `pnpm verify:classic` separately with the Playwright browser installed. The build test checks that the normal bundle omits the workbench, inspector and automated explorer. The virtual reader exercises the journal. Assess native screen reader behaviour and physical controller feel separately.

### Measure First Light

Use [the local benchmark guide](apps/game/browser/BENCHMARK.md) for the matched rendering comparison, cold and warm loads, route timings and limitations. Keep timing runs separate from video capture.
