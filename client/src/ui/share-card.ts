// Portrait image of the first result card, drawn on a canvas so it can be shared or saved without a server.
// It shows only text the result screen already shows, including the disclaimer.
// mirrorSummary carries one line each for the second and third mirror. Never pass the wording of a choice the
// player picked ("the moment we saw it"): a shared choice text would contaminate another player's first run.
export type ShareCard = { title: string; first?: string; modifier: string; lines: string[]; valuesLabel: string; values: string; mirrorSummary?: string[]; disclaimer: string };

const WIDTH = 1080, HEIGHT = 1350, FONT = "'Pretendard Variable', system-ui, sans-serif";
/**
 * Astral slate palette: a starlit night sky behind a pale slate. Text is drawn only in `ink` and `inkSoft` on `slate`,
 * `starlight` on `plaque` and on the sky, and `star` on `badge`. share-card.test.ts keeps each of those pairs at 4.5:1 or more.
 */
export const SHARE_COLORS = {
  sky: ["#17142B", "#2C2352", "#4A3B7A"],
  slate: "#F6F3FC", slateEdge: "#9E8FC7", plaque: "#17142B", badge: "#2C2352",
  ink: "#231C35", inkSoft: "#5A4E7A", starlight: "#F6F3FC", star: "#FFE082",
  gold: "#C9A23F", teal: "#3F8C99", thread: "rgba(127, 208, 214, .7)",
} as const;
const C = SHARE_COLORS;

/** Greedy wrap that breaks at spaces and falls back to characters for a word wider than the line. */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = []; let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) { line = joined; continue; }
    if (line) lines.push(line);
    line = "";
    for (const char of word) { if (line && measure(line + char) > maxWidth) { lines.push(line); line = char; } else line += char; }
  }
  if (line) lines.push(line);
  return lines;
}

function cutPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number): void {
  ctx.beginPath();
  ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut); ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h); ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut);
  ctx.closePath();
}
function cutBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number, fill: string): void {
  cutPath(ctx, x, y, w, h, cut); ctx.fillStyle = fill; ctx.fill();
}
function cutLine(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number, stroke: string, width: number): void {
  cutPath(ctx, x, y, w, h, cut); ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
}
/** Diamond star with pinched sides; `waist` 1 gives a plain diamond. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, waist = .38): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, reach = i % 2 ? r * waist * Math.SQRT1_2 : r;
    const px = cx + Math.sin(angle) * reach, py = cy - Math.cos(angle) * reach;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function constellation(ctx: CanvasRenderingContext2D, nodes: [number, number][]): void {
  ctx.beginPath();
  nodes.forEach(([px, py], i) => { if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.strokeStyle = C.thread; ctx.lineWidth = 2; ctx.stroke();
  nodes.forEach(([px, py], i) => star(ctx, px, py, i % 2 ? 9 : 13, i % 2 ? C.starlight : C.star));
}

function drawSky(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, C.sky[0]); sky.addColorStop(.55, C.sky[1]); sky.addColorStop(1, C.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Nebula glows stay in the upper sky so the wordmark at the bottom keeps the plain gradient behind it.
  for (const [cx, cy, radius, rgb, alpha] of [[170, 210, 520, "139, 111, 168", .3], [940, 520, 460, "74, 124, 137", .26]] as const) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, `rgba(${rgb}, ${alpha})`); glow.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  // Fixed seed: every card gets the same sky. No star is drawn behind the wordmark.
  let seed = 20261201;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < 110; i++) {
    const px = 16 + next() * (WIDTH - 32), py = 16 + next() * (HEIGHT - 32), size = next(), tone = next();
    if (py > 1175 && Math.abs(px - WIDTH / 2) < 210) continue;
    if (size > .88) { star(ctx, px, py, 8 + size * 8, tone > .5 ? C.star : C.starlight); continue; }
    ctx.globalAlpha = .35 + tone * .55; ctx.beginPath(); ctx.arc(px, py, 1.2 + size * 2.2, 0, Math.PI * 2); ctx.fillStyle = C.starlight; ctx.fill(); ctx.globalAlpha = 1;
  }
  constellation(ctx, [[96, 1262], [176, 1222], [262, 1270], [322, 1236]]);
  constellation(ctx, [[WIDTH - 96, 1262], [WIDTH - 176, 1222], [WIDTH - 262, 1270], [WIDTH - 322, 1236]]);
}

export function drawShareCard(ctx: CanvasRenderingContext2D, card: ShareCard): void {
  drawSky(ctx);

  const x = 80, y = 150, w = WIDTH - 160, h = 1010, pad = 72, inner = w - pad * 2, left = x + pad;
  cutBox(ctx, x, y + 14, w, h, 30, C.slateEdge); cutBox(ctx, x, y, w, h, 30, C.slate);
  // Constellation frame: a thin gold line inside the slate with a star on each cut corner.
  cutLine(ctx, x + 18, y + 18, w - 36, h - 36, 22, C.gold, 2);
  for (const [px, py] of [[x + 29, y + 29], [x + w - 29, y + 29], [x + 29, y + h - 29], [x + w - 29, y + h - 29]] as const) { star(ctx, px, py, 13, C.slate, 1); star(ctx, px, py, 10, C.gold); }

  const font = (size: number, weight: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const width = (value: string) => ctx.measureText(value).width;
  const text = (value: string, size: number, weight: number, color: string, tx: number, ty: number, align: CanvasTextAlign = "left") => {
    font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(value, tx, ty);
  };

  // Title plaque overlaps the top edge of the slate. A long title (English) shrinks until the plaque fits inside the slate.
  let titleSize = 52; const plaqueMax = w - 80;
  font(titleSize, 800);
  while (titleSize > 32 && width(card.title) + 120 > plaqueMax) { titleSize -= 2; font(titleSize, 800); }
  const plaqueW = Math.min(plaqueMax, Math.max(620, width(card.title) + 120)), plaqueH = 116, plaqueX = (WIDTH - plaqueW) / 2, plaqueY = y - 58;
  cutBox(ctx, plaqueX, plaqueY + 10, plaqueW, plaqueH, 18, C.slateEdge); cutBox(ctx, plaqueX, plaqueY, plaqueW, plaqueH, 18, C.plaque);
  cutLine(ctx, plaqueX + 8, plaqueY + 8, plaqueW - 16, plaqueH - 16, 12, C.gold, 2);
  star(ctx, plaqueX + 34, plaqueY + plaqueH / 2, 11, C.star); star(ctx, plaqueX + plaqueW - 34, plaqueY + plaqueH / 2, 11, C.star);
  text(card.title, titleSize, 800, C.starlight, WIDTH / 2, plaqueY + 58 + titleSize * .35, "center");

  font(26, 500);
  const note = wrapText(card.disclaimer, inner, width), noteBase = y + h - 62;
  const mirrors = (card.mirrorSummary ?? []).filter(Boolean);

  // The body is laid out once per type scale without painting, so a long result still ends above the disclaimer.
  const body = (scale: number, paint: boolean): number => {
    const u = (px: number) => Math.round(px * scale);
    const divider = (at: number) => { if (!paint) return; ctx.fillStyle = C.slateEdge; ctx.fillRect(left, at - 1, inner, 3); star(ctx, WIDTH / 2, at, u(15), C.slate, 1); star(ctx, WIDTH / 2, at, u(10), C.teal, 1); };
    let cursor = y + 96 + u(54);
    if (card.first) { if (paint) text(card.first, u(30), 600, C.inkSoft, WIDTH / 2, cursor, "center"); cursor += u(56); }
    font(u(40), 800);
    const badgeW = width(card.modifier) + u(72), badgeX = (WIDTH - badgeW) / 2;
    if (paint) {
      cutBox(ctx, badgeX, cursor - u(44) + 8, badgeW, u(76), 12, C.slateEdge); cutBox(ctx, badgeX, cursor - u(44), badgeW, u(76), 12, C.badge);
      text(card.modifier, u(40), 800, C.star, WIDTH / 2, cursor + u(8), "center");
    }
    cursor += u(130);

    for (const line of card.lines) {
      font(u(44), 700);
      const rows = wrapText(line, inner - u(56), width);
      if (paint) { star(ctx, left + u(16), cursor - u(15), u(17), C.gold); star(ctx, left + u(16), cursor - u(15), u(11), C.star); }
      for (const row of rows) { if (paint) text(row, u(44), 700, C.ink, left + u(56), cursor); cursor += u(60); }
      cursor += u(26);
    }

    cursor += u(10); divider(cursor - u(30)); cursor += u(40);
    if (paint) text(card.valuesLabel, u(30), 600, C.inkSoft, left, cursor);
    cursor += u(58);
    font(u(40), 700);
    for (const row of wrapText(card.values, inner, width)) { if (paint) text(row, u(40), 700, C.ink, left, cursor); cursor += u(54); }

    if (mirrors.length) {
      cursor += u(16); divider(cursor - u(30)); cursor += u(34);
      for (const line of mirrors) {
        font(u(34), 600);
        const rows = wrapText(line, inner - u(44), width);
        if (paint) star(ctx, left + u(12), cursor - u(12), u(11), C.teal, 1);
        for (const row of rows) { if (paint) text(row, u(34), 600, C.ink, left + u(44), cursor); cursor += u(46); }
        cursor += u(12);
      }
    }
    return cursor - u(40);
  };
  const limit = noteBase - (note.length - 1) * 36 - 26 - 24;
  let scale = 1;
  while (scale > .6 && body(scale, false) > limit) scale -= .04;
  body(scale, true);

  note.forEach((row, i) => text(row, 26, 500, C.inkSoft, WIDTH / 2, noteBase - (note.length - 1 - i) * 36, "center"));
  text("Abraxas", 44, 800, C.starlight, WIDTH / 2, HEIGHT - 86, "center");
}

/** Shares the card as an image where the device can, and saves it as a file everywhere else. */
export async function shareResultCard(card: ShareCard, text: string): Promise<void> {
  const canvas = document.createElement("canvas"); canvas.width = WIDTH; canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  await Promise.all([500, 600, 700, 800].map(weight => document.fonts?.load(`${weight} 40px ${FONT}`, Object.values(card).flat().join("") + "Abraxas"))).catch(() => {});
  drawShareCard(ctx, card);
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const file = new File([blob], "abraxas.png", { type: "image/png" });
  if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); } catch { /* The player closed the share sheet. */ }
    return;
  }
  const link = document.createElement("a"), url = URL.createObjectURL(blob);
  link.href = url; link.download = file.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
