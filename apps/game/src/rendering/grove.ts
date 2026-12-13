import { Mesh, type Scene } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import bush from "../../assets/grove/FernBush.glb?url";
import deck from "../../assets/grove/Footbridge.glb?url";
import trunk from "../../assets/grove/GroveTree.glb?url";
import cottage from "../../assets/grove/MillHouse.glb?url";
import rock from "../../assets/grove/MossStone.glb?url";
import wheel from "../../assets/grove/Waterwheel.glb?url";
import type { CliffLayout } from "../simulation/cliff-layout";

const urls = { cottage, wheel, deck, trunk, bush, rock };
export type Grove = Awaited<ReturnType<typeof loadGrove>>;
export async function loadGrove() {
  const models = new Map<keyof typeof urls, Mesh>();
  const dispose = () => {
    for (const model of models.values()) {
      model.geometry.dispose();
      for (const mat of [model.material].flat()) mat.dispose();
    }
    models.clear();
  };
  const jobs = (Object.keys(urls) as (keyof typeof urls)[]).map(async (id) => {
    const { scene } = await new GLTFLoader().loadAsync(urls[id]);
    const model = scene.children[0];
    if (!(model instanceof Mesh)) throw Error(`Missing scenery mesh ${id}`);
    model.castShadow = model.receiveShadow = true;
    models.set(id, model);
  });
  const failed = (await Promise.allSettled(jobs)).find(
    (r) => r.status === "rejected",
  );
  if (failed) {
    dispose();
    throw failed.reason;
  }
  function attach(scene: Scene, layout: CliffLayout) {
    function place(id: keyof typeof urls, x: number, z: number, y = 0) {
      const mesh = models.get(id)?.clone();
      if (!mesh) throw Error(`Missing scenery ${id}`);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    }
    for (const s of layout.solids) {
      const { kind, x, z } = s;
      if (kind === "deck") place(kind, x, z);
      if (kind === "cottage" || kind === "wheel" || kind === "trunk") {
        const mesh = place(kind, x, z, kind === "wheel" ? s.y : 0);
        mesh.userData.occludes = true;
        if (kind === "trunk") {
          mesh.scale.y = (s.h + 0.7) / 3.5;
          mesh.rotation.y = x * 7;
        }
      }
    }
    // Ground cover outside the playable corridor. The rocks sit in the
    // foam along the front lip of the cascade.
    const [wx, , wz] = layout.source.landmarks.Waterfall.position;
    for (let i = 0; i < 4; i++) {
      const stone = place(
        "rock",
        wx - 0.64 + i * 0.76,
        wz - (i === 0 || i === 3 ? 1.09 : 0.8),
      );
      stone.rotation.y = i * 1.3;
      stone.scale.setScalar(i === 0 || i === 3 ? 0.59 : 0.36);
    }
    const [cx, , cz] = layout.source.landmarks.Cottage.position;
    for (const sign of [-1, 1]) {
      const leaves = place("bush", cx + sign * 2.13, cz + 1.99);
      leaves.scale.setScalar(0.65);
    }
    for (const [i, t] of layout.solids
      .filter((s) => s.kind === "trunk")
      .entries()) {
      if (i % 4 === 0) place("bush", t.x, t.z).rotation.y = i;
    }
  }
  return { attach, dispose };
}
