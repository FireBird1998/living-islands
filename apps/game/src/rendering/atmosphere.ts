import { type DirectionalLight, Vector2, Vector3 } from "three";

export const wind = new Vector2(0.9, -0.44);
export function atmosphere(sun: DirectionalLight) {
  return {
    seconds: { value: 0 },
    wake: { value: new Vector3(0, 0, 0) },
    breeze: { value: wind },
    sunlight: {
      value: new Vector3()
        .subVectors(sun.position, sun.target.position)
        .normalize(),
    },
  };
}
export type Atmosphere = ReturnType<typeof atmosphere>;
