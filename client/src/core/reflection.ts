import type { EndingNPC } from "./play";
import { progress, type Data, type Input, type Scores } from "./scoring";

const mainAxes = ["A", "B", "C", "D"] as const;
const typeLetters = ["OI", "HL", "VK", "GC"] as const;
// The order is the last tie-break of the second mirror.
const guardians: EndingNPC[] = ["lumi", "moka", "echo", "or"];
export type MainAxis = typeof mainAxes[number];
export type NpcShift = "deepened" | "steady" | "wavering" | "turned";
export type NpcChange = { axis: MainAxis; shift: NpcShift };
export type Moment = { axis: MainAxis; itemId: string; pick: string; boundary: boolean };
export type GateAlignment = { compared: boolean; matched: boolean; divergentAxis?: MainAxis; gatePole?: "plus" | "minus"; walkPole?: "plus" | "minus" };
export type Reflection = { npcChanges: Record<string, NpcChange[]>; moments: Moment[]; topValues: string[]; gateAlignment: GateAlignment };
export type ResonantPartner = { resonantNpcId: EndingNPC; resonantType: string };

const shiftPriority: NpcShift[] = ["turned", "wavering", "deepened", "steady"];
const direction = (value: number) => value >= 0 ? 1 : -1;
const poleName = (positive: boolean) => positive ? "plus" as const : "minus" as const;

/**
 * Second mirror: the guardian and the complementary archetype that resonate with the final scores and type from `score()`.
 * ResonantPartner in server/internal/play/ending.go must return the same pair for every input;
 * content/scoring/golden/mirrors pins both.
 */
export function resonantPartner(s: Scores, type: string, data: Pick<Data, "npcs" | "rules">): ResonantPartner {
  const { rules } = data;
  let resonantNpcId: EndingNPC | undefined, best = 0, bestTheme = 0;
  for (const id of guardians) {
    const npc = data.npcs.find(candidate => candidate.id === id);
    if (!npc) continue;
    let resonance = rules.resonanceAuxWeight * s.E * direction(npc.start.E), theme = 0;
    for (const axis of mainAxes) {
      const aligned = s[axis] * direction(npc.start[axis]);
      const isTheme = npc.themeAxes.includes(axis);
      if (isTheme) theme += aligned;
      resonance += (isTheme ? rules.resonanceThemeWeight : rules.resonanceMainWeight) * aligned;
    }
    if (resonantNpcId === undefined || resonance > best || (resonance === best && theme > bestTheme)) { resonantNpcId = id; best = resonance; bestTheme = theme; }
  }
  if (resonantNpcId === undefined) throw new Error("No guardians");
  // B and C keep the player's pole. A and D take the opposite pole once the score is strong.
  const letters = [...type];
  for (const index of [0, 3] as const) {
    if (Math.abs(s[mainAxes[index]]) < rules.resonanceContrastThreshold) continue;
    const pair = typeLetters[index];
    letters[index] = letters[index] === pair[0] ? pair[1]! : pair[0]!;
  }
  return { resonantNpcId, resonantType: letters.join("") };
}

function shiftOf(start: number, current: number, step: number): NpcShift {
  const net = (current * Math.sign(start) - Math.abs(start)) / step;
  return net >= 2 ? "deepened" : net >= 0 ? "steady" : net > -2 ? "wavering" : "turned";
}

function momentFor(axis: MainAxis, pole: number, boundary: boolean, input: Input, data: Data): Moment {
  const gate = data.tiebreakers.find(item => item.axis === axis)!;
  const fromGate: Moment = { axis, itemId: gate.id, pick: input.log.find(entry => entry.id === gate.id)!.pick, boundary };
  if (boundary) return fromGate;
  let best: Moment | null = null, bestWeight = 0;
  for (const entry of input.log) {
    const item = data.items.find(candidate => candidate.id === entry.id);
    if (item?.axis !== axis) continue;
    const weight = (item.picks[entry.pick]?.w[axis] ?? 0) * pole;
    if (weight > 0 && weight >= bestWeight) { best = { axis, itemId: item.id, pick: entry.pick, boundary }; bestWeight = weight; }
  }
  return best ?? fromGate;
}

function topValues(input: Input, data: Data): string[] {
  const counts = new Map<string, { count: number; last: number }>();
  input.log.forEach((entry, index) => {
    const item = data.items.find(candidate => candidate.id === entry.id);
    for (const value of item?.picks[entry.pick]?.values ?? []) counts.set(value, { count: (counts.get(value)?.count ?? 0) + 1, last: index });
  });
  return [...counts].sort(([, a], [, b]) => b.count - a.count || b.last - a.last).slice(0, 3).map(([value]) => value);
}

/**
 * First mirror: where the self the player named at the Gate of Memory parts from the self their walk showed.
 * `s` is the 38-item score before the gate answers are added. Only axes the walk settled clearly are compared;
 * on a boundary axis the gate answer is the result itself, so it cannot diverge.
 */
function gateAlignment(s: Scores, input: Input, data: Data): GateAlignment {
  let comparedCount = 0;
  let divergent: { divergentAxis: MainAxis; gatePole: "plus" | "minus"; walkPole: "plus" | "minus" } | null = null;
  for (const axis of mainAxes) {
    if (Math.abs(s[axis]) < data.rules.tieThreshold) continue;
    const gate = data.tiebreakers.find(item => item.axis === axis);
    const pick = gate && input.log.find(entry => entry.id === gate.id)?.pick;
    if (!gate || pick === undefined) continue;
    comparedCount++;
    const gatePole = poleName((gate.picks[pick]?.w[axis] ?? 0) > 0), walkPole = poleName(s[axis] >= 0);
    if (gatePole !== walkPole && (!divergent || Math.abs(s[axis]) > Math.abs(s[divergent.divergentAxis]))) divergent = { divergentAxis: axis, gatePole, walkPole };
  }
  if (comparedCount === 0) return { compared: false, matched: true };
  return divergent ? { compared: true, matched: false, ...divergent } : { compared: true, matched: true };
}

export function npcChanges(input: Input, data: Data): Record<string, NpcChange[]> {
  const { npcs } = progress(input, data);
  return Object.fromEntries(data.npcs.map(npc => [npc.id, npc.themeAxes.map(axis => ({ axis, shift: shiftOf(npc.start[axis], npcs[npc.id]!.s[axis], data.rules.npcStep) }))]));
}

export function reflection(input: Input, type: string, data: Data): Reflection {
  const { s } = progress(input, data);
  const moments = mainAxes.map((axis, index) => momentFor(axis, type[index] === "OHVG"[index] ? 1 : -1, Math.abs(s[axis]) < data.rules.tieThreshold, input, data));
  return { npcChanges: npcChanges(input, data), moments, topValues: topValues(input, data), gateAlignment: gateAlignment(s, input, data) };
}

export function walkKnot(npcId: string, changes: NpcChange[]): string {
  const change = [...changes].sort((a, b) => shiftPriority.indexOf(a.shift) - shiftPriority.indexOf(b.shift))[0]!;
  return `walk_${npcId}_${change.axis}_${change.shift}`;
}
