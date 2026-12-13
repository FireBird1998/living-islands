# First Light renderer measurements

Use `pnpm benchmark` from the repository root with Chrome installed and other GPU workloads stopped. Allow several minutes. Use `pnpm benchmark --quick` for a smoke check. Use `pnpm benchmark --startup` to repeat the load series alone in `.workspace/l21/startup`. On a remote Mac where Chrome exits between contexts, add `--isolate` to start each comparison case in its own browser process. This changes process cache reuse, so report these timings separately. All modes use a fresh browser profile and a private loopback build with the development walk enabled. The regular game build has no benchmark entry. Keep the local output in `.workspace/l21`. Never serve the fixture directory publicly.

## Reading the evidence

- `benchmark.json` identifies the checkout, hash of the instrumented output, hardware, browser, viewport, session inputs and raw samples. A smoke check omits Low and the renderer warm-up. Use the full run for comparisons. Run zero warms up each integration or quality. Use runs 1–3 for reporting.
- Every summary array of timing percentiles lists the median, p95, p99 and maximum in milliseconds using nearest ranks. Draw calls and triangle summaries use the same ranks in their own units. Frame intervals are animation-frame timestamps. Submission and update measure main-thread work. Simulation is part of update. Shader compile and link timings cover synchronous WebGL calls only. These measurements cannot isolate GPU execution time.
- The integration test alternates order. It runs a fixed 240-frame camera path on the same High scene with both rigs, the mill, water, vegetation and a distant pass. React Three Fiber owns the frame dispatch through a single frame hook and a shared Three.js scene. This tests the cost of that integration, excluding per-object React reconciliation. Each run gets a fresh page and includes its initial draw. First-frame shader work can affect the maximum. Each sample gives timestamp, CPU work, calls and triangles. Compare `direct.png` and `fiber.png` at the final frame. The runner checks geometry counts throughout.
- The separate TSL gradient checks the actual backend selected and compares `webgl.png` and `webgpu.png` when available. A WebGL fallback gives no WebGPU result. Inspect the screenshots alongside the reported maximum channel error, mean RGB error and count of pixels differing by more than three channel levels. This experiment covers only the sample material.
- Startup uses 100 Mbps with 40 ms latency and 10 Mbps with 100 ms latency. Each cold load clears the browser HTTP cache. A warm load revisits the same URL. Driver and browser process caches may persist. UI means first contentful paint. Control measures from navigation until the renderer submits a frame showing the explorer displaced over 4 cm after W. This includes automation delay. Response isolates time from keydown in the page to the same submission. The probe reads the interpolated position at the camera mount. Neither measurement includes display scanout. Transfer sizes come from Resource Timing. The private preview uses its actual content encoding. This measures a fresh walk without an adventure save.
- The real walk uses synthetic keyboard events from the automated explorer. The inspector stays active with its side panel hidden so the canvas is 1920 × 1080 at device scale 1. High and Low each use a warm-up and three measured resets. No browser video recording runs during timings. Use `pnpm test:journey` separately for video. Samples give timestamp, update and render submission, calls, triangles, simulation milliseconds, tick, session, X, Z, pause, cumulative dropped ticks, geometries, textures and programs. Heap samples are taken after a forced collection between walks. Counts and short heap trends cannot establish a long-session memory bound.
- For a manual comparison open `/cliff.html?seed=42` in development. Start from the ridge, turn off the path, return to the flowers, observe, read the journal and walk past the mill and falls. Record how the camera and controls feel, the device and browser, the build and any visible stalls separately from automated results.

## Local First Light results · 14 December 2026

Keep **direct Three.js with WebGL 2** for the playable scene. Both integrations reached the display cadence with the same scene. The results give no clear timing reason to change the current integration. Keep React Three Fiber available for authoring experiments. Keep WebGPU experimental until water, foliage, shadows, rigging and the full encounter have been compared.

Measured on an Apple M3 Pro, Darwin 27.0.0, Chrome 158.0.8127.108, ANGLE Metal, 1920 × 1080, DPR 1, seed 42, content revision 1. Local headless browser with GPU enabled. The comparison and route series used commit `0e75ed6`, build `90907caf06923f3e`. Startup below uses the corrected submission probe at `f6473cb`, build `df703966b739bd3c`. Discard the earlier simulation-only startup fields. The correction leaves the route intervals and integration fixture unchanged.

### Playable route

Each measured reset completed all 14 steps and dropped zero simulation ticks. Values are milliseconds. Update includes simulation. Heap is post-collection JavaScript heap in decimal MB.

