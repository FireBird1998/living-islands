import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";

// Temporary articulated scale figure. Its feet sit at the controller's origin.
export function makeWalker() {
  const root = new Group();
  const round = new SphereGeometry(0.5, 12, 8);
  const box = new BoxGeometry();
  const coat = new MeshStandardMaterial({ color: 0xdd5025, flatShading: true });
  const dark = new MeshStandardMaterial({ color: 0x173849, flatShading: true });
  const yellow = new MeshStandardMaterial({
    color: 0xffbd34,
    flatShading: true,
  });
  const leather = new MeshStandardMaterial({
    color: 0x784435,
    flatShading: true,
  });
  const pale = new MeshStandardMaterial({ color: 0xffefca, flatShading: true });
  function part(
    parent: Group,
    material: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    shape: SphereGeometry | BoxGeometry = round,
  ) {
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = true;
    parent.add(mesh);
  }
  const torso = new Group();
  root.add(torso);
  part(torso, coat, 0, 0.64, 0, 0.58, 0.69, 0.46);
  part(torso, yellow, 0, 1.08, 0, 0.67, 0.64, 0.63);
  part(torso, dark, 0, 1.05, -0.17, 0.54, 0.43, 0.36);
  part(torso, coat, 0, 0.88, 0, 0.65, 0.16, 0.6);
  part(torso, leather, 0, 0.66, 0.24, 0.38, 0.4, 0.19, box);
  part(torso, yellow, 0, 0.72, 0.345, 0.12, 0.1, 0.03, box);
  const limbs = [-1, 1].map((side) => {
    part(torso, pale, side * 0.095, 1.08, -0.344, 0.052, 0.095, 0.046);
    const arm = new Group();
    arm.position.set(side * 0.282, 0.8, 0);
    torso.add(arm);
    part(arm, coat, 0, -0.13, 0, 0.18, 0.37, 0.17);
    part(arm, dark, 0, -0.305, 0, 0.15, 0.17, 0.14);
    const leg = new Group();
    leg.position.set(side * 0.128, 0.44, 0);
    root.add(leg);
    part(leg, dark, 0, -0.16, 0, 0.2, 0.41, 0.21);
    part(leg, leather, 0, -0.347, -0.04, 0.22, 0.19, 0.32);
    return { arm, leg, side };
  });
  let phase = 0,
    air = 0;
  return {
    root,
    animate(distance: number, grounded: boolean, dt = 1 / 60, reduced = false) {
      air += ((grounded ? 0 : 1) - air) * (1 - Math.exp(-23 * dt));
      phase += distance * 5;
      const swing = distance > 0.0001 ? Math.sin(phase) : 0;
      torso.position.y = reduced ? 0 : 0.03 * Math.abs(swing) * (1 - air);
      for (const { side, arm, leg } of limbs) {
        arm.rotation.x = -side * swing * 0.61 * (1 - air);
        arm.rotation.z = side * (0.11 + 1.04 * air);
        leg.rotation.x = side * (swing * 0.69 * (1 - air) + 0.45 * air);
      }
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [box, round, coat, dark, yellow, leather, pale])
        resource.dispose();
    },
  };
}
