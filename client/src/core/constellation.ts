import type { Data, Input } from "./scoring";
import type { MainAxis, Moment } from "./reflection";

export type Star = { x: number; y: number; z: number; strand: number };
export type Sky = { stars: Star[]; edges: [number, number][] };
export type Echo = { axis: MainAxis; earlier: number; gate: number; boundary: boolean; apart: boolean };

const guardians = ["lumi", "moka", "echo", "or"];
const turn = 2 * Math.PI;

/**
 * A local drawing, not an identity or a score. The visit order rotates the four
 * petals. Each answer bends a single star in the drawing; neither option makes
 * it bigger or brighter. The plate contains no item strings, names or play ID.
 * A complete, confirmed walk is required even for the first frame.
 */
export function constellation(log: Input["log"], data: Data): Sky | null {
  const entries = [...data.items, ...data.tiebreakers];
  if (log.length !== entries.length || new Set(log.map(row => row.id)).size !== entries.length) return null;
  const strands: number[][] = Array.from({ length: 6 }, () => []);
  const visits: string[] = [], stars: Star[] = [], edges: Sky["edges"] = [];
  const petal = [[-.29, .33], [-.36, .58], [-.16, .86], [.11, .91], [.34, .65], [.26, .39]] as const;
  for (const [i, row] of log.entries()) {
    const item = entries.find(candidate => candidate.id === row.id);
    if (!item || !Object.hasOwn(item.picks, row.pick)) return null;
    const strand = item.npc ? guardians.indexOf(item.npc) : data.tiebreakers.includes(item) ? 4 : 5;
    const nodes = strands[strand];
    if (!nodes) return null;
    const n = nodes.length;
    // Alternate the handedness across the glass, keeping geometry independent of scoring weights.
    const bend = (row.pick === "a" ? -1 : 1) * Math.sign(Math.cos(i * 2.38));
    let angle: number, radius: number;
    if (strand < 4) {
      if (!visits.includes(item.npc!)) visits.push(item.npc!);
      const anchor = petal[n];
      if (!anchor) return null;
      angle = visits.indexOf(item.npc!) * Math.PI / 2 + anchor[0] + .096 * bend;
      radius = anchor[1] + .056 * bend * Math.sin(i * 1.8);
    } else if (strand === 4) {
      angle = n * Math.PI / 2 + bend * .22; radius = .155 + .028 * bend;
    } else {
      angle = turn * (n + .18 * bend) / 14; radius = 1.085 + .064 * bend;
    }
    angle += .27;
    stars.push({ x: Math.sin(angle) * radius, y: Math.cos(angle) * radius, z: .16 * Math.cos(angle * 3) + bend * .084, strand });
    if (n) edges.push([nodes[n - 1]!, i]);
    nodes.push(i);
  }
  const heart = strands[4]!;
  if (heart.length !== 4 || visits.length !== 4 || strands[5]!.length !== 14) return null;
  for (const [n, npc] of visits.entries()) {
    const leaf = strands[guardians.indexOf(npc)]!;
    edges.push([heart[n]!, leaf[0]!], [leaf[5]!, heart[n]!]);
  }
  for (const ring of [heart, strands[5]!]) edges.push([ring.at(-1)!, ring[0]!]);
  return { stars, edges };
}

/**
 * Put two specific choices side by side. On a boundary the Gate settled the
 * result, so deliberately find an earlier scene on the other side. This is
 * evidence for reflection, never a second scoring pass.
 */
export function echoes(log: Input["log"], moments: Moment[], data: Data): Echo[] {
  return moments.flatMap(moment => {
    const axis = moment.axis;
    const question = data.tiebreakers.find(item => item.axis === axis);
    const gate = log.findIndex(entry => entry.id === question?.id);
    if (!question || gate < 0) return [];
    const answer = question.picks[log[gate]!.pick]?.w[axis];
    if (!answer) return [];
    const weight = (i: number) => data.items.find(item => item.axis === axis && item.id === log[i]?.id)?.picks[log[i]!.pick]?.w[axis] ?? 0;
    let earlier = log.findIndex(entry => entry.id === moment.itemId);
    if (earlier === gate || earlier < 0 || !weight(earlier)) earlier = log.findIndex((_, i) => weight(i) * answer < 0);
    if (earlier < 0) earlier = log.findIndex((_, i) => weight(i) !== 0);
    if (earlier < 0) return [];
    return [{ axis, earlier, gate, boundary: moment.boundary, apart: answer * weight(earlier) < 0 }];
  });
}
