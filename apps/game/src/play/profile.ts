export const defaultKeys: Record<string, string> = {
  forward: "KeyW",
  back: "KeyS",
  left: "KeyA",
  right: "KeyD",
  lookLeft: "ArrowLeft",
  lookRight: "ArrowRight",
  jump: "Space",
  run: "ShiftLeft",
  pause: "Escape",
};
export function newProfile() {
  return {
    keys: { ...defaultKeys },
    buttons: { jump: 0, run: 10, pause: 9 } as Record<string, number>,
    swap: false,
    deadZone: 0.18,
    sensitivity: 1,
    reduced: false,
    fov: 48,
    detail: undefined as "low" | "high" | undefined,
    muted: false,
    captions: true,
    ambient: 75,
    effects: 85,
    autoRun: false,
  };
}
export type Profile = ReturnType<typeof newProfile>;
export interface ControlPanel {
  profile: Profile;
  inspect?: (
    now: number,
    frame: import("../workbench/inspector").Readout,
  ) => void;
  journal?: {
    connect(open: () => void, observe: () => void): void;
    show(resume: () => void): void;
    close(): void;
    readonly open: boolean;
    key(e: KeyboardEvent): boolean;
    pad(pressed: number[]): boolean;
    update(session: import("../simulation/fixed-session").FixedSession): void;
    dispose(): void;
  };
  show(open: boolean, resume: () => void): void;
  key(event: KeyboardEvent): boolean;
  pad(pressed: number[]): boolean;
  dispose(): void;
}
export function axis(value = 0, deadZone = 0.18) {
  if (!Number.isFinite(value) || Math.abs(value) <= deadZone) return 0;
  return (
    Math.sign(value) *
    Math.min(1, (Math.abs(value) - deadZone) / (1 - deadZone))
  );
}
export function rebind<T extends string | number>(
  map: Record<string, T>,
  name: string,
  value: T,
) {
  const other = Object.keys(map).find((key) => map[key] === value);
  if (other) map[other] = map[name];
  map[name] = value;
}
