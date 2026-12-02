import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { reflection, resonantPartner, walkKnot, type NpcChange } from "./reflection";
import { score, type Data, type Input, type Scores } from "./scoring";

const read = (name: string) => JSON.parse(readFileSync(resolve(process.cwd(), "../content/scoring", name), "utf8"));
const data: Data = { ...read("items.json"), ...read("npcs.json"), rules: read("rules.json") };
const all = [...data.items, ...data.tiebreakers];

const randomLog = (seed: number): Input => {
  let state = seed;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  return { playId: `play-${seed}`, log: all.map(item => ({ id: item.id, pick: next() < 0.5 ? "a" : "b" })) };
};

describe("reflection", () => {
  it("names every NPC theme-axis outcome and turns only when the final letter flips", () => {
    const base = randomLog(1);
    for (const npc of data.npcs) for (const axis of npc.themeAxes) {
      const items = data.items.filter(item => item.npc === npc.id && item.axis === axis);
      expect(items).toHaveLength(3);
      for (let mask = 0; mask < 8; mask++) {
        const opposite = items.map((_, index) => Math.floor(mask / 2 ** index) % 2 === 1);
        const log = base.log.map(entry => {
          const index = items.findIndex(item => item.id === entry.id);
          if (index < 0) return entry;
          const wanted = opposite[index] ? -Math.sign(npc.start[axis]) : Math.sign(npc.start[axis]);
          return { id: entry.id, pick: Object.keys(items[index]!.picks).find(key => Math.sign(items[index]!.picks[key]!.w[axis] ?? 0) === wanted)! };
        });
        const input = { ...base, log };
        const result = score(input, data);
        const { shift } = reflection(input, result.type, data).npcChanges[npc.id]!.find(change => change.axis === axis)!;
        expect(shift).toBe((["deepened", "steady", "wavering", "turned"] as const)[opposite.filter(Boolean).length]);
        expect(shift === "turned").toBe(Math.sign(result.npcs[npc.id]!.s[axis]) !== Math.sign(npc.start[axis]));
      }
    }
  });

  it("explains each main axis with an answer the player actually gave", () => {
    let boundaries = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const input = randomLog(seed), { type } = score(input, data), { moments } = reflection(input, type, data);
      expect(moments.map(moment => moment.axis)).toEqual(["A", "B", "C", "D"]);
      moments.forEach((moment, index) => {
        expect(input.log).toContainEqual({ id: moment.itemId, pick: moment.pick });
        const item = all.find(candidate => candidate.id === moment.itemId)!;
        expect(item.axis).toBe(moment.axis);
        if (moment.boundary) { boundaries++; expect(data.tiebreakers).toContain(item); }
        else if (data.items.includes(item)) expect(Math.sign(item.picks[moment.pick]!.w[moment.axis] ?? 0)).toBe(type[index] === "OHVG"[index] ? 1 : -1);
      });
    }
    expect(boundaries).toBeGreaterThan(0);
  });

  it("ranks values by count and breaks ties with the most recent choice", () => {
    const dilemma = (id: string, values: string[]) => ({ id, axis: "E" as const, picks: { a: { w: { E: 8 }, values } } });
    const gates = (["A", "B", "C", "D"] as const).map(axis => ({ id: `gate_${axis}`, axis, picks: { a: { w: { [axis]: 3 } } } }));
    const small: Data = { ...data, npcs: [], items: [dilemma("x", ["성취"]), dilemma("y", ["전통", "성취"]), dilemma("z", ["안전"]), dilemma("w", ["조화"])], tiebreakers: gates };
    const log = [...small.items, ...gates].map(item => ({ id: item.id, pick: "a" }));
    expect(reflection({ playId: "p", log }, "OHVG", small).topValues).toEqual(["성취", "조화", "안전"]);
  });

  it("compares the gate answers with the walk only on axes the walk settled", () => {
    const walk = (weights: Record<"A" | "B" | "C" | "D", number>): Data => ({
      ...data, npcs: [],
      items: (["A", "B", "C", "D"] as const).map(axis => ({ id: `walk_${axis}`, axis, picks: { a: { w: { [axis]: weights[axis] } }, b: { w: { [axis]: -weights[axis] } } } })),
      tiebreakers: (["A", "B", "C", "D"] as const).map(axis => ({ id: `gate_${axis}`, axis, picks: { a: { w: { [axis]: 3 } }, b: { w: { [axis]: -3 } } } })),
    });
    const align = (small: Data, picks: string) => reflection({ playId: "p", log: [...small.items, ...small.tiebreakers].map((item, index) => ({ id: item.id, pick: picks[index]! })) }, "OHVG", small).gateAlignment;
    const mixed = walk({ A: 40, B: 20, C: 8, D: 30 });
    expect(align(mixed, "aaaa" + "aaaa")).toEqual({ compared: true, matched: true });
    expect(align(mixed, "bbbb" + "bbbb")).toEqual({ compared: true, matched: true });
    // C stays under the boundary threshold, so its gate answer decides the letter and cannot diverge.
    expect(align(mixed, "aaaa" + "aaba")).toEqual({ compared: true, matched: true });
    expect(align(mixed, "aaaa" + "abab")).toEqual({ compared: true, matched: false, divergentAxis: "D", gatePole: "minus", walkPole: "plus" });
    expect(align(mixed, "abab" + "bbba")).toEqual({ compared: true, matched: false, divergentAxis: "A", gatePole: "minus", walkPole: "plus" });
    expect(align(mixed, "bbbb" + "baaa")).toEqual({ compared: true, matched: false, divergentAxis: "D", gatePole: "plus", walkPole: "minus" });
    // The threshold itself counts as settled, and equal strengths keep the axis order.
    expect(align(walk({ A: 9, B: 10, C: 10, D: 9 }), "aaaa" + "bbbb")).toEqual({ compared: true, matched: false, divergentAxis: "B", gatePole: "minus", walkPole: "plus" });
  });

  it("marks gateAlignment as uncompared when all four main axes are below the threshold", () => {
    const boundary: Data = {
      ...data, npcs: [],
      items: (["A", "B", "C", "D"] as const).map(axis => ({ id: `walk_${axis}`, axis, picks: { a: { w: { [axis]: 9 } }, b: { w: { [axis]: -9 } } } })),
      tiebreakers: (["A", "B", "C", "D"] as const).map(axis => ({ id: `gate_${axis}`, axis, picks: { a: { w: { [axis]: 3 } }, b: { w: { [axis]: -3 } } } })),
    };
    const log = [...boundary.items, ...boundary.tiebreakers].map((item, index) => ({ id: item.id, pick: index < 4 ? "a" : "b" }));
    expect(reflection({ playId: "p", log }, "OHVG", boundary).gateAlignment).toEqual({ compared: false, matched: true });
  });

  it("finds the same resonant guardian and archetype as the server for the shared fixture", () => {
    const fixture = read("golden/mirrors/resonance.json") as { cases: { name: string; s: Scores; type: string; resonantNpcId: string; resonantType: string }[]; sweep: { values: number[]; checksum: number } };
    expect(fixture.cases.length).toBeGreaterThan(0);
    for (const example of fixture.cases) expect({ name: example.name, ...resonantPartner(example.s, example.type, data) }).toEqual({ name: example.name, resonantNpcId: example.resonantNpcId, resonantType: example.resonantType });
    const { values } = fixture.sweep, pairs = ["OI", "HL", "VK", "GC"];
    let hash = 2166136261;
    for (const A of values) for (const B of values) for (const C of values) for (const D of values) for (const E of values) for (let mask = 0; mask < 16; mask++) {
      const { resonantNpcId, resonantType } = resonantPartner({ A, B, C, D, E }, pairs.map((pair, index) => pair[mask >> index & 1]).join(""), data);
      const out = `${resonantNpcId}:${resonantType}`;
      for (let index = 0; index < out.length; index++) hash = Math.imul(hash ^ out.charCodeAt(index), 16777619) >>> 0;
    }
    expect(hash).toBe(fixture.sweep.checksum);
  });

  it("derives the second mirror from the scored golden logs", () => {
    for (const [name, resonantNpcId, resonantType] of [["positive", "lumi", "IHVC"], ["negative", "echo", "OLKG"], ["balanced", "echo", "ILKC"], ["first", "lumi", "OHVG"]] as const) {
      const { s, type } = score(read(`golden/${name}.json`) as Input, data);
      expect(resonantPartner(s, type, data)).toEqual({ resonantNpcId, resonantType });
    }
  });

  it("walks to the strongest change and keeps theme-axis order on ties", () => {
    const pair = (a: NpcChange["shift"], b: NpcChange["shift"]): NpcChange[] => [{ axis: "A", shift: a }, { axis: "C", shift: b }];
    expect(walkKnot("lumi", pair("steady", "turned"))).toBe("walk_lumi_C_turned");
    expect(walkKnot("lumi", pair("deepened", "wavering"))).toBe("walk_lumi_C_wavering");
    expect(walkKnot("lumi", pair("deepened", "steady"))).toBe("walk_lumi_A_deepened");
    expect(walkKnot("lumi", pair("steady", "steady"))).toBe("walk_lumi_A_steady");
  });
});
