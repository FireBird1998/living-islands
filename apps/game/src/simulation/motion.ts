import type { Solid } from "./cliff-layout.ts";
import { createController } from "./controller.ts";
import { type Step, tickRate } from "./fixed-session.ts";
import type { Scenario } from "./scenario.ts";

export function createMotion(scenario: Scenario, solids?: readonly Solid[]) {
  const controller = createController(scenario, solids);
  const held = new Map<string, number>();
  let yaw = 0;
  const value = (action: string) => held.get(action) ?? 0;
  function step({ inputs }: Step) {
    let jump = false;
    for (const input of inputs) {
      if (input.action === "jump") jump ||= input.phase === "press";
      else if (input.action === "drag") yaw -= input.value;
      else held.set(input.action, input.value);
    }
    yaw +=
      ((value("lookLeft") - value("lookRight") - value("look")) * 2.4) /
      tickRate;
    return controller.step(
      value("right") - value("left") + value("x"),
      value("forward") - value("back") - value("y"),
      yaw,
      jump,
    );
  }

  return {
    step,
    pose: controller.pose,
    dispose: controller.dispose,
    clear: () => held.clear(),
    get yaw() {
      return yaw;
    },
  };
}
