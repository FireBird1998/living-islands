import type { Solid } from "./cliff-layout.ts";
import { createController } from "./controller.ts";
import { type Step, tickRate } from "./fixed-session.ts";
import type { Scenario } from "./scenario.ts";

export function createMotion(scenario: Scenario, solids?: readonly Solid[]) {
  const controller = createController(scenario, solids);
  const held = new Map<string, number>();
  let yaw = 0,
    stride = 0;
  const value = (action: string) => held.get(action) ?? 0;
  function step({ inputs }: Step) {
    let jump = false;
    for (const input of inputs) {
      if (input.action === "jump") jump ||= input.phase === "press";
      else if (input.action === "drag") yaw -= input.value;
      else held.set(input.action, input.value);
    }
    yaw +=
      ((value("lookLeft") - value("lookRight") - value("look")) *
        2.4 *
        (1 + value("lookGain"))) /
      tickRate;
    // Ramp speed only. Direction changes and releasing movement take effect on this tick.
    const side = value("right") - value("left") + value("x"),
      forward = value("forward") - value("back") - value("y");
    const running =
      solids &&
      (side || forward) &&
      (value("run") || value("padRun") || value("autoRun"));
    stride = running ? Math.min(stride + 1, 9) : 0;
    const t = stride / 9;
    return controller.step(
      side,
      forward,
      yaw,
      jump,
      3.6 + 2.8 * t * t * (3 - 2 * t),
    );
  }

  return {
    step,
    pose: controller.pose,
    dispose: controller.dispose,
    clear: () => {
      held.clear();
      stride = 0;
    },
    get yaw() {
      return yaw;
    },
  };
}
