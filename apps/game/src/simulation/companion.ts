import type { CliffLayout } from "./cliff-layout.ts";
import {
  distance,
  footing,
  type Point,
  routePlanner,
} from "./companion-path.ts";
import type { Pose } from "./controller.ts";
import { tickRate } from "./fixed-session.ts";

export type Behaviour =
  "wait" | "follow" | "curiosity" | "look-back" | "rejoin";
export interface CompanionPose extends Point {
  heading: number;
  state: Behaviour;
  clip: "Wait" | "Follow" | "LookBack" | "Investigate";
  travelled: number;
}
export function createCompanion(layout: CliffLayout) {
  const safe = footing(layout),
    plan = routePlanner(layout);
  const [bx, , bz] = layout.source.landmarks.Bridge.position;
  const [vistaX, , vistaZ] = layout.source.landmarks.Lookout.position;
  let lane = 0;
  const [sx, sz] = layout.trail[1];
  const patch = layout.source.landmarks.Observation.position;
  const plant = { x: patch[0], z: patch[2] };
  const visit = { x: plant.x + 0.52, z: plant.z + 1.36 };
  const start = [-1.18, 1.18, 0]
    .map((dx) => ({ x: sx + dx, z: sz }))
    .find((p) => safe(p.x, p.z));
  if (!start) throw Error("No safe companion start");
  let point = start,
    heading = Math.PI,
    travelled = 0;
  let state: Behaviour = "wait",
    clip: CompanionPose["clip"] = "Wait";
  let noticed = false,
    examined = 0,
    glance = 0;
  let lastPlayer: Point = { x: sx, z: sz },
    lastDirection: Point | undefined;
  const pose = (): CompanionPose => ({
    ...point,
    heading,
    state,
    clip,
    travelled,
  });
  return {
    pose,
    step(player: Pose) {
      const gap = distance(point, player),
        flowerDistance = distance(player, plant);
      const move = distance(lastPlayer, player);
      const dir =
        move > 0.005
          ? {
              x: (player.x - lastPlayer.x) / move,
              z: (player.z - lastPlayer.z) / move,
            }
          : undefined;
      const reverse =
        dir &&
        lastDirection &&
        dir.x * lastDirection.x + dir.z * lastDirection.z < -0.6;
      lastPlayer = { x: player.x, z: player.z };
      if (dir) lastDirection = dir;
      if (!player.grounded) {
        clip = "Wait";
        state = "wait";
        return pose();
      }
      if (!noticed && flowerDistance < 5 && gap < 3) {
        noticed = true;
        if (flowerDistance > 1.6 && safe(visit.x, visit.z)) state = "curiosity";
      }
      if (
        reverse ||
        ((state === "curiosity" || state === "look-back") &&
          flowerDistance <= 1.6) ||
        gap > 5.8 ||
        (state === "curiosity" && flowerDistance > 5.5)
      ) {
        state = "rejoin";
        glance = 0;
      }
      if (
        state === "curiosity" &&
        distance(point, visit) < 0.12 &&
        ++examined > 40
      ) {
        state = "look-back";
        glance = 64;
      }
      if (state === "look-back" && --glance <= 0) state = "rejoin";
      if (state !== "curiosity" && state !== "look-back") {
        if (gap <= 1.3) state = "wait";
        else if (state === "wait" && gap > 1.85) state = "follow";
      }
      const curious = state === "curiosity";
      const still = state === "wait" || state === "look-back";
      // Choose one side on approach and hold it through a reversal. Switching
      // at the centre line would take the companion through the explorer.
      const crossing =
        Math.abs(player.z - bz) <= 5.5 && Math.abs(player.x - bx) <= 1.25;
      if (crossing && !lane) lane = player.x > bx ? -1 : 1;
      if (!crossing && Math.abs(point.z - bz) > 5.5) lane = 0;
      const goal = crossing
        ? {
            x: Math.max(
              player.x - 1.15,
              Math.min(player.x + 1.15, bx + 0.91 * lane),
            ),
            z: player.z,
          }
        : player;
      // Walk up alongside a resting explorer at the outlook. The default
      // trailing position would put Lumi behind the journal prompt.
      const beside = {
        x: player.x + (point.x < player.x ? -1.17 : 1.17),
        z: player.z + 0.1,
      };
      const settling =
        !dir &&
        gap <= 1.85 &&
        Math.hypot(player.x - vistaX, player.z - vistaZ) < 3.6 &&
        !crossing &&
        !curious &&
        state !== "look-back" &&
        safe(beside.x, beside.z);
      let next: Point | undefined;
      if (settling) {
        if (distance(point, beside) > 0.1) next = plan(point, beside, 0.02);
        state = next ? "rejoin" : "wait";
      } else if (!still && !(curious && examined))
        next = plan(point, curious ? visit : goal);
      const target = next ?? (curious ? plant : player);
      const turn = Math.atan2(target.x - point.x, target.z - point.z) - heading;
      heading += Math.max(
        -0.16,
        Math.min(0.16, Math.atan2(Math.sin(turn), Math.cos(turn))),
      );
      if (next) {
        const speed = settling
          ? 2.4
          : state === "rejoin"
            ? 7.35
            : curious
              ? 4.8
              : Math.min(6.6, 2 + gap);
        const range = distance(point, next),
          step = Math.min(range, speed / tickRate);
        const p = {
          x: point.x + ((next.x - point.x) * step) / range,
          z: point.z + ((next.z - point.z) * step) / range,
        };
        if (safe(p.x, p.z)) {
          point = p;
          travelled += step;
          clip = "Follow";
          return pose();
        }
      }
      clip =
        state === "look-back" ? "LookBack" : curious ? "Investigate" : "Wait";
      return pose();
    },
  };
}
