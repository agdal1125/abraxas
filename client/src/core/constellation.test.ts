import { expect, it } from "vitest";
import { data } from "../content";
import { reflection } from "./reflection";
import { constellation, echoes } from "./constellation";

const rows = [...data.items, ...data.tiebreakers];
const log = rows.map(({ id }) => ({ id, pick: "a" }));

it("never builds a private drawing from missing, repeated or unconfirmed options", () => {
  expect(constellation([], data)).toBeNull();
  expect(constellation(log.slice(0,-1), data)).toBeNull();
  expect(constellation([...log.slice(1), log[1]!], data)).toBeNull();
  expect(constellation([{ id: log[0]!.id, pick: "?" }, ...log.slice(1)], data)).toBeNull();
});

it("gives every confirmed choice one equal star without exposing the actual words or identifiers", () => {
  const sky = constellation(log, data)!;
  expect(sky.stars.length).toBe(42);
  expect(constellation(structuredClone(log), data)).toEqual(sky);
  expect(JSON.stringify(sky)).not.toMatch(/pick|gate|prologue|echo/);
  expect(new Set(sky.edges.flat()).size).toBe(42);
  log.forEach((_, i) => {
    const other = constellation(log.map((row, j) => j === i ? { ...row, pick: "b" } : row), data)!;
    const changed = other.stars.filter((s, j) => s.x !== sky.stars[j]!.x || s.y !== sky.stars[j]!.y);
    expect(changed).toHaveLength(1);
    expect(other.edges).toEqual(sky.edges);
  });
});

it("keeps each of the 42 stars distinct on the flat map for either choice at either end", () => {
  const layouts = ["a", "b"].map(pick => constellation(log.map(({ id }) => ({ id, pick })), data)!.stars);
  // A node depends only on its own pick. Testing the four endpoint combinations
  // per pair covers mixed answers too, for any rotation of a guardian's petal.
  let closest = Infinity;
  for (const first of layouts) {
    for (const second of layouts) {
      first.forEach((p, i) => {
        for (const q of second.slice(0, i)) closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y));
      });
    }
  }
  // The reader projects one sky unit to 39% of the disc. Lit stars are 8% wide.
  expect(closest * 39).toBeGreaterThan(9);
  expect(Math.max(...layouts.flat().map(({ x, y }) => Math.hypot(x, y))) * 39).toBeLessThan(45);
});

it("arranges the petals in the order in which the guardians were visited", () => {
  const order = ["or", "lumi", "moka", "echo"];
  const reordered = [...log].sort((a, b) => order.indexOf(a.id.split("_")[0]!) - order.indexOf(b.id.split("_")[0]!));
  const original = constellation(log, data)!;
  const changed = constellation(reordered, data)!;
  expect(Math.sign(changed.stars[reordered.findIndex(e => e.id === "lumi_01")]!.x)).not.toBe(Math.sign(original.stars[3]!.x));
});

it("pairs a real earlier situation with its own gate, including walks at a boundary", () => {
  for (let seed = 0; seed < 56; seed++) {
    const answers = log.map(({ id }, i) => ({ id, pick: Math.sin(seed * 13 + i * .3) > 0 ? "b" : "a" }));
    const result = reflection({ playId: "local", log: answers }, "OHVG", data);
    const pairs = echoes(answers, result.moments, data);
    expect(pairs).toHaveLength(4);
    pairs.forEach(pair => {
      const m = rows[pair.earlier]!, gate = rows[pair.gate]!;
      expect(m.axis).toBe(gate.axis);
      expect(pair.earlier).toBeLessThan(38);
      expect(pair.gate).toBeGreaterThanOrEqual(38);
      const w = (i: number) => rows[i]!.picks[answers[i]!.pick]!.w[pair.axis]!;
      expect(pair.apart).toBe(w(pair.earlier) * w(pair.gate) < 0);
      if (pair.boundary) expect(pair.apart).toBe(true);
    });
  }
});
