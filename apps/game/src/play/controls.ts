import type { FixedSession } from "../simulation/fixed-session";
import { readPad } from "./gamepad";

import { axis, type ControlPanel, newProfile } from "./profile";
export function bindControls(
  session: FixedSession,
  canvas: HTMLCanvasElement,
  button: HTMLButtonElement,
  clear: () => void,
  panel?: ControlPanel,
  activatePad?: () => void,
) {
  const profile = panel?.profile ?? newProfile();
  const events = new AbortController();
  const { signal } = events;
  let paused = false,
    neutralRequired = false,
    previousButtons: number[] = [];
  let pad = { x: 0, y: 0, look: 0, jump: false, run: false };
  const inactive = () => document.hidden || !document.hasFocus();
  const journal = panel?.journal;
  let queuedObservation = false,
    readAfterStep = false;
  function readJournal() {
    // Opening the book clears held input. Let a preceding Observe reach
    // the simulation and recheck its sightline before showing the page.
    if (queuedObservation) readAfterStep = true;
    else pause(true, true);
  }
  function pause(next: boolean, read = false) {
    if (next === paused || (!next && inactive())) return;
    paused = next;
    if (next) {
      queuedObservation = readAfterStep = false;
      session.pause();
      clear();
      neutralRequired = true;
      pad = { x: 0, y: 0, look: 0, jump: false, run: false };
    } else {
      session.resume();
      if (panel) {
        session.queue({
          action: "autoRun",
          source: "keyboard",
          phase: "change",
          value: profile.autoRun ? 1 : 0,
        });
        session.queue({
          action: "lookGain",
          source: "keyboard",
          phase: "change",
          value: profile.sensitivity - 1,
        });
      }
    }
    button.textContent = paused
      ? "Resume"
      : panel
        ? "Pause & controls"
        : "Pause";
    canvas.dataset.paused = String(paused);
    if (paused && read && journal) journal.show(() => pause(false));
    else if (!paused && journal?.open) journal.close();
    else {
      panel?.show(paused, () => pause(false));
      if (!paused || !panel) canvas.focus({ preventScroll: true });
    }
  }
  function keyboard(event: KeyboardEvent) {
    const down = event.type === "keydown";
    if (
      import.meta.env.DEV &&
      down &&
      event.target instanceof HTMLElement &&
      event.target.closest("#inspector")
    )
      return;
    if (down && (event.altKey || event.metaKey || event.ctrlKey)) return;
    if (inactive() && down) return;
    if (journal?.key(event) || panel?.key(event)) return;
    if (
      down &&
      ((event.target instanceof HTMLButtonElement &&
        (event.code === "Space" || event.code === "Enter")) ||
        (event.target instanceof HTMLAnchorElement && event.code === "Enter"))
    )
      return;
    const action = Object.keys(profile.keys).find(
      (a) => profile.keys[a] === event.code,
    );
    if (panel && paused) return;
    if (action === "journal") {
      event.preventDefault();
      if (down && !event.repeat) readJournal();
      return;
    }
    if (action === "observe") {
      event.preventDefault();
      if (down && !event.repeat) observe("keyboard");
      return;
    }
    if (action === "pause") {
      event.preventDefault();
      if (down && !event.repeat) pause(!paused);
      return;
    }
    if (!action || paused) return;
    event.preventDefault();
    if (!event.repeat)
      session.queue({
        action,
        phase: down ? "press" : "release",
        source: "keyboard",
        value: down ? 1 : 0,
      });
  }
  function observe(source: "pointer" | "gamepad" | "keyboard") {
    queuedObservation = session.queue({
      action: "observe",
      source,
      phase: "press",
      value: 1,
    });
    session.queue({ action: "observe", source, phase: "release", value: 0 });
  }
  journal?.update(session);
  journal?.connect(readJournal, () => observe("pointer"));
  canvas.tabIndex = 0;
  canvas.focus({ preventScroll: true });
  button.addEventListener("click", () => pause(!paused), { signal });
  let awaitRelease = false;
  function suspend() {
    // Background tabs can suspend frames before another gamepad poll.
    awaitRelease = true;
    pause(true);
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) suspend();
    },
    { signal },
  );
  window.addEventListener("blur", suspend, { signal });
  // Dialog Escape must reach us before development overlays consume it.
  window.addEventListener("keydown", keyboard, { signal, capture: true });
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
        value: Math.max(
          -1,
          Math.min(1, (e.movementX * profile.sensitivity) / 200),
        ),
      });
      session.queue({ ...input, phase: "release", value: 0 });
    },
    { signal },
  );
  if (inactive()) suspend();
  function poll() {
    const device = readPad();
    const buttons = Array.from(device?.buttons ?? [], (b, i) =>
      b.pressed ? i : -1,
    ).filter((i) => i >= 0);
    const pressed = buttons.filter((i) => !previousButtons.includes(i));
    previousButtons = buttons;
    if (inactive()) {
      awaitRelease = true;
      return;
    }
    if (awaitRelease) {
      awaitRelease = buttons.length > 0;
      return;
    }
    if (pressed.length) activatePad?.();
    if (journal?.pad(pressed) || panel?.pad(pressed)) return;
    if (
      journal &&
      !neutralRequired &&
      pressed.includes(profile.buttons.observe)
    )
      observe("gamepad");
    if (journal && pressed.includes(profile.buttons.journal)) {
      readJournal();
      return;
    }
    if (pressed.includes(profile.buttons.pause)) pause(!paused);
    if (paused) return;
    const move = profile.swap ? 2 : 0;
    const next = {
      x: axis(device?.axes[move], profile.deadZone),
      y: axis(device?.axes[move + 1], profile.deadZone),
      look: axis(device?.axes[2 - move], profile.deadZone),
      jump: buttons.includes(profile.buttons.jump),
      run: buttons.includes(profile.buttons.run),
    };
    if (neutralRequired) {
      neutralRequired = Boolean(
        next.x || next.y || next.look || next.jump || next.run,
      );
      return;
    }

    if ((next.x || next.y || next.look) && !(pad.x || pad.y || pad.look))
      activatePad?.();
    for (const action of ["x", "y", "look"] as const) {
      if (next[action] !== pad[action])
        session.queue({
          action,
          source: "gamepad",
          phase: "change",
          value: next[action],
        });
    }
    if (next.run !== pad.run)
      session.queue({
        action: "padRun",
        source: "gamepad",
        phase: next.run ? "press" : "release",
        value: next.run ? 1 : 0,
      });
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
    afterStep() {
      queuedObservation = false;
      if (readAfterStep) pause(true, true);
    },
    get paused() {
      return paused;
    },
    dispose() {
      events.abort();
      panel?.dispose();
      button.textContent = "Pause";
    },
  };
}
