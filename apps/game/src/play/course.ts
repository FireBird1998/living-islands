import { Box3, MathUtils, Raycaster, Vector3 } from "three";
import type { Footprint, trailSound } from "../audio/trail";
import type { createLumi } from "../rendering/lumi";
import type { mountViewport } from "../rendering/viewport";
import type { loadVisitor } from "../rendering/visitor";
import { makeWalker } from "../rendering/walker";
import type { CliffLayout } from "../simulation/cliff-layout";
import { createCompanion } from "../simulation/companion";
import { type Pose, physicsReady } from "../simulation/controller";
import { encounter, type Passage } from "../simulation/encounter.ts";
import { FixedSession, type Step, tickRate } from "../simulation/fixed-session";
import { createMotion } from "../simulation/motion";
import { observationSite } from "../simulation/observation";
import type { Scenario } from "../simulation/scenario";
import { bindControls } from "./controls";
import type { ControlPanel } from "./profile";

export { physicsReady };
export interface Walker {
  root: ReturnType<typeof makeWalker>["root"];
  animate(
    distance: number,
    grounded: boolean,
    dt: number,
    reduced: boolean,
    angle: number,
    reset: boolean,
  ): void;
  readonly clip?: string;
  readonly contact?: Footprint;
  dispose(): void;
}

