// The same small illustrations accompany each behavior on screen and in the exported card.
import type { ArchetypeCode } from "./emblems";

const ink = "#30254F", cream = "#FFFCED", gold = "#FFCE54", coral = "#FF897E", violet = "#AF9BFF", mint = "#54D5C4";
const tints = ["#FFE1CE", "#E9E2FF", "#CEF5EA", "#FFEDB9"];
type Layer = [fill: string, path: string, stroke?: string];
const art: Record<string, Layer[]> = {
  O: [ // Three lights sharing an orbit
    [mint, "M3 28Q3 19 11 19T19 28L19 36Q11 40 3 34Z"],
    [violet, "M29 28Q29 19 37 19T45 28L45 34Q37 40 29 36Z"],
    [gold, "M13 30Q13 16 24 16Q35 16 35 30V38Q24 44 13 38Z"],
    ["none", "M8 26v2m5-2v2m21-2v2m5-2v2M20 26v3m8-3v3m-6 4q2 2 4 0"],
    [cream, "M24 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"],
  ],
  I: [ // Moon and a single star
    [gold, "M29 5A19 19 0 1 0 43 29A15 15 0 0 1 29 5Z"],
    [cream, "M35 7l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"],
    ["none", "M10 25q2 4 5 1m3 2q2 4 5 1m-9 4q2 2 4 1"],
    ["none", "M10 19Q12 13 18 11", cream],
  ],
  H: [ // Heart cupped in a palm
    [coral, "M23 29C21 27 8 20 8 12A8 8 0 0 1 23 9A8 8 0 0 1 38 12C38 20 25 27 23 29Z"],
    ["none", "M12 13q0-4 4-4", cream],
    [cream, "M5 29Q10 23 19 26L28 29Q32 30 30 34L40 26Q45 24 45 29L32 41Q28 44 23 42L11 38 5 40Z"],
    ["none", "M30 34L20 32"],
    [violet, "M2 27l6-2 5 15-7 3Z"],
  ],
  L: [ // Balance
    [gold, "M22 13H26V37H22ZM15 37H33L37 42H11Z"],
    ["none", "M10 14H38M3 28L10 14 17 28M31 28L38 14 45 28"],
    [mint, "M2 27H18Q17 34 10 34T2 27ZM30 27H46Q45 34 38 34T30 27Z"],
    [cream, "M24 3L31 12 24 21 17 12Z"],
  ],
  V: [ // Folded paper in flight
    [cream, "M3 19L45 4 31 44 20 30 13 39 14 25Z"],
    [mint, "M14 25L45 4 20 30 13 39Z"],
    [gold, "M20 30L45 4 31 44Z"],
    ["none", "M4 30l4-3m-3 14 3-4m11 5 3-4"],
  ],
  K: [ // A bookmarked page
    [violet, "M3 11Q14 8 24 14Q34 8 45 11V40Q33 37 24 43Q15 37 3 40Z"],
    [cream, "M6 6Q16 5 24 10Q32 5 42 6V34Q32 33 24 38Q15 33 6 34Z"],
    ["none", "M24 10V38M11 14l8 2m-8 5 8 2m-8 5 5 1"],
    [coral, "M30 8L37 6V24L33.5 21 30 25Z"],
  ],
  G: [ // A shooting star
    [coral, "M26 12Q11 19 3 45Q16 33 34 28Z"],
    ["none", "M12 35L26 22", cream],
    [gold, "M32 3L36 13 46 16 38 23 38 34 29 28 18 32 21 21 15 13 26 12Z"],
    ["none", "M28 15l3-4", cream],
    ["none", "M6 23l6-6m9 24 7-4"],
  ],
  C: [ // A shield around a star
    [mint, "M24 3Q31 10 42 10V20Q42 36 24 45Q6 36 6 20V10Q17 10 24 3Z"],
    [cream, "M24 10Q30 15 37 15Q37 31 24 39Q11 31 11 15Q18 15 24 10Z"],
    [gold, "M24 14L27 21 34 24 27 27 24 34 21 27 14 24 21 21Z"],
  ],
};

export function traitArt(code: ArchetypeCode, index: number) {
  const layers = art[code[index]!]!;
  return {
    tint: tints[index]!,
    svg: () => `<svg aria-hidden="true" viewBox="0 0 48 48" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">${layers.map(([fill, d, stroke = ink]) => `<path fill="${fill}" stroke="${stroke}" d="${d}"/>`).join("")}</svg>`,
    draw(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
      if (typeof Path2D === "undefined") return;
      ctx.save(); ctx.translate(x, y); ctx.scale(size / 48, size / 48);
      ctx.lineWidth = 2.1; ctx.lineJoin = ctx.lineCap = "round";
      for (const [fill, d, stroke = ink] of layers) {
        const path = new Path2D(d);
        if (fill !== "none") { ctx.fillStyle = fill; ctx.fill(path); }
        ctx.strokeStyle = stroke; ctx.stroke(path);
      }
      ctx.restore();
    },
  };
}
