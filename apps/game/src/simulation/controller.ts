import RAPIER from "@dimforge/rapier3d-compat";
import type { Solid } from "./cliff-layout.ts";
import { archParts, floor, trees } from "./course.ts";
import { tickRate } from "./fixed-session.ts";
import type { Scenario } from "./scenario.ts";

export const physicsReady = RAPIER.init();
const dt = 1 / tickRate;
const centreHeight = 0.68;

export function createController(
  scenario: Scenario,
  solids?: readonly Solid[],
) {
  const spawn = scenario.entities.find((e) => e.kind === "spawn");
  if (!spawn) throw new Error("Missing safe spawn");
  const [x, y, z] = spawn.position;
  const home = { x, y: y + centreHeight + 0.015, z };
  const world = new RAPIER.World({ x: 0, y: -18, z: 0 });
  world.timestep = dt;
  if (solids) {
    for (const { x, y, z, w, h, d } of solids) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z),
      );
    }
  } else {
    // Same twelve-sided ledge as the visible mesh.
    const vertices = [];
    for (let i = 0; i < floor.sides; i++) {
      const a = (i * 2 * Math.PI) / floor.sides;
      for (const h of [0, -floor.depth])
        vertices.push(
          floor.radius * Math.sin(a),
          h,
          floor.radius * Math.cos(a),
        );
    }
    const platform = RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));
    if (!platform) throw new Error("Invalid platform");
    world.createCollider(platform);
    for (const entity of scenario.entities) {
      if (entity.kind !== "landmark") continue;
      for (const part of archParts(entity.position)) {
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(
            part.w / 2,
            part.h / 2,
            part.d / 2,
          ).setTranslation(part.x, part.y, part.z),
        );
      }
    }
    for (const [x, z, h] of trees) {
      world.createCollider(
        RAPIER.ColliderDesc.cylinder(h / 2, 0.15).setTranslation(x, h / 2, z),
      );
    }
  }
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      home.x,
      home.y,
      home.z,
    ),
  );
  const capsule = world.createCollider(
    RAPIER.ColliderDesc.capsule(centreHeight - 0.26, 0.26),
    body,
  );
  const controller = world.createCharacterController(0.015);
  world.step();
  // The blockout banks are static. Keep the full capsule well back from
  // the lip, and never checkpoint an airborne pose, rail or roof.
  const banks = solids?.filter((s) => s.kind === "bank");
  let footing = home;
  let grounded = true,
    velocity = 0,
    returns = 0,
    heading = 0;
  function pose() {
    const p = body.translation();
    return {
      x: p.x,
      y: p.y - centreHeight,
      z: p.z,
      grounded,
      returns,
      heading,
    };
  }
  return {
    pose,
    step(
      side: number,
      forward: number,
      yaw: number,
      jump: boolean,
      speed = 3.6,
    ) {
      const scale = (speed * dt) / Math.max(1, Math.hypot(side, forward));
      const dx = scale * (side * Math.cos(yaw) - forward * Math.sin(yaw));
      const dz = scale * (-side * Math.sin(yaw) - forward * Math.cos(yaw));
      if (dx || dz) heading = Math.atan2(-dx, -dz);
      if (jump && grounded) velocity = 6;
      velocity = Math.max(-15, velocity - 18 * dt);
      controller.computeColliderMovement(capsule, {
        x: dx,
        y: velocity * dt,
        z: dz,
      });
      const move = controller.computedMovement();
      const from = body.translation();
      grounded = controller.computedGrounded() && velocity <= 0;
      if (grounded || (velocity > 0 && move.y < velocity * dt - 0.001))
        velocity = 0;
      const next = {
        x: from.x + move.x,
        y: from.y + move.y,
        z: from.z + move.z,
      };
      if (
        grounded &&
        Math.abs(next.y - home.y) < 0.04 &&
        banks?.some(
          (s) =>
            Math.abs(next.x - s.x) < s.w / 2 - 1.5 &&
            Math.abs(next.z - s.z) < s.d / 2 - 1.5,
        )
      ) {
        footing = { x: next.x, y: home.y, z: next.z };
      }
      if (next.y < -3) {
        body.setTranslation(footing, true);
        body.setNextKinematicTranslation(footing);
        velocity = 0;
        grounded = true;
        returns++;
      } else body.setNextKinematicTranslation(next);
      world.step();
      return pose();
    },
    dispose() {
      world.free();
    },
  };
}
export type Pose = ReturnType<ReturnType<typeof createController>["pose"]>;
