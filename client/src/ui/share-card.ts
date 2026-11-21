// Portrait image of the first result card, drawn on a canvas so it can be shared or saved without a server.
// It shows only text the result screen already shows, including the disclaimer.
export type ShareCard = { title: string; first?: string; modifier: string; lines: string[]; valuesLabel: string; values: string; disclaimer: string };

const WIDTH = 1080, HEIGHT = 1350, FONT = "'Pretendard Variable', system-ui, sans-serif";
const PAPER = "#F6EAD0", PAPER_EDGE = "#C9B48C", WOOD = "#5D3A24", WOOD_EDGE = "#3A2315", WOOD_TEXT = "#FFF4DC", PLANK = "#C8743A", PLANK_EDGE = "#8A4A20", PLANK_TEXT = "#2A1608", INK = "#3B2A22", INK_SOFT = "#776253", MARKER = "#FFD23F";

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

function cutBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number, fill: string): void {
  ctx.beginPath();
  ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut); ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h); ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

export function drawShareCard(ctx: CanvasRenderingContext2D, card: ShareCard): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#EAE3F7"); sky.addColorStop(.4, "#D8D0F0"); sky.addColorStop(.74, "#F3D5C5"); sky.addColorStop(1, "#94D2CB");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const x = 80, y = 150, w = WIDTH - 160, h = 1010, pad = 72, inner = w - pad * 2;
  cutBox(ctx, x, y + 14, w, h, 30, PAPER_EDGE); cutBox(ctx, x, y, w, h, 30, PAPER);
  const text = (value: string, size: number, weight: number, color: string, tx: number, ty: number, align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(value, tx, ty);
  };

  // Title sign overlaps the top edge of the paper like the in-game signpost.
  // A long title (English) shrinks until the sign fits inside the paper.
  let titleSize = 52; const signMax = w - 80;
  ctx.font = `800 ${titleSize}px ${FONT}`;
  while (titleSize > 32 && ctx.measureText(card.title).width + 120 > signMax) { titleSize -= 2; ctx.font = `800 ${titleSize}px ${FONT}`; }
  const signW = Math.min(signMax, Math.max(620, ctx.measureText(card.title).width + 120)), signH = 116, signX = (WIDTH - signW) / 2, signY = y - 58;
  cutBox(ctx, signX, signY + 10, signW, signH, 18, WOOD_EDGE); cutBox(ctx, signX, signY, signW, signH, 18, WOOD);
  text(card.title, titleSize, 800, WOOD_TEXT, WIDTH / 2, signY + 58 + titleSize * .35, "center");

  let cursor = y + 150;
  if (card.first) { text(card.first, 30, 600, INK_SOFT, WIDTH / 2, cursor, "center"); cursor += 56; }
  ctx.font = `800 40px ${FONT}`;
  const badgeW = ctx.measureText(card.modifier).width + 72;
  cutBox(ctx, (WIDTH - badgeW) / 2, cursor - 44 + 8, badgeW, 76, 12, PLANK_EDGE); cutBox(ctx, (WIDTH - badgeW) / 2, cursor - 44, badgeW, 76, 12, PLANK);
  text(card.modifier, 40, 800, PLANK_TEXT, WIDTH / 2, cursor + 8, "center");
  cursor += 130;

  for (const line of card.lines) {
    ctx.font = `700 44px ${FONT}`;
    const rows = wrapText(line, inner - 56, value => ctx.measureText(value).width);
    ctx.save(); ctx.translate(x + pad + 14, cursor - 15); ctx.rotate(Math.PI / 4); ctx.fillStyle = PLANK_EDGE; ctx.fillRect(-11, -8, 22, 22); ctx.fillStyle = MARKER; ctx.fillRect(-11, -11, 22, 22); ctx.restore();
    for (const row of rows) { text(row, 44, 700, INK, x + pad + 56, cursor); cursor += 60; }
    cursor += 26;
  }

  cursor += 10; ctx.fillStyle = PAPER_EDGE; ctx.fillRect(x + pad, cursor - 30, inner, 4); cursor += 40;
  text(card.valuesLabel, 30, 600, INK_SOFT, x + pad, cursor); cursor += 58;
  ctx.font = `700 40px ${FONT}`;
  for (const row of wrapText(card.values, inner, value => ctx.measureText(value).width)) { text(row, 40, 700, INK, x + pad, cursor); cursor += 54; }

  ctx.font = `500 26px ${FONT}`;
  const note = wrapText(card.disclaimer, inner, value => ctx.measureText(value).width);
  note.forEach((row, i) => text(row, 26, 500, INK_SOFT, WIDTH / 2, y + h - 56 - (note.length - 1 - i) * 36, "center"));
  text("Abraxas", 44, 800, WOOD, WIDTH / 2, HEIGHT - 86, "center");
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
