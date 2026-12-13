import { type Group, type Object3D, Quaternion, Vector3 } from "three";

// The mixer authors a local stride. During a pivot its world projection
// rotates under the planted sole. Pin support in world space until lift-off
// or until the hip would have to stretch past the end of the chain.
export function footContact(root: Group, side: "L" | "R") {
  const joint = (part: string) => {
    const bone = root.getObjectByName(part + side);
    if (!bone) throw Error("Missing " + part + side);
    return bone;
  };
  const hip = joint("Thigh"),
    knee = joint("Shin"),
    boot = joint("Boot");
  const bones = [hip, knee, boot];
  const authored = bones.map((b) => b.quaternion.clone());
  const pin = new Vector3(),
    origin = new Vector3(),
    goal = new Vector3(),
    middle = new Vector3();
  const forward = new Vector3(),
    axis = new Vector3(),
    from = new Vector3(),
    to = new Vector3();
  const parent = new Quaternion(),
    rotation = new Quaternion(),
    sole = new Quaternion();
  let swinging = false;
  let release = 0,
    planted = false,
    adjusted = false;
  const upper = knee.position.length(),
    lower = boot.position.length();
  function point(bone: Object3D, child: Object3D, end: Vector3) {
    bone.getWorldPosition(from);
    to.copy(end).sub(from).normalize();
    from.negate().add(child.getWorldPosition(axis)).normalize();
    bone.parent?.getWorldQuaternion(parent);
    rotation.setFromUnitVectors(from, to);
    bone.quaternion.premultiply(
      rotation.multiply(parent).premultiply(parent.invert()),
    );
    bone.updateWorldMatrix(true, true);
  }
  return {
    restore() {
      if (adjusted)
        for (const [i, b] of bones.entries()) b.quaternion.copy(authored[i]);
      adjusted = false;
    },
    apply(grounded: boolean, reset: boolean, dt: number, moving: boolean) {
      if (reset || !grounded) {
        planted = false;
        release = 0;
        swinging = false;
      }
      if (!grounded) return;
      let landed = false;
      boot.getWorldPosition(goal);
      const floor = root.position.y + 0.082;
      // Only the animated swing arms a strike. IK pin adjustments never
      // arm it, and the sole may settle after movement input stops.
      if (!reset && moving && goal.y > floor + 0.052) swinging = true;
      if (goal.y > floor + 0.026 && !release) {
        planted = false;
        return;
      }
      hip.getWorldPosition(origin);
      if (
        planted &&
        (origin.distanceTo(pin) > upper + lower + 0.001 ||
          goal.distanceTo(pin) > 0.105)
      ) {
        planted = false;
        release = 0.1;
      }
      if (release <= dt + 1e-6) release = 0;
      if (release > 0) {
        // Take a short step back to the moving stride, even when stopping.
        release = Math.max(0, release - dt);
        const t = 1 - release / 0.1;
        const height = goal.y;
        goal.lerp(pin, 1 - t * t * (3 - 2 * t));
        goal.y = Math.max(height, floor + 0.048 * Math.sin(Math.PI * t));
      } else {
        if (!planted) {
          if (goal.y > floor + 0.026) return;
          pin.copy(goal);
          pin.y = floor;
          landed = swinging;
          swinging = false;
          planted = true;
        }
        goal.copy(pin);
      }
      // Law of cosines in the plane through the hip and the toe direction.
      const span = axis.subVectors(goal, origin).length();
      axis.normalize();
      const along = (upper * upper - lower * lower + span * span) / (2 * span);
      const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
      forward.set(0, 0, -1).applyQuaternion(root.quaternion);
      forward.addScaledVector(axis, -axis.dot(forward)).normalize();
      middle
        .copy(origin)
        .addScaledVector(axis, along)
        .addScaledVector(forward, bend);
      for (const [i, b] of bones.entries()) authored[i].copy(b.quaternion);
      boot.getWorldQuaternion(sole);
      point(hip, knee, middle);
      point(knee, boot, goal);
      boot.quaternion
        .copy(knee.getWorldQuaternion(parent).invert())
        .multiply(sole);
      boot.updateWorldMatrix(true, true);
      adjusted = true;
      if (landed)
        return {
          x: pin.x,
          z: pin.z,
          side: side === "L" ? ("left" as const) : ("right" as const),
        };
    },
  };
}
