import type { FirstLight } from "../world/first-light.ts";
import { tickRate } from "./fixed-session.ts";

export const cueTimes = {
  shadow: 0,
  call: 54,
  rise: 105,
  bank: 390,
  dive: 632,
  gone: 930,
} as const;
export type SkyCue = keyof typeof cueTimes;
export interface Passage {
  start: number;
  elapsed: number;
  cue: SkyCue;
}
export function encounter(world: FirstLight) {
  const [x, , z] = world.landmarks.Lookout.position;
  const [fx, , fz] = world.landmarks.Waterfall.position;
  let passedFalls = false;
  let start: number | undefined;
  return (
    tick: number,
    player: { x: number; z: number; grounded: boolean },
  ): Passage | undefined => {
    if (start === undefined) {
      if (!player.grounded) return;
      if (!passedFalls) {
        passedFalls = Math.hypot(player.x - fx, player.z - fz) < 3.6;
        return;
      }
      if (Math.hypot(player.x - x, player.z - z) > 3.6) return;
      start = tick;
    }
    const elapsed = Math.min(tick - start, cueTimes.gone);
    let cue: SkyCue = "shadow";
    for (const key of Object.keys(cueTimes) as SkyCue[])
      if (elapsed >= cueTimes[key]) cue = key;
    return { start, elapsed, cue };
  };
}
// A single continuous arc. Keep the authored path in the scenario's frame.
export function flight(world: FirstLight, elapsed: number) {
  const [x, , z] = world.landmarks.Lookout.position;
  const t = elapsed / tickRate,
    phase = (t - 7.65) * 0.267;
  const slope = -0.3 * Math.sin(phase);
  return {
    x: x + 12 + (t - 7.65) * 3.35,
    y: -6.8 + 11.2 * Math.cos(phase),
    z: z - 38 + 2.4 * Math.sin(phase),
    yaw: Math.PI / 2 - 0.16 * Math.cos(phase),
    pitch: -slope,
  };
}
