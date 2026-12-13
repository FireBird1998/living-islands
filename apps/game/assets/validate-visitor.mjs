import assert from "node:assert/strict";
import { AnimationMixer, Box3, Vector3 } from "three";
import { checkSkin, validateCharacter } from "./validate-character.mjs";

export const validateVisitor = () =>
  validateCharacter(
    "driftwhale",
    ["Bank"],
    [],
    ({ scene, animations }, catalogue) => {
      assert.deepEqual(
        animations.map((c) => c.name),
        ["Bank"],
      );
      assert.ok(
        animations[0].validate() &&
          Math.abs(animations[0].duration - 10) < 0.001,
      );
      const mesh = checkVisitorSkin(scene);
      assert.ok(mesh?.isSkinnedMesh && mesh.geometry.attributes.color);
      assert.equal(mesh.geometry.index.count / 3, catalogue.triangles);
      assert.ok(catalogue.triangles >= 20000 && catalogue.triangles <= 50000);
      assert.deepEqual([mesh.material.name], catalogue.materials);
      assert.equal(catalogue.collision, "none");
      assert.equal(catalogue.lod, "distant");
      scene.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(scene, true);
      for (const [i, v] of [bounds.min, bounds.max].entries())
        assert.ok(v.distanceTo(new Vector3(...catalogue.bounds[i])) < 0.0001);
      const mixer = new AnimationMixer(scene);
      mixer.clipAction(animations[0]).play();
      const heights = [];
      const tip = (name) =>
        scene.getObjectByName(name).getWorldPosition(new Vector3()).y;
      for (let i = 0; i <= 300; i++) {
        mixer.setTime(i / 30);
        scene.updateMatrixWorld(true);
        for (const bone of mesh.skeleton.bones)
          assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
        heights.push([tip("TipL") - tip("TipR"), tip("Spine8")]);
      }
      const ranges = heights[0].map((v, i) => {
        assert.ok(Math.abs(heights.at(-1)[i] - v) < 0.001);
        const coords = heights.map((row) => row[i]);
        assert.ok(
          coords.slice(1).every((h, k) => Math.abs(h - coords[k]) < 0.2),
        );
        return Math.max(...coords) - Math.min(...coords);
      });
      assert.ok(ranges[0] > 5 && ranges[1] > 1);
      return { ...catalogue, ranges };
    },
    "buoyancy-centre",
  );

export function checkVisitorSkin(scene) {
  const meshes = [];
  scene.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  assert.equal(meshes.length, 1, "one mesh");
  const [mesh] = meshes;
  assert.ok(mesh.isSkinnedMesh && mesh.name === "DriftwhaleSkin");
  checkSkin(mesh);
  return mesh;
}
