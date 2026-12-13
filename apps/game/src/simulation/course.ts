import type { Scenario } from "./scenario.ts";

export const trees = [
  [-3.6, 0, 2.8],
  [-3, -1.8, 4.2],
  [-2, -2.9, 2.45],
  [3.6, -1.3, 3.6],
  [4, 0.1, 1.9],
  [-2.7, 2.55, 1.4],
] as const;

export const floor = { sides: 12, radius: 5, depth: 0.32 };

export function archParts([x, y, z]: Scenario["entities"][number]["position"]) {
  const blocks = [];
  for (const side of [-1, 1]) {
    const px = x + side * 1.1;
    blocks.push(
      { color: 0x978b7a, x: px, y: y + 0.22, z, w: 0.86, h: 0.44, d: 0.91 },
      { color: 0xe0c9a4, x: px, y: y + 1.42, z, w: 0.55, h: 2.1, d: 0.6 },
      { color: 0x926039, x: px, y: y + 2.18, z, w: 0.64, h: 0.16, d: 0.68 },
    );
  }
  blocks.push(
    { color: 0xe4ceab, x, y: y + 2.67, z, w: 3.45, h: 0.5, d: 0.9 },
    { color: 0x65994e, x, y: y + 2.98, z, w: 3.55, h: 0.16, d: 1 },
  );
  return blocks;
}
