import { type ControlPanel, newProfile, rebind } from "../play/profile";
import { fieldJournal } from "./journal";

export function settings(detail?: "low" | "high"): ControlPanel {
  const panel = document.createElement("dialog");
  panel.setAttribute("aria-labelledby", "controls-title");
  panel.innerHTML =
    '<header><h1 id="controls-title">Trail controls</h1><button type="button">Resume</button></header><p>Choose a binding, then press a key or controller button. Shared bindings swap. Tab or D-pad moves focus. A chooses. B or Escape cancels a binding. B resumes.</p><div class="options"></div><div class="bindings"></div><p role="status"></p>';
  document.body.append(panel);
  const status = panel.querySelector('[role="status"]') as HTMLElement;
  const resume = panel.querySelector("button") as HTMLButtonElement;
  function defaults() {
    const p = newProfile();
    p.detail = detail;
    Object.assign(p.keys, { observe: "KeyE", journal: "KeyJ" });
    Object.assign(p.buttons, { observe: 2, journal: 8 });
    return p;
  }
  const profile = defaults();
  const journal = fieldJournal(profile);
  profile.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const items = [resume];
  const labels: Array<() => void> = [];
  let capture: "keys" | "buttons" | undefined,
    action = "";
  function refresh() {
    for (const label of labels) label();
  }
  function cancel() {
    capture = undefined;
    status.textContent = "Changes last for this walk.";
    refresh();
  }
  function add(parent: Element, label: () => string, activate: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.onclick = () => {
      if (!capture) activate();
      refresh();
    };
    labels.push(() => {
      b.textContent = label();
    });
    parent.append(b);
    items.push(b);
  }
  const options = panel.querySelector(".options") as HTMLElement;
  function toggle(text: string, id: "autoRun" | "reduced" | "swap") {
    add(
      options,
      () => `${text} · ${profile[id] ? "On" : "Off"}`,
      () => {
        profile[id] = !profile[id];
      },
    );
  }
  function cycle(
    text: string,
    id: "sensitivity" | "deadZone" | "fov",
    values: number[],
  ) {
    add(
      options,
      () => `${text} · ${profile[id]}`,
      () => {
        profile[id] = values[(values.indexOf(profile[id]) + 1) % values.length];
      },
    );
  }
  toggle("Reduced motion", "reduced");
  toggle("Always run", "autoRun");
  toggle("Swap sticks", "swap");
  cycle("Look speed", "sensitivity", [0.5, 0.75, 1, 1.25, 1.5]);
  cycle("Dead zone", "deadZone", [0.1, 0.18, 0.25, 0.35]);
  cycle("Field of view", "fov", [42, 48, 54, 60]);
  const names: Record<string, string> = {
    forward: "Forward",
    back: "Back",
    left: "Left",
    right: "Right",
    lookLeft: "Turn left",
    lookRight: "Turn right",
    jump: "Jump",
    run: "Run",
    pause: "Pause",
    observe: "Observe",
    journal: "Field journal",
  };
  const bindings = panel.querySelector(".bindings") as HTMLElement;
  for (const name of Object.keys(profile.keys)) {
    const row = document.createElement("div");
    bindings.append(row);
    for (const mode of ["keys", "buttons"] as const) {
      if (!(name in profile[mode])) continue;
      add(
        row,
        () =>
          names[name] +
          " · " +
          (action === name && capture === mode
            ? "Listening…"
            : mode === "keys"
              ? profile.keys[name]
              : `Pad ${profile.buttons[name]}`),
        () => {
          capture = mode;
          action = name;
          status.textContent =
            mode === "keys"
              ? "Press a key. Escape cancels."
              : "Press a controller button. B or Escape cancels.";
        },
      );
    }
  }
  add(
    bindings,
    () => "Restore defaults",
    () => {
      Object.assign(profile, defaults());
      profile.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      cancel();
    },
  );
  const sound = document.createElement("div");
  sound.className = "bindings";
  sound.setAttribute("role", "group");
  sound.setAttribute("aria-label", "Sound and captions");
  bindings.after(sound);
  for (const [id, label] of [
    ["muted", "Mute"],
    ["captions", "Directional captions"],
  ] as const) {
    add(
      sound,
      () => `${label} · ${profile[id] ? "On" : "Off"}`,
      () => {
        profile[id] = !profile[id];
      },
    );
  }
  for (const [id, label] of [
    ["ambient", "Ambience"],
    ["effects", "Effects"],
  ] as const) {
    const levels = [0, 25, 50, 75, 85, 100];
    add(
      sound,
      () => `${label} · ${profile[id]}%`,
      () => {
        profile[id] = levels[(levels.indexOf(profile[id]) + 1) % levels.length];
      },
    );
  }
  if (detail)
    add(
      panel,
      () => `Scene detail · ${profile.detail}`,
      () => {
        profile.detail = profile.detail === "high" ? "low" : "high";
      },
    );
  panel.addEventListener("cancel", (e) => e.preventDefault());
  panel.addEventListener("pointerdown", () => {
    if (capture) cancel();
  });
  return {
    profile,
    journal,
    show(open, onResume) {
      cancel();
      if (!open) {
        panel.close();
        return;
      }
      resume.onclick = onResume;
      panel.showModal();
      resume.focus();
    },
    key(e) {
      if (!panel.open || e.type !== "keydown") return false;
      if (capture) {
        e.preventDefault();
        if (!e.repeat) {
          if (e.code === "Escape") cancel();
          else if (
            capture === "keys" &&
            /^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Down|Up)|Space|ShiftLeft|ShiftRight|Enter|Backspace)$/.test(
              e.code,
            )
          ) {
            rebind(profile.keys, action, e.code);
            cancel();
          } else
            status.textContent =
              "Use letters, numbers, arrows, Space, Shift, Enter or Backspace. Escape cancels.";
        }
        return true;
      }
      if (
        e.code === "Escape" ||
        (e.code === profile.keys.pause && !["Space", "Enter"].includes(e.code))
      ) {
        e.preventDefault();
        if (!e.repeat) resume.click();
        return true;
      }
      return false;
    },
    pad(pressed) {
      if (!panel.open) return false;
      if (capture) {
        if (pressed.includes(1)) cancel();
        else if (capture === "buttons" && pressed.length) {
          rebind(profile.buttons, action, pressed[0]);
          cancel();
        }
        return true;
      }
      const active = document.activeElement;
      const index =
        active instanceof HTMLButtonElement ? items.indexOf(active) : -1;
      const delta =
        pressed.includes(12) || pressed.includes(14)
          ? -1
          : pressed.includes(13) || pressed.includes(15)
            ? 1
            : 0;
      if (
        pressed.includes(1) ||
        (profile.buttons.pause === 9 && pressed.includes(9))
      )
        resume.click();
      else if (delta)
        items[
          (Math.max(0, index) + items.length + delta) % items.length
        ].focus();
      else if (pressed.includes(0)) items[Math.max(0, index)].click();
      return true;
    },
    dispose() {
      journal.dispose();
      panel.remove();
    },
  };
}
