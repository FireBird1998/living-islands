import type { CliffLayout } from "../simulation/cliff-layout.ts";

// Each row runs across the current. Metres along the channel drive both
// the texture and the animation, including through the vertical bends.
type Row = [number, number, number, number, number];
export function channels(layout: CliffLayout) {
  const { Waterfall, Cottage, Bridge, Spawn } = layout.source.landmarks;
  const [wx, , wz] = Waterfall.position,
    [cx, , cz] = Cottage.position,
    [, , bz] = Bridge.position;
  const x = cx + 3.1,
    edge = Spawn.position[0] + 8;
  const mill: Row[] = [
    [wx + 0.5, 4.69, wz - 2.9, 1, 0],
    [wx + 0.5, 4.69, wz - 1.35, 1, 0],
    [wx + 0.5, 4.6, wz - 1.09, 1, 0],
    [wx + 0.5, 4.35, wz - 0.92, 1, 0],
    [wx + 0.5, 0.25, wz - 0.72, 1.12, 0],
    [wx + 0.5, 0.07, wz - 0.6, 1.22, 0],
    [wx, 0.068, wz + 0.34, 1.31, 0.5],
    [x + 0.42, 0.064, cz - 1.45, 0.74, 0.35],
    [x, 0.061, cz, 0.57, 0],
    [x, 0.055, cz + 1.4, 0.56, 0.04],
    [x - 0.19, 0.05, cz + 2.45, 0.57, 0.24],
    [x - 1.7, 0.046, cz + 3.22, 0.68, 0.48],
    [edge - 1.47, 0.04, bz - 4.02, 1.29, 0],
    [edge - 1.47, -0.24, bz - 3.8, 1.33, 0],
  ];
  const crossing: Row[] = [
    [edge, -0.24, bz, 0, 4],
    [edge - 1, -0.24, bz, 0, 4],
    [edge - 8, -0.24, bz, 0, 4],
    [edge - 15.94, -0.24, bz, 0, 4],
    [edge - 16.2, -0.32, bz, 0, 4],
    [edge - 16.38, -0.65, bz, 0, 4],
    [edge - 16.6, -16, bz, 0, 4.2],
  ];
  return { mill, crossing, bridgeX: Bridge.position[0] };
}
export type Channel = Row[];
export function onWater(channel: Channel) {
  const spans = channel.slice(1).map(([x, , z, w, d], i) => {
    const [a, , b, aw, ad] = channel[i];
    const dx = x - a,
      dz = z - b,
      inv = 1 / Math.max(0.001, dx * dx + dz * dz);
    const r = Math.hypot(aw, ad);
    return { a, b, dx, dz, inv, r, dr: Math.hypot(w, d) - r };
  });
  return (x: number, z: number) =>
    spans.some(({ a, b, dx, dz, inv, r, dr }) => {
      const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) * inv));
      return (
        (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2 < (r + dr * t + 0.04) ** 2
      );
    });
}
