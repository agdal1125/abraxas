import { SphereGeometry } from "three";
import { describe, expect, it } from "vitest";
import { sculptActor } from "./turn-figures";
import { MAX_TRIANGLES, refine } from "./turn-refine";
import { plan } from "./turn-refine-plan";

const sphere = () => new SphereGeometry(1, 12, 8);

describe("actor refinement", () => {
  it("rounds a coarse ball without moving its sculpted vertices or opening its seam", () => {
    const source = sphere(), before = source.getAttribute("position"), sculpted = before.count;
    const curves = plan(source, [{ start: 0, end: sculpted }]);
    const ball = refine(sphere(), [], curves), p = ball.getAttribute("position"), index = ball.index!.array;
    expect(index.length / 3).toBeGreaterThan(MAX_TRIANGLES - 3);
    expect(index.length / 3).toBeLessThanOrEqual(MAX_TRIANGLES);
    expect(p.array.slice(0, 3 * sculpted)).toEqual(before.array);
    for (let i = 0; i < p.count; i++) expect(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))).toBeCloseTo(1, 1);
    // Every edge has a neighbour running the other way, including where the seam doubles its vertices.
    const place = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e5) + 0).join();
    const edges = new Set<string>();
    for (let i = 0; i < index.length; i++) edges.add(place(index[i]!) + "|" + place(index[i % 3 === 2 ? i - 2 : i + 1]!));
    for (const edge of edges) expect(edges.has(edge.split("|").reverse().join("|"))).toBe(true);
  });

  it("keeps every limb in one run of vertices that still covers its sculpted ones", () => {
    const figure = sculptActor("char-c"), plain = sculptActor("char-c");
    const curves = plan(plain.finish(), plain.spans), sculpted = plain.finish().getAttribute("position");
    const fine = figure.finish(curves).getAttribute("position");
    figure.limbs.forEach(({ start, end }, i) => {
      const from = plain.limbs[i]!, size = from.end - from.start;
      expect(end - start).toBeGreaterThanOrEqual(size);
      expect(fine.array.slice(3 * start, 3 * (start + size))).toEqual(sculpted.array.slice(3 * from.start, 3 * from.end));
    });
  });
});
