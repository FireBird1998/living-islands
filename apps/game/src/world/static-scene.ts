import {
  isElementNode,
  parse,
  parseExpression,
  split,
  tokenize,
} from "@openuidev/lang-core";
import { decodeScenario, type Scenario } from "../simulation/scenario.ts";

export interface ActiveFixture<S extends Scenario = Scenario> {
  readonly revision: number;
  readonly program: string;
  readonly scenario: S;
}

type Activation<S extends Scenario> =
  | { accepted: true; active: ActiveFixture<S> }
  | { accepted: false; active: ActiveFixture<S> | null; diagnostic: string };

export function activate<S extends Scenario>(
  compile: (program: string) => S,
  current: ActiveFixture<S> | null,
  program: string,
  expectedRevision: number,
): Activation<S> {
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

type Dialect = {
  root: string;
  components: readonly string[];
  radius: number;
};

function fieldsFor(type: string, dialect: Dialect) {
  if (type === dialect.root)
    return ["id", "seed", "contentRevision", "entities"];
  return type === "Forest" ? ["id", "x", "z", "count"] : ["id", "x", "z"];
}

// Lang Core intentionally tolerates partial streams, repeated bindings and
// skipped lines. A fixture activation requires a complete, static document.
function declarations(program: string, dialect: Dialect) {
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
    if (expression.name === dialect.root && name !== "root")
      throw new Error(`root: assign ${dialect.root} to root`);
    const args = expression.args;
    if (name === "root") {
      if (
        expression.name !== dialect.root ||
        args[0]?.k !== "Str" ||
        args[1]?.k !== "Num" ||
        args[2]?.k !== "Num" ||
        args[3]?.k !== "Arr" ||
        args[3].els.length > 16 ||
        args[3].els.some((item) => item.k !== "Ref")
      ) {
        throw new Error(
          `root: provide ${dialect.root}(id, seed, revision, [up to 16 named references])`,
        );
      }
    } else if (
      args[0]?.k !== "Str" ||
      args[1]?.k !== "Num" ||
      args[2]?.k !== "Num"
    ) {
      throw new Error(`${name}: use a literal ID and two numeric coordinates`);
    }
    if (name !== "root" && !dialect.components.includes(expression.name))
      throw new Error(
        `schema · ${name}: unsupported component ${expression.name}. Please use ${dialect.components.join(", ")}.`,
      );
    const fields = fieldsFor(expression.name, dialect);
    if (fields.includes("count") && args[3]?.k !== "Num")
      throw new Error(`${name}: supply a literal tree count`);
    if (args.length > fields.length)
      throw new Error(`${name}: remove excess arguments`);
    statements.set(name, line);
  }
  if (!statements.has("root"))
    throw new Error(`root: declare root = ${dialect.root}(...)`);
  return statements;
}

export function readScene(program: string, dialect: Dialect) {
  const statements = declarations(program, dialect);
  const catalogue: Parameters<typeof parse>[1] = new Map(
    [dialect.root, ...dialect.components].map((type) => {
      const fields = fieldsFor(type, dialect);
      return [
        type,
        { params: fields.map((name) => ({ name, required: true })) },
      ];
    }),
  );
  const { root, meta } = parse(program, catalogue, dialect.root);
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
  if (root?.typeName !== dialect.root || root.statementId !== "root")
    throw new Error(`root: expected ${dialect.root}`);
  const { id, seed, contentRevision, entities } = root.props;
  if (!Array.isArray(entities))
    throw new Error("root: supply a list of entity references");
  const calls: { name: string; type: string; count?: number }[] = [];
  const records = entities.map((node, index) => {
    if (
      !isElementNode(node) ||
      !node.statementId ||
      !dialect.components.includes(node.typeName)
    )
      throw new Error(`entities[${index}]: reference a named scene component`);
    const { id, x, z, count } = node.props;
    if (
      typeof x !== "number" ||
      typeof z !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      Math.hypot(x, z) > dialect.radius
    )
      throw new Error(
        `${node.statementId}: position must be within ${dialect.radius} metres of centre`,
      );
    const call = { name: node.statementId, type: node.typeName };
    if (node.typeName === "Forest") {
      if (
        typeof count !== "number" ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 96
      )
        throw new Error(
          `${node.statementId}: use an integer from 1 to 96 trees`,
        );
      calls.push({ ...call, count });
    } else calls.push(call);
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
    `${dialect.root}("${scenario.id}",${scenario.seed},${scenario.contentRevision},[${calls.map((c) => c.name).join(",")}])`,
  );
  for (const [index, entity] of scenario.entities.entries()) {
    const { name, type, count } = calls[index];
    const [x, , z] = entity.position;
    checkCall(
      name,
      `${type}("${entity.id}",${x},${z}${count === undefined ? "" : `,${count}`})`,
    );
  }
  if (statements.size) throw new Error("source: remove extra declarations");
  return { scenario, calls };
}
