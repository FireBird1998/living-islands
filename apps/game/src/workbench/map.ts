import type { Entity, Scenario } from "../simulation/scenario.ts";
import type { FirstLight } from "../world/first-light.ts";

export function drawMap(
  svg: SVGSVGElement,
  scene: Scenario | FirstLight,
  seed: number,
) {
  svg.replaceChildren();
  const grove = "landmarks" in scene ? scene : null;
  const scale = grove ? 8 : 105;
  const point = (entity: Entity) => [
    270 + entity.position[0] * scale,
    (grove ? 375 : 325) + entity.position[2] * scale,
  ];
  function add(type: string, attrs: Record<string, string | number>) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", type);
    for (const [key, value] of Object.entries(attrs))
      node.setAttribute(key, String(value));
    svg.append(node);
    return node;
  }
  if (grove) {
    // Dots visualize the population, not final terrain placement.
    let state = seed;
    const random = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
    const [x, y] = point(grove.forest);
    for (let i = 0; i < grove.forest.count; i++) {
      const angle = random() * 2 * Math.PI;
      const radius = 90 * Math.sqrt(random());
      add("circle", {
        cx: x + Math.cos(angle) * radius,
        cy: y + Math.sin(angle) * radius,
        r: 4 + random() * 5,
        fill: "#62b799",
        opacity: 0.44,
      });
    }
    add("text", {
      x: x - 48,
      y: y + 115,
    }).textContent = `${grove.forest.count} trees`;
  }
  const route = grove ? Object.values(grove.landmarks) : scene.entities;
  add("polyline", {
    points: route.map((entity) => point(entity).join(",")).join(" "),
    stroke: "#eacc92",
    fill: "none",
    "stroke-width": 2,
    "stroke-dasharray": "6 6",
  });
  for (const entity of route) {
    const [cx, cy] = point(entity);
    const spawn = entity.kind === "spawn";
    if (spawn) add("circle", { cx, cy, r: 17, fill: "#f7c373", opacity: 0.24 });
    add("circle", {
      cx,
      cy,
      r: 7,
      fill: spawn ? "#f7c373" : "#a2ead0",
      stroke: "#102123",
      "stroke-width": 2,
    });
    add("text", { x: cx + 18, y: cy + 5 }).textContent = entity.id;
  }
}
