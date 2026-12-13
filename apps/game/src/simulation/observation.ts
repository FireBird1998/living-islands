import type { FirstLight } from "../world/first-light.ts";
import type { CliffLayout, Solid } from "./cliff-layout.ts";
import type { Pose } from "./controller.ts";

export const species = "meadow-butterfly";
export interface Discovery {
  readonly kind: "observation";
  readonly species: typeof species;
  readonly id: string;
  readonly actor: string;
  readonly target: string;
  readonly tick: number;
}
type Point = readonly [number, number, number];
type Observer = Pick<Pose, "x" | "y" | "z">;

// Segment/slab intersection. Only solid geometry between eye and specimen
// blocks a sighting. Render quality, vegetation detail and camera culling
// cannot change the outcome.
function blocks(a: Point, b: Point, solid: Solid) {
  let near = 0,
    far = 1;
  const center = [solid.x, solid.y, solid.z],
    size = [solid.w, solid.h, solid.d];
  for (let i = 0; i < 3; i++) {
    const delta = b[i] - a[i],
      offset = center[i] - a[i],
      radius = size[i] / 2;
    if (!delta) {
      if (Math.abs(offset) > radius) return false;
      continue;
    }
    const t = (offset - radius) / delta,
      u = (offset + radius) / delta;
    near = Math.max(near, Math.min(t, u));
    far = Math.min(far, Math.max(t, u));
    if (near > far) return false;
  }
  return true;
}

export function observationSite(
  scene: FirstLight,
  layout: CliffLayout,
  pose: () => Observer,
) {
  const {
    id,
    position: [x, y, z],
  } = scene.landmarks.Observation;
  const butterfly: Point = Object.freeze([x, y + 0.86, z]);
  const solids = layout.solids.map((s) => ({ ...s }));
  return Object.freeze({
    target: id,
    sceneId: scene.id,
    seed: scene.seed,
    revision: scene.contentRevision,
    butterfly,
    status() {
      const p = pose();
      const eye: Point = [p.x, p.y + 1.2, p.z];
      const distance = Math.hypot(
        eye[0] - x,
        eye[1] - butterfly[1],
        eye[2] - z,
      );
      if (!Number.isFinite(distance) || distance > 2.5) return "out-of-range";
      if (solids.some((s) => blocks(eye, butterfly, s))) return "occluded";
      return "visible";
    },
  });
}
export type ObservationSite = ReturnType<typeof observationSite>;
