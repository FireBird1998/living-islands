export type SessionId = string;
export type EntityId = string;

export interface Entity {
  readonly id: EntityId;
  readonly kind: "spawn" | "landmark";
  readonly position: readonly [number, number, number];
}

export interface Scenario {
  readonly id: string;
  readonly seed: number;
  readonly contentRevision: number;
  readonly entities: readonly Entity[];
}

export interface Session {
  readonly id: SessionId;
  readonly scenario: Scenario;
  readonly revision: number;
}

export interface Command {
  readonly sessionId: SessionId;
  readonly expectedRevision: number;
  readonly requestId: string;
  readonly actor: EntityId;
  readonly action: string;
  readonly target?: EntityId;
  readonly args: Readonly<Record<string, unknown>>;
}

export type CommandResult =
  | { accepted: true; revision: number; affected: readonly EntityId[] }
  | { accepted: false; revision: number; reason: string };

export interface InputSample {
  readonly tick: number;
  readonly action: string;
  readonly phase: "press" | "release" | "change";
  readonly value: number;
  readonly source: "keyboard" | "pointer" | "gamepad";
}

export interface Trace {
  readonly sessionId: SessionId;
  readonly scenarioId: string;
  readonly seed: number;
  readonly contentRevision: number;
  readonly inputs: readonly InputSample[];
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${path}: expected object`);
  }
  return value as Record<string, unknown>;
}

function identifier(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]+$/.test(value)) {
    throw new TypeError(`${path}: invalid identifier`);
  }
  return value;
}

function natural(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${path}: expected a non-negative integer`);
  }
  return value;
}

// Decode the entire candidate into fresh records before exposing any of it.
export function decodeScenario(input: unknown): Scenario {
  const data = record(input, "scenario");
  const id = identifier(data.id, "id");
  const seed = natural(data.seed, "seed");
  const contentRevision = natural(data.contentRevision, "contentRevision");
  const sourceEntities = data.entities;
  if (!Array.isArray(sourceEntities))
    throw new TypeError("entities: expected array");
  const seen = new Set<EntityId>();
  const entities = Array.from(sourceEntities, (item, index): Entity => {
    const path = `entities[${index}]`;
    const entity = record(item, path);
    const entityId = identifier(entity.id, `${path}.id`);
    if (seen.has(entityId))
      throw new TypeError(`${path}.id: duplicate ID '${entityId}'`);
    seen.add(entityId);
    const { kind, position } = entity;
    if (kind !== "spawn" && kind !== "landmark") {
      throw new TypeError(`${path}.kind: unknown kind`);
    }
    const point: Entity["position"] | undefined =
      Array.isArray(position) && position.length === 3
        ? [position[0], position[1], position[2]]
        : undefined;
    if (!point?.every(Number.isFinite)) {
      throw new TypeError(
        `${path}.position: expected three finite coordinates`,
      );
    }
    return Object.freeze({
      id: entityId,
      kind,
      position: Object.freeze(point),
    });
  });
  if (entities.filter((e) => e.kind === "spawn").length !== 1) {
    throw new TypeError("entities: expected one spawn");
  }
  return Object.freeze({
    id,
    seed,
    contentRevision,
    entities: Object.freeze(entities),
  });
}

export function createSession(id: SessionId, source: unknown): Session {
  return {
    id: identifier(id, "sessionId"),
    scenario: decodeScenario(source),
    revision: 0,
  };
}

// An old callback must not commit to a reset session, even at the same revision.
export function checkRevision(
  session: Session,
  command: Pick<Command, "sessionId" | "expectedRevision">,
) {
  if (command.sessionId !== session.id) return "stale-session";
  if (command.expectedRevision !== session.revision) return "stale-revision";
  return null;
}