| Run    | Median |  p95 |  p99 | Worst | Simulation p95 | Update p95 | Submit p95 | Heap MB |
| ------ | -----: | ---: | ---: | ----: | -------------: | ---------: | ---------: | ------: |
| High 1 |   16.7 | 16.8 | 16.8 |  50.1 |            0.5 |        1.3 |        1.7 |   16.48 |
| High 2 |   16.7 | 16.7 | 16.8 |  66.6 |            0.6 |        1.3 |        1.7 |   16.68 |
| High 3 |   16.7 | 16.8 | 16.8 |  50.1 |            0.6 |        1.3 |        1.7 |   16.86 |
| Low 1  |   16.7 | 16.7 | 16.8 |  33.4 |            0.6 |        1.4 |        1.2 |   16.15 |
| Low 2  |   16.7 | 16.7 | 16.8 |  50.0 |            0.5 |        1.3 |        1.2 |   16.33 |
| Low 3  |   16.7 | 16.8 | 16.8 |  66.7 |            0.6 |        1.4 |        1.2 |   16.48 |

High opened at 145 draw calls and 717,455 triangles, inside the 200-call target. The Low rerun peaked at 77 calls and 325,692 triangles. At each finish High held 22 geometries, six textures and 18 programs. Low held 22, four and 12. Heap continued to grow slightly across measured resets. Run a longer retention test before setting a memory budget.

**Missed frame budget.** Both settings typically held about 60 FPS. Both exceeded 16.67 ms on individual frames. Long intervals clustered in the first four ticks and on approach to the outlook around ticks 583–598. Compile and link calls appeared close to the latter stall on every measured pass. This correlation does not establish a GPU cause. Low reduced draw work and left the hitch visible in timings. Next compare preparing the encounter material during loading against the extra startup cost. Preserve the current quality selection until that trade-off is measured.

### Matched integrations

All 240 frames matched on call and triangle counts across both paths. The final 1080p image had zero differing RGB channels. The TSL gradient also matched pixel for pixel between actual WebGL 2 and WebGPU. These checks cover the final view and a single material respectively.

| Run      | Median |  p95 |  p99 | Worst | CPU median | CPU p95 |
| -------- | -----: | ---: | ---: | ----: | ---------: | ------: |
| Direct 1 |   16.7 | 16.7 | 16.8 |  66.6 |        2.6 |     3.3 |
| Fiber 1  |   16.7 | 16.8 | 16.8 |  50.0 |        2.6 |     3.3 |
| Direct 2 |   16.7 | 16.7 | 16.8 |  64.2 |        2.5 |     3.2 |
| Fiber 2  |   16.7 | 16.8 | 16.8 |  50.0 |        2.0 |     3.2 |
| Direct 3 |   16.7 | 16.7 | 16.8 |  50.0 |        2.5 |     3.3 |
| Fiber 3  |   16.7 | 16.7 | 16.8 |  66.6 |        2.7 |     3.4 |

### Startup

Each group below lists three runs in order, in milliseconds. Every cold load transferred 10,776,724 bytes including nine models, below the 20 MB budget even with this local server's encoding. Warm loads transferred zero bytes. First draw submission took 47.6–80.4 ms. Synchronous shader compile and link calls totalled 0.0–0.3 ms per load at browser timer precision. Deferred work can surface during drawing.

| Network and cache    | First paint     | Navigation to movement | Keydown to submission |
| -------------------- | --------------- | ---------------------- | --------------------- |
| 100 Mbps, 40 ms cold | 116 / 112 / 112 | 1604 / 1378 / 1361     | 164.5 / 30.5 / 18.7   |
| 100 Mbps, 40 ms warm | 44 / 28 / 28    | 244 / 212 / 246        | 30.9 / 14.6 / 11.4    |
| 10 Mbps, 100 ms cold | 228 / 228 / 244 | 9528 / 9499 / 9476     | 16.9 / 4.4 / 6.7      |
| 10 Mbps, 100 ms warm | 28 / 48 / 28    | 229 / 229 / 232        | 13.8 / 26.4 / 9.4     |

The reference connection met the five-second target. A tenfold slower connection exceeded five seconds cold. Try compressed delivery and deferring distant models before expanding the visible world. A second M3 Pro on Darwin 27.2.0 with the same browser and instrumented build reached control in 1.36–1.59 seconds on the reference connection. It is a same-class cross-check.

Unmeasured coverage includes manual controller feel, native screen-reader operation, 1440p and higher refresh rates, older integrated GPUs, Windows, Firefox, Safari and Edge. No live inference, concurrent generation, flight or Studio workloads ran. No minimum hardware or sustained frame-rate guarantee follows from these measurements.
