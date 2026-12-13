import type { CliffLayout } from "../simulation/cliff-layout.ts";
export type Point = { x: number; z: number };

export function bearing(ear: Point, yaw: number, source: Point) {
  const x = source.x - ear.x,
    z = source.z - ear.z;
  const distance = Math.hypot(x, z);
  const forward = -Math.sin(yaw) * x - Math.cos(yaw) * z;
  const pan =
    (Math.cos(yaw) * x - Math.sin(yaw) * z) / Math.max(distance, 0.001);
  const direction =
    Math.abs(pan) > 0.48
      ? pan > 0
        ? "right"
        : "left"
      : forward < 0
        ? "behind"
        : "ahead";
  return { distance, pan, direction };
}

export function surfaceAt(layout: CliffLayout, p: Point) {
  const deck = layout.solids.find((s) => s.kind === "deck");
  return deck &&
    Math.abs(p.x - deck.x) <= deck.w / 2 &&
    Math.abs(p.z - deck.z) < deck.d / 2
    ? "wood"
    : "grass";
}