export function startCourse(
  view: NonNullable<ReturnType<typeof mountViewport>>,
  scenario: Scenario,
  pause: HTMLButtonElement,
  cliff?: CliffLayout,
  panel?: ControlPanel,
  walker: Walker = makeWalker(),
  visitor?: Awaited<ReturnType<typeof loadVisitor>>,
  sound?: ReturnType<typeof trailSound>,
  lumi?: ReturnType<typeof createLumi>,
) {
  const { canvas, scene, camera, cameraMount } = view;
  const motion = createMotion(scenario, cliff?.solids);
  const companion = cliff ? createCompanion(cliff) : undefined;
  let fox = companion?.pose(),
    lastFox = fox;
  const watch = cliff && visitor ? encounter(cliff.source) : undefined;
  let passage: Passage | undefined;
  if (visitor) scene.add(visitor.root);
  const wheel = scene.getObjectByName("Waterwheel");
  const proxy = scene.getObjectByName("Companion");
  const foxHead = proxy?.getObjectByName("CompanionHead");
  if (lumi) {
    if (proxy) proxy.visible = false;
    scene.add(lumi.root);
  }
  const site = cliff
    ? observationSite(cliff.source, cliff, motion.pose)
    : undefined;
  const session = new FixedSession(crypto.randomUUID(), scenario, site);

  if (cliff) {
    camera.fov = 48;
    camera.updateProjectionMatrix();
  }
  const obstacles = scene.children.filter(
    (child) => child !== cameraMount && (!cliff || child.userData.occludes),
  );
  const volumes = cliff
    ? obstacles.map((mesh) => ({
        mesh,
        bounds: new Box3().setFromObject(mesh).expandByScalar(0.18),
      }))
    : [];
  const eye = new Vector3();
  scene.add(walker.root);
  let current = motion.pose(),
    previous = current;
  const controls = bindControls(
    session,
    canvas,
    pause,
    () => {
      sound?.pause();
      motion.clear();
      previous = current;
    },
    panel,
    sound?.activatePad,
  );
  const capture = new URLSearchParams(location.search).has("trace");
  function step(data: Step) {
    if (capture)
      for (const input of data.inputs)
        console.debug("Input", JSON.stringify(input));
    previous = current;
    current = motion.step(data);
    passage = watch?.(data.tick, current);
    lastFox = fox;
    fox = companion?.step(current);
    if (
      site &&
      cliff &&
      data.inputs.some(
        (input) => input.action === "observe" && input.phase === "press",
      )
    ) {
      session.apply({
        action: "observe",
        sessionId: session.session.id,
        expectedRevision: session.session.revision,
        requestId: `observe-${data.tick}`,
        actor: cliff.source.landmarks.Spawn.id,
        target: site.target,
        args: {},
      });
    }
    if (previous.returns !== current.returns) previous = current;
    controls.afterStep();
  }

  const target = new Vector3(),
    direction = new Vector3();
  const ray = new Raycaster();
  const hidden = new Set<(typeof obstacles)[number]>();
  let reach = 5.6,
    lastFrame = 0,
    lastReturn = 0;
  function draw(alpha: number, p: Pose, dt = 1 / 60) {
    const reduced = panel?.profile.reduced ?? false;
    if (panel?.profile.detail) view.setDetail?.(panel.profile.detail);
    const reset = lastReturn !== p.returns;
    lastReturn = p.returns;
    if (panel && camera.fov !== panel.profile.fov) {
      camera.fov = panel.profile.fov;
      camera.updateProjectionMatrix();
    }
    if (fox && lastFox && lumi)
      lumi.show(
        lastFox,
        fox,
        alpha,
        dt,
        !!passage && passage.elapsed < 225,
        reduced,
      );
    else if (fox && lastFox && proxy && foxHead) {
      const { lerp, damp } = MathUtils;
      const step = lerp(lastFox.travelled, fox.travelled, alpha);
      const bob =
        fox.clip === "Follow" && !reduced
          ? 0.025 * Math.abs(Math.sin(step * 9))
          : 0;
      proxy.position.set(
        lerp(lastFox.x, fox.x, alpha),
        bob,
        lerp(lastFox.z, fox.z, alpha),
      );
      proxy.rotation.y = lerp(lastFox.heading, fox.heading, alpha);
      foxHead.rotation.x = damp(
        foxHead.rotation.x,
        passage && passage.elapsed < 225
          ? -0.61
          : fox.clip === "Investigate"
            ? 0.76
            : 0,
        11,
        dt,
      );
      foxHead.rotation.z = damp(
        foxHead.rotation.z,
        fox.clip === "LookBack" ? 0.29 : 0,
        9,
        dt,
      );
    }
    visitor?.show(passage, alpha);
    if (visitor && view.wake) {
      const p = visitor.root.position;
      view.wake.set(
        p.x,
        p.z,
        visitor.root.visible && !reduced ? visitor.wake : 0,
      );
    }
    if (wheel) wheel.rotation.x = (-(session.tick + alpha) * 0.42) / tickRate;
    const pos = walker.root.position;
    const x = MathUtils.lerp(previous.x, p.x, alpha),
      z = MathUtils.lerp(previous.z, p.z, alpha);
    view.environment?.((session.tick + alpha) / tickRate, reduced, x, z);
    const distance = Math.hypot(x - pos.x, z - pos.z);
    pos.set(x, MathUtils.lerp(previous.y, p.y, alpha), z);
    const angle = p.heading - walker.root.rotation.y;
    walker.root.rotation.y +=
      Math.atan2(Math.sin(angle), Math.cos(angle)) *
      (reset || !cliff ? 1 : 1 - Math.exp(-24 * dt));
    walker.animate(
      reset ? 0 : distance,
      p.grounded,
      dt,
      reduced,
      Math.atan2(Math.sin(angle), Math.cos(angle)),
      reset,
    );
    sound?.update({
      tick: session.tick,
      ear: pos,
      yaw: motion.yaw,
      speed: reset ? 0 : distance / Math.max(dt, 0.001),
      foot: walker.contact,
      companion: fox,
      passage,
    });
    cameraMount.position.copy(pos);
    cameraMount.rotation.y = motion.yaw;
    for (const mesh of hidden) mesh.visible = true;
    hidden.clear();
    if (cliff) {
      // Shorten the boom immediately before collision. In tight spaces
      // remove only the intervening group so the figure still fits.
      target.copy(pos).y += 1.65 - Math.max(0, pos.y) * (reduced ? 1 : 0.32);
      direction
        .set(Math.sin(motion.yaw), 1 / 5.6, Math.cos(motion.yaw))
        .normalize();
      ray.set(target, direction);
      let limit = 5.6;
      for (const { mesh, bounds } of volumes) {
        if (!ray.ray.intersectBox(bounds, eye)) continue;
        const room = bounds.containsPoint(target)
          ? 0
          : Math.hypot(eye.x - x, eye.z - z) - 0.25;
        if (room < 2.8) hidden.add(mesh);
        else limit = Math.min(limit, room);
      }
      reach = reset
        ? limit
        : Math.min(limit, MathUtils.damp(reach, limit, 7, dt));
      camera.position.set(0, 1.65 + reach / 5.6, reach);

      camera.position.y += target.y - pos.y - 1.65;
      target.y -= 0.8 * (1 - reach / 5.6);
      camera.lookAt(target);
    } else {
      camera.position.set(0, 4.2, 7.2);
      target.copy(pos).y += 1.04;
      camera.lookAt(target);
      camera.getWorldPosition(direction).sub(target);
      ray.far = direction.length();
      ray.set(target, direction.normalize());
      for (const hit of ray.intersectObjects(obstacles, false))
        hidden.add(hit.object);
    }
    for (const mesh of hidden) mesh.visible = false;
  }
  let droppedTicks = 0;
  draw(1, current);
  // Submit skinned materials and shadows before starting the simulation clock.
  if (cliff) {
    const start = performance.now();
    view.drawInitialFrame();
    if (capture)
      canvas.dataset.initialDrawMs = String(performance.now() - start);
  }
  view.setFrame((now) => {
    controls.poll();
    const { alpha, dropped } = session.frame(now, step);
    droppedTicks += dropped;
    if (!controls.paused)
      draw(alpha, current, Math.min(0.1, (now - lastFrame) / 1000));
    lastFrame = now;
    panel?.journal?.update(session);
    if (import.meta.env.DEV && panel?.inspect)
      panel.inspect(now, {
        ...current,
        yaw: motion.yaw,
        cue: passage?.cue,
        sessionId: session.session.id,
        tick: session.tick,
        revision: session.session.revision,
        sighting: session.sighting,
        discoveries: session.discovery ? 1 : 0,
        companion: fox,
        paused: controls.paused,
        droppedTicks,
        quality: panel.profile.detail,
        ...view.measure(),
      });
    if (capture)
      canvas.dataset.pose = JSON.stringify({
        ...current,
        yaw: motion.yaw,
        ...(cliff
          ? {
              sessionId: session.session.id,
              ...view.measure(),
              sighting: session.sighting,
              discoveries: session.discovery ? 1 : 0,
              revision: session.session.revision,
              wheel: wheel?.rotation.x,
              passage,
              sound: sound?.trace(),
              headPitch: lumi?.pitch ?? foxHead?.rotation.x,
              lumiClip: lumi?.clip,
              quality: panel?.profile.detail,
              contact: walker.contact,
              visitor: visitor?.root.visible
                ? visitor.root.position.toArray()
                : undefined,
              clip: walker.clip,
              companion: fox,
              reach,
              hidden: hidden.size,
              eyeHeight: camera.position.y + walker.root.position.y,
              fov: camera.fov,
              reduced: panel?.profile.reduced,
            }
          : {}),
        tick: session.tick,
        droppedTicks,
        paused: controls.paused,
      });
  });
  return () => {
    view.setFrame(null);
    controls.dispose();
    session.dispose();
    motion.dispose();
    visitor?.dispose();
    lumi?.dispose();
    sound?.dispose();
    walker.dispose();
  };
}
