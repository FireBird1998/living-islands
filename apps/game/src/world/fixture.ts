import {
  isElementNode,
  parse,
  parseExpression,
  split,
  tokenize,
} from "@openuidev/lang-core";
import { decodeScenario, type Scenario } from "../simulation/scenario.ts";

const componentFields = {
  Fixture: ["id", "seed", "contentRevision", "entities"],
  Spawn: ["id", "x", "z"],
  Landmark: ["id", "x", "z"],
};
const catalogue: Parameters<typeof parse>[1] = new Map(
  Object.entries(componentFields).map(([type, names]) => [
    type,
    { params: names.map((name) => ({ name, required: true })) },
  ]),
);

export interface ActiveFixture {
  readonly revision: number;
  readonly program: string;
  readonly scenario: Scenario;
}

type Activation =
  | { accepted: true; active: ActiveFixture }
  | { accepted: false; active: ActiveFixture | null; diagnostic: string };

// Lang Core intentionally tolerates partial streams, repeated bindings and
// skipped lines. A fixture activation requires a complete, static document.
function declarations(program: string) {
  if (program.length > 4096)
    throw new Error("source: limit the fixture to 4096 characters");
  const lines = program.split(/\r?\n/);
  const statements = new Map<string, string>();
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (statements.size >= 17) throw new Error("root: use at most 16 entities");
    const parts = split(tokenize(line));
    const name = parts[0]?.id;
    if (
      parts.length !== 1 ||
      !name ||
      !/^[a-z][a-zA-Z0-9_]*$/.test(name) ||
      !line.endsWith(")")
    ) {
      throw new Error(`line ${i + 1}: provide a complete named component call`);
    }
    if (statements.has(name))
      throw new Error(`${name}: duplicate binding, choose a unique name`);
    // Check the static shape before Lang Core follows any references.
    const expression = parseExpression(parts[0].tokens);
    if (expression.k !== "Comp" || expression.fn)
      throw new Error(`${name}: expected a component`);
    if (expression.name === "Fixture" && name !== "root")
      throw new Error("root: assign Fixture to root");
    const args = expression.args;
    if (name === "root") {
      if (
        expression.name !== "Fixture" ||
        args[0]?.k !== "Str" ||
        args[1]?.k !== "Num" ||
        args[2]?.k !== "Num" ||
        args[3]?.k !== "Arr" ||
        args[3].els.length > 16 ||
        args[3].els.some((item) => item.k !== "Ref")
      ) {
        throw new Error(
          "root: provide Fixture(id, seed, revision, [up to 16 named references])",
        );
      }
    } else if (
      args[0]?.k !== "Str" ||
      args[1]?.k !== "Num" ||
      args[2]?.k !== "Num"
    ) {
      throw new Error(`${name}: use a literal ID and two numeric coordinates`);
    }
    if (args.length > (name === "root" ? 4 : 3))
      throw new Error(`${name}: remove excess arguments`);
    statements.set(name, line);
  }
  if (!statements.has("root"))
    throw new Error("root: declare root = Fixture(...)");
  return statements;
}

function compile(program: string): Scenario {
  const statements = declarations(program);
  const { root, meta } = parse(program, catalogue, "Fixture");
  if (meta.incomplete) throw new Error("source: finish the incomplete program");
  const error = meta.errors[0];
  if (error)
    throw new Error(`${error.statementId ?? "root"}: ${error.message}`);
  if (meta.unresolved.length)
    throw new Error(`root: define missing reference ${meta.unresolved[0]}`);
  if (meta.orphaned.length)
    throw new Error(
      `${meta.orphaned[0]}: remove or link this unused declaration`,
    );
  if (root?.typeName !== "Fixture" || root.statementId !== "root")
    throw new Error("root: expected Fixture");
  const { id, seed, contentRevision, entities } = root.props;
  if (!Array.isArray(entities))
    throw new Error("root: supply a list of entity references");
  const names: string[] = [];
  const records = entities.map((node, index) => {
    if (
      !isElementNode(node) ||
      !node.statementId ||
      !["Spawn", "Landmark"].includes(node.typeName)
    )
      throw new Error(
        `entities[${index}]: reference a named Spawn or Landmark`,
      );
    const { id, x, z } = node.props;
    if (
      typeof x !== "number" ||
      typeof z !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      Math.hypot(x, z) > 4.5
    )
      throw new Error(
        `${node.statementId}: position must be within 4.5 metres of centre`,
      );
    names.push(node.statementId);
    return {
      id,
      kind: node.typeName === "Spawn" ? "spawn" : "landmark",
      position: [x, 0, z],
    };
  });
  const scenario = decodeScenario({
    id,
    seed,
    contentRevision,
    entities: records,
  });

  // Verify no call, argument or trailing fragment was silently discarded.
  // Identifiers are now validated, so literal strings contain no whitespace.
  function checkCall(name: string, call: string) {
    const line = statements.get(name);
    if (line?.replace(/\s/g, "") !== `${name}=${call}`)
      throw new Error(`${name}: use static literals and named references only`);
    statements.delete(name);
  }
  checkCall(
    "root",
    `Fixture("${scenario.id}",${scenario.seed},${scenario.contentRevision},[${names.join(",")}])`,
  );
  for (const [index, entity] of scenario.entities.entries()) {
    const type = entity.kind === "spawn" ? "Spawn" : "Landmark";
    const [x, , z] = entity.position;
    checkCall(names[index], `${type}("${entity.id}",${x},${z})`);
  }
  if (statements.size) throw new Error("source: remove extra declarations");
  return scenario;
}

export function activateFixture(
  current: ActiveFixture | null,
  program: string,
  expectedRevision: number,
): Activation {
  const revision = current?.revision ?? 0;
  if (expectedRevision !== revision)
    return {
      accepted: false,
      active: current,
      diagnostic: "revision: refresh the active fixture before editing",
    };
  try {
    const scenario = compile(program);
    return {
      accepted: true,
      active: Object.freeze({ program, scenario, revision: revision + 1 }),
    };
  } catch (error) {
    return {
      accepted: false,
      active: current,
      diagnostic:
        error instanceof Error ? error.message : "source: invalid fixture",
    };
  }
}
