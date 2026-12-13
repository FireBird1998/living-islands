import type { FirstLight } from "../world/first-light.ts";

export type Solid = {
  kind:
    | "bank"
    | "deck"
    | "rail"
    | "cottage"
    | "barrier"
    | "trunk"
    | "wheel"
    | "cascade";
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
};

export function cliffLayout(scene: FirstLight, blocked = false) {
  const { Bridge, Cottage, Observation, Spawn, Waterfall, Lookout } =
    scene.landmarks;
  const [bx, , bz] = Bridge.position,
    [cx, , cz] = Cottage.position,
    [fx, , fz] = Observation.position;
  const [sx, , sz] = Spawn.position,
    [wx, , wz] = Waterfall.position,
    [lx, , lz] = Lookout.position;
  const solids: Solid[] = [];
  function box(
    kind: Solid["kind"],
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    y = h / 2,
  ) {
    solids.push({ kind, x, y, z, w, h, d });
  }
  const near = bz + 4,
    far = bz - 4;
  if (near >= sz - 1 || Math.abs(bx - sx) > 6.5 || bx < -16.5 || bx > 12.5)
    throw new Error(
      `placement · ${Bridge.id}: connect both banks beyond the spawn`,
    );
  if (lz >= far - 1 || lx < -17 || lx > 13)
    throw new Error(
      `placement · ${Lookout.id}: keep the outlook on the far bank`,
    );
  if (fz <= near || fz >= sz || Math.abs(fx - sx) > 7)
    throw new Error(
      `placement · ${Observation.id}: keep the patch between the ridge and crossing`,
    );
  if (cx - 4.7 < -18 || cx + 3.5 > 14 || cz + 2 >= far || cz - 4 <= lz - 4)
    throw new Error(
      `placement · ${Cottage.id}: leave room for the mill and path on the far bank`,
    );
  if (wx - 3 < -18 || wx + 2 > 14 || wz >= far || wz - 3.9 <= lz - 4)
    throw new Error(
      `placement · ${Waterfall.id}: leave room for the cascade on the far bank`,
    );
  box("bank", sx, (near + sz + 5) / 2, 16, 1, sz + 5 - near, -0.5);
  box("bank", -2, (far + lz - 4) / 2, 32, 1, far - lz + 4, -0.5);
  box("deck", bx, bz, 3, 0.28, 8, -0.14);
  for (const side of [-1, 1]) box("rail", bx + side * 1.42, bz, 0.16, 1.06, 8);
  if (blocked) box("barrier", bx, bz, 3.2, 2.4, 0.4);
  box("cottage", cx, cz, 5, 3.3, 4);
  box("wheel", cx + 3, cz, 1, 3.1, 3.1);
  box("cascade", wx + 0.5, wz - 2.6, 2.9, 4.5, 2.6);
  // Reserve the approach and the outlook even at the highest density.
  let state = scene.seed;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const [tx, , tz] = scene.forest.position;
  for (let i = 0; i < scene.forest.count; i++) {
    const x = tx + (random() - 0.5) * 12,
      z = tz - random() * 15;
    box("trunk", x, z, 0.48, 2 + random() * 2, 0.48);
  }
  const trail = [
    [sx, sz + 2],
    [sx, sz],
    [fx + 1.4, fz + 1],
    [bx, near + 1],
    [bx, near],
    [bx, far],
    [bx, far - 1],
    [cx - 3.7, cz + 2],
    [cx - 3.7, cz - 2],
    [cx - 2, cz - 4],
    [wx - 2, wz - 2],
    [lx, lz],
  ];
  const owners = [
    Spawn,
    Spawn,
    Observation,
    Bridge,
    Bridge,
    Bridge,
    Bridge,
    Cottage,
    Cottage,
    Cottage,
    Waterfall,
    Lookout,
  ];
  for (const [index, [x, z]] of trail.entries()) {
    // The two seams share an edge with the deck. Everywhere else leave
    // enough room on the bank for the player's capsule and steering error.
    const supported = solids.some(
      (s) =>
        (s.kind === "bank" || s.kind === "deck") &&
        Math.abs(x - s.x) <= s.w / 2 - 0.5 &&
        Math.abs(z - s.z) <= s.d / 2 - (s.kind === "deck" ? 0 : 0.5),
    );
    if (!supported)
      throw new Error(
        `placement · ${owners[index].id}: keep the walking point on safe footing`,
      );
    if (index === 0) continue;
    const [px, pz] = trail[index - 1];
    if (Math.hypot(x - px, z - pz) < 0.1)
      throw new Error(
        `placement · ${owners[index].id}: separate consecutive stops by at least 0.1 m`,
      );
  }
  return { solids, trail, blocked, patch: Observation.position };
}
export type CliffLayout = ReturnType<typeof cliffLayout>;
