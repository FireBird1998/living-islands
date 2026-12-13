import { Box3, MathUtils, Raycaster, Vector3 } from "three";
import type { mountViewport } from "../rendering/viewport";
import { makeWalker } from "../rendering/walker";
import type { CliffLayout } from "../simulation/cliff-layout";
import { type Pose, physicsReady } from "../simulation/controller";
import { FixedSession, type Step } from "../simulation/fixed-session";
import { createMotion } from "../simulation/motion";
import type { Scenario } from "../simulation/scenario";
import { bindControls } from "./controls";

export { physicsReady };

export function startCourse(
  view: NonNullable<ReturnType<typeof mountViewport>>,
  scenario: Scenario,
  pause: HTMLButtonElement,
  cliff?: CliffLayout,
) {
  const { canvas, scene, camera, cameraMount } = view;
  const session = new FixedSession(crypto.randomUUID(), scenario);
  const motion = createMotion(scenario, cliff?.solids);
  const walker = makeWalker(!!cliff);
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
        bounds: new Box3().setFromObject(mesh).expandByScalar(0.72),
      }))
    : [];
  const eye = new Vector3();
  scene.add(walker.root);
  const controls = bindControls(session, canvas, pause, motion.clear);
  let current = motion.pose(),
    previous = current;
  const capture = new URLSearchParams(location.search).has("trace");
  function step(data: Step) {
    if (capture)
      for (const input of data.inputs)
        console.debug("Input", JSON.stringify(input));
    previous = current;
    current = motion.step(data);
    if (previous.returns !== current.returns) previous = current;
  }

  const target = new Vector3(),
    direction = new Vector3();
  const ray = new Raycaster();
  let hidden = new Set<(typeof obstacles)[number]>();
  function draw(alpha: number, p: Pose) {
    const pos = walker.root.position;
    const x = MathUtils.lerp(previous.x, p.x, alpha),
      z = MathUtils.lerp(previous.z, p.z, alpha);
    const distance = Math.hypot(x - pos.x, z - pos.z);
    pos.set(x, MathUtils.lerp(previous.y, p.y, alpha), z);
    walker.root.rotation.y = p.heading;
    walker.animate(distance, p.grounded);
    cameraMount.position.copy(pos);
    cameraMount.rotation.y = motion.yaw;
    if (cliff) camera.position.set(0, 2.65, 5.6);
    else camera.position.set(0, 4.2, 7.2);
    target.copy(pos).y += cliff ? 1.65 : 1.04;
    camera.lookAt(target);
    camera.getWorldPosition(direction).sub(target);
    // Remove geometry between the camera and the figure from this view.
    ray.far = direction.length();
    ray.set(target, direction.normalize());
    for (const mesh of hidden) mesh.visible = true;
    hidden = new Set(
      ray
        .intersectObjects(obstacles, !!cliff)
        .map((hit) => (cliff ? (hit.object.parent ?? hit.object) : hit.object)),
    );
    camera.getWorldPosition(eye);
    for (const { mesh, bounds } of volumes)
      if (bounds.containsPoint(eye)) hidden.add(mesh);
    for (const mesh of hidden) mesh.visible = false;
  }
  let droppedTicks = 0;
  draw(1, current);
  view.setFrame((now) => {
    controls.poll();
    const { alpha, dropped } = session.frame(now, step);
    droppedTicks += dropped;
    if (!controls.paused) draw(alpha, current);
    if (capture)
      canvas.dataset.pose = JSON.stringify({
        ...current,
        yaw: motion.yaw,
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
    walker.dispose();
  };
}
