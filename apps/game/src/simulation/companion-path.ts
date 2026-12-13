import type { CliffLayout } from "./cliff-layout.ts";
export type Point = { x: number; z: number };
export const distance = (a: Point, b: Point) =>
  Math.hypot(b.x - a.x, b.z - a.z);

// The flat cliff study has just two banks joined by a deck. Extend the
// centre lane across the two seams, never across an unsupported side.
export function footing(layout: CliffLayout, radius = 0.26) {
  const banks = layout.solids.filter((s) => s.kind === "bank");
  const deck = layout.solids.find((s) => s.kind === "deck");
  if (!deck || banks.length !== 2) throw Error("Missing cliff crossing");
  const walls = layout.solids.filter(
    (s) => s.kind !== "deck" && s.kind !== "bank",
  );
  return (x: number, z: number) => {
    const supported =
      banks.some(
        (b) =>
          Math.abs(x - b.x) <= b.w / 2 - radius &&
          Math.abs(z - b.z) <= b.d / 2 - radius,
      ) ||
      (Math.abs(x - deck.x) <= deck.w / 2 - radius &&
        Math.abs(z - deck.z) <= deck.d / 2 + radius);
    return (
      supported &&
      !walls.some(
        (s) =>
          Math.abs(x - s.x) < s.w / 2 + radius &&
          Math.abs(z - s.z) < s.d / 2 + radius,
      )
    );
  };
}

export function routePlanner(layout: CliffLayout) {
  // Allow half a sample of clearance between shortcut probes.
  const safe = footing(layout, 0.295);
  const floor = layout.solids.filter((s) => s.kind === "bank");
  const minX = Math.min(...floor.map((s) => s.x - s.w / 2)),
    maxX = Math.max(...floor.map((s) => s.x + s.w / 2));
  const minZ = Math.min(...floor.map((s) => s.z - s.d / 2)),
    maxZ = Math.max(...floor.map((s) => s.z + s.d / 2));
  const cell = 0.4;
  const cols = Math.ceil((maxX - minX) / cell) + 1,
    rows = Math.ceil((maxZ - minZ) / cell) + 1;
  const points = Array.from({ length: cols * rows }, (_, i) => ({
    x: minX + (i % cols) * cell,
    z: minZ + Math.floor(i / cols) * cell,
  }));
  const valid = points.map((p) => safe(p.x, p.z));
  const from = new Int32Array(points.length),
    queue = new Int32Array(points.length);
  function visible(a: Point, b: Point) {
    const steps = Math.ceil(distance(a, b) / 0.06);
    for (let i = 1; i <= steps; i++) {
      if (
        !safe(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)
      )
        return false;
    }
    return true;
  }
  function nearest(p: Point) {
    const center =
      Math.round((p.z - minZ) / cell) * cols + Math.round((p.x - minX) / cell);
    let best = -1;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = center + dz * cols + dx;
        if (
          valid[i] &&
          (best < 0 || distance(p, points[i]) < distance(p, points[best])) &&
          visible(p, points[i])
        )
          best = i;
      }
    return best;
  }
  // Search only when a straight path is blocked. Each edge is axis-aligned,
  // shorter than the narrowest expanded obstacle and stays inside the floor.
  function find(start: Point, end: Point) {
    if (visible(start, end)) return [end];
    const first = nearest(start);
    if (first < 0) return [];
    let closest = first,
      count = 1;
    from.fill(-1);
    from[first] = first;
    queue[0] = first;
    for (let head = 0; head < count; head++) {
      const here = queue[head];
      if (distance(points[here], end) < distance(points[closest], end))
        closest = here;
      if (distance(points[closest], end) < 0.3) break;
      for (const next of [here - 1, here + 1, here - cols, here + cols]) {
        if (!valid[next] || from[next] !== -1) continue;
        queue[count++] = next;
        from[next] = here;
      }
    }
    const path = [];
    for (let i = closest; i !== first; i = from[i]) path.push(points[i]);
    path.push(points[first]);
    return path;
  }
  let path: Point[] = [],
    destination: Point | undefined;
  return (start: Point, end: Point, tolerance = 0.5) => {
    if (!destination || distance(end, destination) > tolerance) {
      destination = { ...end };
      path = find(start, destination);
    }
    while (path.length > 1 && visible(start, path[path.length - 2])) path.pop();
    const next = path.at(-1);
    if (!next || distance(start, next) < 0.001) return;
    return next;
  };
}
