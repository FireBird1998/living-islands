import type { FixedSession } from "../simulation/fixed-session";

const keys: Record<string, string> = {
  KeyW: "forward",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
  Space: "jump",
  ArrowLeft: "lookLeft",
  ArrowRight: "lookRight",
};
function axis(value: number = 0) {
  return Number.isFinite(value) && Math.abs(value) > 0.18
    ? Math.max(-1, Math.min(1, value))
    : 0;
}
export function bindControls(
  session: FixedSession,
  canvas: HTMLCanvasElement,
  button: HTMLButtonElement,
  clear: () => void,
) {
  const events = new AbortController();
  const { signal } = events;
  let paused = false,
    neutralRequired = false,
    menuHeld = false;
  let pad = { x: 0, y: 0, look: 0, jump: false };
  const inactive = () => document.hidden || !document.hasFocus();
  function pause(next: boolean) {
    if (next === paused || (!next && inactive())) return;
    paused = next;
    if (next) {
      session.pause();
      clear();
      neutralRequired = true;
      pad = { x: 0, y: 0, look: 0, jump: false };
    } else session.resume();
    button.textContent = paused ? "Resume" : "Pause";
    canvas.dataset.paused = String(paused);
    canvas.focus({ preventScroll: true });
  }
  function keyboard(event: KeyboardEvent) {
    const down = event.type === "keydown";
    if (down && (event.altKey || event.metaKey || event.ctrlKey)) return;
    if (event.code === "Escape" && down && !event.repeat) pause(!paused);
    const action = keys[event.code];
    if (!action || paused) return;
    if (
      down &&
      event.target instanceof HTMLButtonElement &&
      event.code === "Space"
    )
      return;
    event.preventDefault();
    if (!event.repeat)
      session.queue({
        action,
        phase: down ? "press" : "release",
        source: "keyboard",
        value: down ? 1 : 0,
      });
  }
  canvas.tabIndex = 0;
  canvas.focus({ preventScroll: true });
  button.addEventListener("click", () => pause(!paused), { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) pause(true);
    },
    { signal },
  );
  window.addEventListener("blur", () => pause(true), { signal });
  window.addEventListener("keydown", keyboard, { signal });
  window.addEventListener("keyup", keyboard, { signal });
  canvas.addEventListener(
    "pointerdown",
    (e) => canvas.setPointerCapture(e.pointerId),
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!canvas.hasPointerCapture(e.pointerId) || !e.buttons || paused)
        return;
      const input = { action: "drag", source: "pointer" as const };
      session.queue({
        ...input,
        phase: "press",
        value: Math.max(-1, Math.min(1, e.movementX / 200)),
      });
      session.queue({ ...input, phase: "release", value: 0 });
    },
    { signal },
  );
  if (inactive()) pause(true);
  function readPad() {
    try {
      return Array.from(navigator.getGamepads?.() ?? []).find(
        (p) => p?.connected,
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError")
        return null;
      throw error;
    }
  }
  function poll() {
    const device = readPad();
    const menu = device?.buttons[9]?.pressed ?? false;
    if (menu && !menuHeld) pause(!paused);
    menuHeld = menu;
    if (paused) return;
    const next = {
      x: axis(device?.axes[0]),
      y: axis(device?.axes[1]),
      look: axis(device?.axes[2]),
      jump: device?.buttons[0]?.pressed ?? false,
    };
    if (neutralRequired) {
      neutralRequired = Boolean(next.x || next.y || next.look || next.jump);
      return;
    }
    for (const action of ["x", "y", "look"] as const) {
      if (next[action] !== pad[action])
        session.queue({
          action,
          source: "gamepad",
          phase: "change",
          value: next[action],
        });
    }
    if (next.jump !== pad.jump)
      session.queue({
        action: "jump",
        source: "gamepad",
        phase: next.jump ? "press" : "release",
        value: next.jump ? 1 : 0,
      });
    pad = next;
  }
  return {
    poll,
    get paused() {
      return paused;
    },
    dispose() {
      events.abort();
      button.textContent = "Pause";
    },
  };
}
