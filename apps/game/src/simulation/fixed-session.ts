import {
  type Command,
  type CommandResult,
  checkRevision,
  createSession,
  type EntityId,
  type InputSample,
  type Session,
} from "./scenario.ts";

export const tickRate = 60;
const maxSteps = 5;

interface Inspection {
  readonly id: string;
  readonly tick: number;
  readonly actor: EntityId;
  readonly target: EntityId;
}

export interface Step {
  readonly tick: number;
  readonly inputs: readonly InputSample[];
}

export class FixedSession {
  #session: Session;
  #tick = 0;
  #lastTime: number | undefined;
  #fraction = 0;
  #pauseCount = 0;
  #paused = false;
  #disposed = false;
  #pending = new Map<number, InputSample[]>();
  #held = new Map<string, number>();
  #events = new Map<string, Inspection>();

  constructor(id: string, source: unknown) {
    const session = createSession(id, source);
    for (const entity of session.scenario.entities) {
      Object.freeze(entity.position);
      Object.freeze(entity);
    }
    Object.freeze(session.scenario.entities);
    Object.freeze(session.scenario);
    this.#session = Object.freeze(session);
  }
  get session() {
    return this.#session;
  }
  get tick() {
    return this.#tick;
  }
  get events() {
    return [...this.#events.values()];
  }

  // The browser targets the next tick. Replays supply explicit tick numbers.
  queue(input: Omit<InputSample, "tick"> & { readonly tick?: number }) {
    const { tick = this.#tick + 1, source, action, phase, value } = input;
    if (
      this.#paused ||
      this.#disposed ||
      !Number.isSafeInteger(tick) ||
      tick <= this.#tick ||
      !Number.isFinite(value) ||
      Math.abs(value) > 1
    )
      return false;
    const batch = this.#pending.get(tick) ?? [];
    batch.push({ tick, source, action, phase, value });
    this.#pending.set(tick, batch);
    return true;
  }

  #consume() {
    const samples = this.#pending.get(this.#tick) ?? [];
    this.#pending.delete(this.#tick);
    return samples.filter(({ source, action, phase, value }) => {
      const key = `${source}/${action}`;
      if (phase === "release") return this.#held.delete(key);
      if (
        phase === "press" ? this.#held.has(key) : this.#held.get(key) === value
      )
        return false;
      this.#held.set(key, value);
      return true;
    });
  }

  // Wall time only schedules ticks. A suspended clock starts with a fresh baseline.
  frame(nowMs: number, step: (data: Step) => void) {
    if (!Number.isFinite(nowMs) || nowMs < 0 || nowMs > Number.MAX_SAFE_INTEGER)
      throw new RangeError(
        "Expected a non-negative frame timestamp in milliseconds",
      );
    let steps = 0;
    let dropped = 0;
    if (!this.#paused && !this.#disposed) {
      const elapsed = nowMs - (this.#lastTime ?? nowMs);
      if (elapsed >= 0) {
        this.#lastTime = nowMs;
        const due = this.#fraction + (elapsed * tickRate) / 1000;
        const whole = Math.floor(due + 1e-9);
        this.#fraction = Math.max(0, due - whole);
        dropped = Math.max(0, whole - maxSteps);
        const batch = this.#pauseCount;
        while (
          steps < Math.min(whole, maxSteps) &&
          batch === this.#pauseCount
        ) {
          this.#tick++;
          steps++;
          step({ tick: this.#tick, inputs: this.#consume() });
        }
      }
    }
    return { steps, dropped, alpha: this.#fraction };
  }

  // A fixture inspection is the smallest revisioned effect for the training ground.
  apply(command: Command): CommandResult {
    // Finish reading caller-owned data before checking the active revision.
    const { sessionId, expectedRevision, actor, action, target, requestId } =
      command;
    const { revision, scenario, id } = this.#session;
    const reject = (reason: string): CommandResult => ({
      accepted: false,
      reason,
      revision,
    });
    if (this.#disposed) return reject("disposed");
    if (this.#paused) return reject("paused");
    const stale = checkRevision(this.#session, { sessionId, expectedRevision });
    if (stale) return reject(stale);

    if (
      typeof requestId !== "string" ||
      !requestId ||
      this.#events.has(requestId)
    )
      return reject("invalid-or-duplicate-request");
    if (action !== "inspect") return reject("unknown-action");
    if (!scenario.entities.some((e) => e.id === actor && e.kind === "spawn"))
      return reject("unknown-actor");
    if (
      !target ||
      !scenario.entities.some((e) => e.id === target && e.kind === "landmark")
    )
      return reject("unknown-target");
    this.#events.set(
      requestId,
      Object.freeze({
        id: `${id}/${requestId}`,
        tick: this.#tick,
        actor,
        target,
      }),
    );
    this.#session = Object.freeze({ ...this.#session, revision: revision + 1 });
    return { accepted: true, revision: revision + 1, affected: [target] };
  }

  pause() {
    this.#pauseCount++;
    this.#paused = true;
    this.#pending.clear();
    this.#held.clear();
    this.#lastTime = undefined;
    this.#fraction = 0;
  }
  resume() {
    if (!this.#disposed) this.#paused = false;
  }
  dispose() {
    this.pause();
    this.#disposed = true;
    this.#events.clear();
  }
  reset() {
    if (this.#disposed) throw new Error("Session already disposed");
    const replacement = new FixedSession(
      crypto.randomUUID(),
      this.#session.scenario,
    );
    this.dispose();
    return replacement;
  }
}
