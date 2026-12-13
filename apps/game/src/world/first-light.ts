import { cliffLayout } from "../simulation/cliff-layout.ts";
import type { Entity, Scenario } from "../simulation/scenario.ts";
import { type ActiveFixture, activate, readScene } from "./static-scene.ts";

const roles = [
  "Spawn",
  "Observation",
  "Bridge",
  "Cottage",
  "Waterfall",
  "Lookout",
] as const;
type Role = (typeof roles)[number];

export interface FirstLight extends Scenario {
  readonly landmarks: Readonly<Record<Role, Entity>>;
  readonly forest: Entity & { readonly count: number };
}

function compile(program: string): FirstLight {
  const { scenario, calls } = readScene(program, {
    root: "FirstLight",
    components: [...roles, "Forest"],
    radius: 64,
  });
  if (scenario.id !== "first-light")
    throw new Error('root: use the scene ID "first-light"');
  function indexOf(role: Role | "Forest") {
    const index = calls.findIndex((c) => c.type === role);
    if (index < 0) throw new Error(`root: supply one ${role}`);
    if (calls.some((c, i) => i !== index && c.type === role))
      throw new Error(`root: duplicate ${role}, keep one`);
    return index;
  }
  const landmarks = {} as Record<Role, Entity>;
  for (const role of roles) landmarks[role] = scenario.entities[indexOf(role)];
  const forest = indexOf("Forest");
  const count = calls[forest].count;
  if (count === undefined) throw new Error("Forest: missing tree count");
  const projection = Object.freeze({
    ...scenario,
    landmarks: Object.freeze(landmarks),
    forest: Object.freeze({ ...scenario.entities[forest], count }),
  });
  cliffLayout(projection);
  return projection;
}

export function activateFirstLight(
  current: ActiveFixture<FirstLight> | null,
  program: string,
  expectedRevision: number,
) {
  return activate(compile, current, program, expectedRevision);
}
