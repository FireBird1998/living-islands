import { type ActiveFixture, activate, readScene } from "./static-scene.ts";

export type { ActiveFixture } from "./static-scene.ts";

function compile(program: string) {
  return readScene(program, {
    root: "Fixture",
    components: ["Spawn", "Landmark"],
    radius: 4.5,
  }).scenario;
}

export function activateFixture(
  current: ActiveFixture | null,
  program: string,
  expectedRevision: number,
) {
  return activate(compile, current, program, expectedRevision);
}
