import { describe, expect, it } from "vitest";
import { ARCHETYPE_CODES, EMBLEM_KEYS, FIGURE_RADIUS, archetypeEmblem, drawEmblem, emblemShape, emblemSvg } from "./emblems";
import ko from "../../../content/i18n/ko/ui.json";

const lineLength = (key: (typeof EMBLEM_KEYS)[number]) => {
  const { nodes, edges } = emblemShape(key);
  return edges.reduce((sum, [a, b]) => sum + Math.hypot(nodes[a]!.x - nodes[b]!.x, nodes[a]!.y - nodes[b]!.y), 0);
};

describe("emblems", () => {
  it("has one emblem for every archetype the result screen can name", () => {
    expect([...ARCHETYPE_CODES].sort()).toEqual(Object.keys(ko.result.archetypes).sort());
    for (const code of ARCHETYPE_CODES) expect(archetypeEmblem(code)).toBe(code);
    expect(archetypeEmblem("XXXX")).toBeNull();
  });

  it("draws the same emblem for the same key and a different one for every key", () => {
    const svgs = EMBLEM_KEYS.map(key => emblemSvg(key));
    expect(EMBLEM_KEYS.map(key => emblemSvg(key))).toEqual(svgs);
    expect(new Set(svgs).size).toBe(EMBLEM_KEYS.length);
    const figures = EMBLEM_KEYS.map(key => JSON.stringify(emblemShape(key).nodes));
    expect(new Set(figures).size).toBe(EMBLEM_KEYS.length);
  });

  it("gives every emblem the same weight: star and line counts, three bright stars, one size, similar ink", () => {
    for (const key of EMBLEM_KEYS) {
      const { nodes, edges, dust } = emblemShape(key);
      expect(nodes.length, key).toBeGreaterThanOrEqual(11);
      expect(nodes.length, key).toBeLessThanOrEqual(14);
      expect(edges.length, key).toBeGreaterThanOrEqual(11);
      expect(edges.length, key).toBeLessThanOrEqual(14);
      expect(nodes.filter(node => node.bright).length, key).toBe(3);
      expect(dust.length, key).toBe(14);
      const reach = Math.max(...nodes.map(node => Math.hypot(node.x - 100, node.y - 100)));
      // Each figure is centred on its bounding box and scaled to the same circle, so the farthest star lands near it.
      expect(reach, key).toBeGreaterThan(FIGURE_RADIUS - 1);
      expect(reach, key).toBeLessThan(FIGURE_RADIUS * 1.42);
    }
    const lengths = EMBLEM_KEYS.map(lineLength);
    expect(Math.max(...lengths) / Math.min(...lengths)).toBeLessThan(1.6);
  });

  it("uses one palette and shows no letters or codes", () => {
    const colours = (svg: string) => [...new Set(svg.match(/#[0-9A-F]{6}/gi))].sort();
    const palette = colours(emblemSvg("OHVG"));
    for (const key of EMBLEM_KEYS) {
      const svg = emblemSvg(key);
      expect(colours(svg), key).toEqual(palette);
      expect(svg).not.toMatch(/<text|[OI][HL][VK][GC]|ideal/);
    }
    expect(emblemSvg("ILKC", ko.result.archetypes.ILKC)).toContain(`<title>${ko.result.archetypes.ILKC}</title>`);
    expect(emblemSvg("ILKC")).toContain(`aria-hidden="true"`);
  });

  it("draws on a canvas with the same stars as the SVG", () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, { get: (_target, key: string) => (...args: unknown[]) => { calls.push(key); return args; }, set: () => true });
    drawEmblem(ctx as unknown as CanvasRenderingContext2D, "OHKC", 540, 300, 400);
    const { nodes } = emblemShape("OHKC");
    // Frame stars, bright stars and the small stars of the figure are each filled once.
    expect(calls.filter(call => call === "fill").length).toBeGreaterThan(nodes.length + 4);
    expect(calls).toContain("ellipse");
  });
});
