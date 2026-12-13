import type { CliffLayout } from "../simulation/cliff-layout.ts";

export type Detail = "low" | "high";

// Keep the brush edge shared between the path colour and the grass exclusions.
export function meadowPlan(
  layout: CliffLayout,
  wet?: (x: number, z: number) => boolean,
) {
  const segments = layout.trail.slice(1).map(([x, z], i) => {
    const [a, b] = layout.trail[i];
    const dx = x - a,
      dz = z - b;
    return { a, b, dx, dz, inverse: 1 / (dx * dx + dz * dz) };
  });
  function distance(x: number, z: number) {
    let best = Infinity;
    for (const { a, b, dx, dz, inverse } of segments) {
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * dx + (z - b) * dz) * inverse),
      );
      const u = x - a - t * dx,
        v = z - b - t * dz;
      best = Math.min(best, u * u + v * v);
    }
    return Math.sqrt(best);
  }
  const { Observation, Waterfall } = layout.source.landmarks;
  const [fx, , fz] = Observation.position,
    [wx, , wz] = Waterfall.position;
  const excluded = layout.solids.filter((s) =>
    ["cottage", "wheel", "cascade"].includes(s.kind),
  );
  function* patches(detail: Detail) {
    let state = layout.source.seed;
    const next = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (const bank of layout.solids.filter((s) => s.kind === "bank")) {
      for (let i = 0; i < bank.w * bank.d * 18; i++) {
        const x = bank.x + (next() - 0.5) * (bank.w - 0.32),
          z = bank.z + (next() - 0.5) * (bank.d - 0.32);
        const turn = next() * Math.PI * 2,
          variation = next(),
          flower = next();
        if (detail === "low" && i % 3 !== 0) continue;
        const d = distance(x, z);
        if (
          d < 1.14 ||
          wet?.(x, z) ||
          (x > wx - 1.1 && Math.abs(z - wz) < 1.6) ||
          excluded.some(
            (s) =>
              Math.abs(x - s.x) < s.w / 2 + 0.1 &&
              Math.abs(z - s.z) < s.d / 2 + 0.1,
          )
        )
          continue;
        const patch =
          0.5 +
          0.22 * Math.sin(x * 1.4 - z * 0.68) +
          0.16 * Math.cos(z * 2 + x * 0.66) +
          0.1 * Math.sin(4 * x + z);
        const height =
          (0.14 + 0.22 * patch + 0.14 * variation) *
          Math.min(
            1,
            0.4 + (d - 1.14) * 1.6,
            Math.max(0.22, Math.hypot(x - fx, z - fz) - 0.95),
          );
        yield {
          x,
          z,
          height,
          turn,
          patch,
          variation,
          flower: flower < 0.11 && patch > 0.53 && height > 0.22,
        };
      }
    }
  }
  return { distance, patches };
}
