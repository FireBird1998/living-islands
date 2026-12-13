import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Box3, LoadingManager, Matrix4, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const directory = new URL("../../../.workspace/f04/", import.meta.url);

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const close = (a, b) => a.distanceTo(b) < 0.0001;

function checkAlignment(node, y) {
  const expected = new Matrix4().makeTranslation(0, y, 0);
  if (
    node.matrixWorld.elements.some(
      (value, index) => Math.abs(value - expected.elements[index]) > 0.0001,
    )
  ) {
    throw new Error(`${node.name}: unexpected world orientation or scale`);
  }
}

export async function validateReference(entries, bytes) {
  if (!Array.isArray(entries) || !entries.length)
    throw new Error("Expected a reference catalogue");
  if (new Set(entries.map((item) => item.id)).size !== entries.length)
    throw new Error("Duplicate asset ID");
  const [entry] = entries;
  if (entries.length !== 1 || entry.id !== "scale-post" || entry.revision !== 1)
    throw new Error("Expected scale-post revision 1");
  if (typeof entry.credit !== "string" || !entry.credit.trim())
    throw new Error("Missing credit for scale-post");
  const script = await readFile(
    new URL("./export_reference.py", import.meta.url),
  );
  if (
    entry.source !== "apps/game/assets/export_reference.py" ||
    entry.sourceRevision !== digest(script) ||
    entry.clearance !== "local-test-only"
  )
    throw new Error("Source revision or local clearance mismatch");
  if (entry.sha256 !== digest(bytes) || entry.bytes !== bytes.length)
    throw new Error("GLB digest or byte count mismatch");
  if (
    entry.units !== "metres" ||
    entry.up !== "Y" ||
    entry.origin !== "base-centre"
  )
    throw new Error("Invalid units, up axis or pivot");
  const binary = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  const local = new LoadingManager().setURLModifier(() => {
    throw new Error("External dependencies are not allowed");
  });
  const { scene, animations } = await new GLTFLoader(local).parseAsync(
    binary,
    "",
  );
  scene.updateMatrixWorld();
  let meshes = 0;
  scene.traverse((node) => {
    if (!node.matrixWorld.elements.every(Number.isFinite))
      throw new Error("Non-finite transform");
    if (node.isMesh) meshes++;
  });
  if (meshes !== 1) throw new Error("Expected one reference mesh");
  const post = scene.getObjectByName("ScalePost");
  if (!post?.isMesh || post.material.name !== "ReferenceOchre")
    throw new Error("Expected ScalePost with ReferenceOchre material");
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  const origin = new Vector3();
  if (!close(size, new Vector3(0.2, 1, 0.2)))
    throw new Error(
      `Wrong scale: expected XYZ 0.2 x 1 x 0.2 m, got ${size
        .toArray()
        .map((x) => Number(x.toFixed(6)))
        .join(" x ")} m`,
    );
  if (
    !close(post.getWorldPosition(new Vector3()), origin) ||
    !close(bounds.min, new Vector3(-0.1, 0, -0.1))
  )
    throw new Error("Expected base-centre pivot at ground level");
  const socket = post.getObjectByName("SocketTop");
  if (
    !socket ||
    socket.parent !== post ||
    !close(socket.getWorldPosition(new Vector3()), new Vector3(0, 1, 0))
  )
    throw new Error("Missing or misplaced SocketTop");
  checkAlignment(post, 0);
  checkAlignment(socket, 1);
  const triangles =
    (post.geometry.index ?? post.geometry.attributes.position).count / 3;
  if (triangles !== 12 || entry.triangles !== triangles)
    throw new Error("Triangle count mismatch");
  if (animations.length) throw new Error("Reference must be static");
  const expected = {
    materials: ["ReferenceOchre"],
    sockets: ["SocketTop"],
    bounds: [0.2, 1, 0.2],
    clips: [],
    dependencies: [],
  };
  for (const [key, value] of Object.entries(expected)) {
    if (JSON.stringify(entry[key]) !== JSON.stringify(value))
      throw new Error(`Incorrect manifest field: ${key}`);
  }
  return {
    id: entry.id,
    metres: size.toArray(),
    triangles,
    bytes: bytes.length,
    socket: socket.name,
    sha256: entry.sha256,
    sourceRevision: entry.sourceRevision,
  };
}

export async function readReference(stem) {
  const entries = JSON.parse(
    await readFile(new URL(`${stem}.json`, directory), "utf8"),
  );
  if (entries[0]?.file !== `${stem}.glb`)
    throw new Error("Manifest filename mismatch");
  const bytes = await readFile(new URL(`${stem}.glb`, directory));
  return { entries, bytes };
}
