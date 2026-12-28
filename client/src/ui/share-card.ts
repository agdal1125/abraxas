// Portrait image of the first result card, drawn on a canvas so it can be shared or saved without a server.
// It shows only text the result screen already shows, including the disclaimer, under the archetype's emblem.
// Other mirrors and the player's exact choices stay private.
import { archetypeEmblem, drawEmblem, type ArchetypeCode } from "./emblems";
import { drawStarGlass } from "./star-glass";
import { traitArt } from "./trait-art";

export type ShareCard = { emblem?: ArchetypeCode; title: string; first?: string; modifier: string; reading?: string; lines: string[]; valuesLabel: string; values: string; disclaimer: string };

const WIDTH = 1080, HEIGHT = 1350, FONT = "'Pretendard Variable', system-ui, sans-serif";
/**
 * Astral slate palette: a starlit night sky behind a pale slate. Text is drawn only in `ink` and `inkSoft` on `slate`,
 * `star` on `badge`, and `starlight` on the sky. share-card.test.ts keeps each of those pairs at 4.5:1 or more.
 * The mirror medallion holds no text: `glass` is the emblem's night glass, `gold` its bezel.
 */
export const SHARE_COLORS = {
  sky: ["#17142B", "#2C2352", "#4A3B7A"],
  slate: "#F6F3FC", slateEdge: "#9E8FC7", badge: "#2C2352",
  ink: "#231C35", inkSoft: "#5A4E7A", starlight: "#F6F3FC", star: "#FFE082",
  gold: "#C9A23F", teal: "#3F8C99", thread: "rgba(127, 208, 214, .7)",
  glass: ["#3D3278", "#2C2352", "#17142B"],
} as const;
const C = SHARE_COLORS;

/** Where the mirror medallion sits; the slate starts under its lower third so the two read as one object. */
export const SHARE_MEDALLION = { cx: WIDTH / 2, cy: 270, r: 206 } as const;
const NOTE = { size: 30, leading: 40 } as const;
const SLATE = { x: 80, y: 400, w: WIDTH - 160, h: 1222 - 400 } as const;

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

/** Wraps to the same number of lines as `wrapText`, at the narrowest width that keeps them, so no line is left with one word. */
function balancedText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  let rows = wrapText(text, maxWidth, measure);
  for (let width = maxWidth - 20; rows.length > 1 && width > maxWidth / 2; width -= 20) {
    const tighter = wrapText(text, width, measure);
    if (tighter.length > rows.length) break;
    rows = tighter;
  }
  return rows;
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
  // Nebula glows sit behind the medallion; the wordmark at the bottom keeps the plain gradient behind it.
  for (const [cx, cy, radius, rgb, alpha] of [[170, 160, 520, "139, 111, 168", .32], [940, 420, 460, "74, 124, 137", .26], [540, 300, 380, "255, 224, 130", .1]] as const) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, `rgba(${rgb}, ${alpha})`); glow.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  // Fixed seed: every card gets the same sky. No star is drawn behind the wordmark.
  let seed = 20261201;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < 120; i++) {
    const px = 16 + next() * (WIDTH - 32), py = 16 + next() * (HEIGHT - 32), size = next(), tone = next();
    if (py > 1240 && Math.abs(px - WIDTH / 2) < 200) continue;
    if (py > SLATE.y - 30 && py < SLATE.y + SLATE.h + 40 && px > SLATE.x - 24 && px < SLATE.x + SLATE.w + 24) continue;
    if (size > .88) { star(ctx, px, py, 8 + size * 8, tone > .5 ? C.star : C.starlight); continue; }
    ctx.globalAlpha = .35 + tone * .55; ctx.beginPath(); ctx.arc(px, py, 1.2 + size * 2.2, 0, Math.PI * 2); ctx.fillStyle = C.starlight; ctx.fill(); ctx.globalAlpha = 1;
  }
  constellation(ctx, [[96, 1296], [176, 1262], [262, 1304], [322, 1272]]);
  constellation(ctx, [[WIDTH - 96, 1296], [WIDTH - 176, 1262], [WIDTH - 262, 1304], [WIDTH - 322, 1272]]);
}

/** Light stops behind the slate. All sixteen mirrors use the same rays. */
function drawRays(ctx: CanvasRenderingContext2D): void {
  const { cx, cy, r } = SHARE_MEDALLION;
  ctx.save();
  ctx.translate(cx, cy);
  const halo = ctx.createRadialGradient(0, 0, r, 0, 0, r + 154);
  halo.addColorStop(0, "#FFF2B8DD"); halo.addColorStop(.3, "#76E8FF75"); halo.addColorStop(1, "#9771FF00");
  ctx.fillStyle = halo; ctx.fillRect(-cx, -cy, WIDTH, HEIGHT);
  for (let i = 0; i < 32; i++) {
    const reach = r + (i % 8 === 0 ? 186 : i % 2 ? 72 : 125);
    ctx.globalAlpha = i % 2 ? .28 : .72;
    ctx.beginPath(); ctx.moveTo(-3, -r); ctx.lineTo(0, -reach); ctx.lineTo(3, -r);
    ctx.fillStyle = i % 2 ? C.starlight : C.star; ctx.fill();
    if (i % 4 === 0) star(ctx, 0, -reach, 12, C.star);
    ctx.rotate(Math.PI / 16);
  }
  ctx.restore();
}

/** The mirror: a night glass in a slate and gold bezel with the emblem inside. */
function drawMedallion(ctx: CanvasRenderingContext2D, emblem: ArchetypeCode | undefined): void {
  const { cx, cy, r } = SHARE_MEDALLION;
  const ring = (radius: number, fill: string | CanvasGradient) => { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
  const bezel = ctx.createLinearGradient(cx - r / 2, cy - r, cx + r / 2, cy + r);
  bezel.addColorStop(0, "#FFF2BC"); bezel.addColorStop(.35, C.gold); bezel.addColorStop(.62, "#FFF9DE"); bezel.addColorStop(1, C.gold);
  ring(r + 24, C.slateEdge); ring(r + 20, bezel); ring(r + 12, C.badge); ring(r + 5, bezel);
  const glass = ctx.createRadialGradient(cx, cy - r * .3, 0, cx, cy, r);
  glass.addColorStop(0, C.glass[0]); glass.addColorStop(.46, C.glass[1]); glass.addColorStop(1, C.glass[2]);
  ring(r, glass);
  if (emblem && archetypeEmblem(emblem)) {
    drawStarGlass(ctx, emblem, cx, cy, r * 2);
    drawEmblem(ctx, emblem, cx, cy, r * 2);
  }
  star(ctx, cx, cy - r - 16, 20, C.badge, 1); star(ctx, cx, cy - r - 16, 18, C.star);
}

export function drawShareCard(ctx: CanvasRenderingContext2D, card: ShareCard, wordmark?: HTMLImageElement): void {
  drawSky(ctx);
  drawRays(ctx);

  const { x, y, w, h } = SLATE, pad = 68, inner = w - pad * 2, left = x + pad;
  cutBox(ctx, x, y + 14, w, h, 30, C.slateEdge); cutBox(ctx, x, y, w, h, 30, C.slate);
  // Constellation frame: a thin gold line inside the slate with a star on each cut corner.
  cutLine(ctx, x + 18, y + 18, w - 36, h - 36, 22, C.gold, 2);
  for (const [px, py] of [[x + 29, y + 29], [x + w - 29, y + 29], [x + 29, y + h - 29], [x + w - 29, y + h - 29]] as const) { star(ctx, px, py, 13, C.slate, 1); star(ctx, px, py, 10, C.gold); }
  drawMedallion(ctx, card.emblem);

  const font = (size: number, weight: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const width = (value: string) => ctx.measureText(value).width;
  const text = (value: string, size: number, weight: number, color: string, tx: number, ty: number, align: CanvasTextAlign = "left") => {
    font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(value, tx, ty);
  };

  // The archetype name is the largest text on the card. A long (English) name shrinks, then wraps onto two lines.
  let titleSize = 68; font(titleSize, 800);
  while (titleSize > 48 && width(card.title) > inner) { titleSize -= 2; font(titleSize, 800); }
  const titleRows = width(card.title) > inner ? wrapText(card.title, inner, width) : [card.title];

  // Still about 10px once the image is scaled to a 360px screen.
  font(NOTE.size, 500);
  const note = balancedText(card.disclaimer, inner, width), noteBase = y + h - 54;
  const top = SHARE_MEDALLION.cy + SHARE_MEDALLION.r + 30;

  // The body is laid out once per type scale without painting, so a long result still ends above the disclaimer.
  // The two illustrated rows share a height so a longer phrase never pushes its neighbor out of alignment.
  const emblem = card.emblem && archetypeEmblem(card.emblem);
  const body = (scale: number, paint: boolean): number => {
    const u = (px: number) => Math.round(px * scale);
    const divider = (at: number) => { if (!paint) return; ctx.fillStyle = C.slateEdge; ctx.fillRect(left + inner * .22, at - 1, inner * .56, 2); star(ctx, WIDTH / 2, at, u(14), C.slate, 1); star(ctx, WIDTH / 2, at, u(9), C.teal, 1); };
    let cursor = top + u(28);
    if (card.first) {
      // A first-run header too wide for one line breaks at its separator, so each line reads on its own.
      font(u(26), 600);
      const rows = width(card.first) <= inner ? [card.first] : card.first.split(" · ").flatMap(part => balancedText(part, inner, width));
      rows.forEach((row, i) => { if (i) cursor += u(34); if (paint) text(row, u(26), 600, C.inkSoft, WIDTH / 2, cursor, "center"); });
      cursor += u(8);
    }
    for (const row of titleRows) { cursor += Math.round(titleSize * 1.14); if (paint) text(row, titleSize, 800, C.ink, WIDTH / 2, cursor, "center"); }
    cursor += u(26);
    font(u(32), 800);
    const badgeW = width(card.modifier) + u(60), badgeH = u(58), badgeX = (WIDTH - badgeW) / 2;
    if (paint) {
      cutBox(ctx, badgeX, cursor + 6, badgeW, badgeH, 12, C.slateEdge); cutBox(ctx, badgeX, cursor, badgeW, badgeH, 12, C.badge);
      text(card.modifier, u(32), 800, C.star, WIDTH / 2, cursor + u(40), "center");
    }
    cursor += badgeH + u(18);
    if (card.reading) {
      font(u(36), 600);
      for (const row of balancedText(card.reading, inner, width)) {
        cursor += u(46);
        if (paint) text(row, u(36), 600, C.ink, WIDTH / 2, cursor, "center");
      }
      cursor += u(26);
    }
    const spacing = u(14), tileWidth = (inner - spacing) / 2;
    font(u(32), 700);
    const traits = card.lines.map(line => balancedText(line, tileWidth - u(105), width));
    const tileHeight = u(22) + Math.max(2, ...traits.map(rows => rows.length)) * u(40);
    if (paint) traits.forEach((rows, index) => {
      const tx = left + (index % 2) * (tileWidth + spacing);
      const ty = cursor + Math.floor(index / 2) * (tileHeight + spacing);
      const icon = emblem && index < 4 ? traitArt(emblem, index) : null;
      cutBox(ctx, tx, ty, tileWidth, tileHeight, u(14), icon?.tint ?? "#E9E2FF");
      const center = ty + tileHeight / 2;
      if (icon) icon.draw(ctx, tx + u(14), center - u(30), u(60));
      else star(ctx, tx + u(44), center, u(16), C.gold);
      const baseline = center + u(11) - (rows.length - 1) * u(40) / 2;
      rows.forEach((row, i) => text(row, u(32), 700, C.ink, tx + u(88), baseline + i * u(40)));
    });
    cursor += Math.ceil(traits.length / 2) * (tileHeight + spacing) + u(14);
    divider(cursor);
    cursor += u(49);
    font(u(26), 600); const labelW = width(card.valuesLabel), gap = u(18);
    font(u(34), 700); const valuesW = width(card.values);
    if (labelW + gap + valuesW <= inner) {
      const start = WIDTH / 2 - (labelW + gap + valuesW) / 2;
      if (paint) { text(card.valuesLabel, u(26), 600, C.inkSoft, start, cursor); text(card.values, u(34), 700, C.ink, start + labelW + gap, cursor); }
      cursor += u(54);
    } else {
      if (paint) text(card.valuesLabel, u(26), 600, C.inkSoft, WIDTH / 2, cursor, "center");
      cursor += u(46);
      font(u(34), 700);
      for (const row of wrapText(card.values, inner, width)) { if (paint) text(row, u(34), 700, C.ink, WIDTH / 2, cursor, "center"); cursor += u(46); }
    }

    return cursor - u(36);
  };
  const limit = noteBase - (note.length - 1) * NOTE.leading - NOTE.size - 20;
  let scale = 1;
  while (scale > .6 && body(scale, false) > limit) scale -= .04;
  body(scale, true);

  note.forEach((row, i) => text(row, NOTE.size, 500, C.inkSoft, WIDTH / 2, noteBase - (note.length - 1 - i) * NOTE.leading, "center"));
  if (wordmark?.naturalWidth) ctx.drawImage(wordmark, WIDTH / 2 - 116, HEIGHT - 90, 232, 64);
  else text("Abraxas", 40, 800, C.starlight, WIDTH / 2, HEIGHT - 52, "center");
}

/** The page the player is on, without query or hash: the link a friend opens to start their own run. */
export const gameUrl = (): string => location.href.split(/[?#]/)[0]!;
/** The words that go out with a share: the player's line, then the game link. */
export const shareMessage = (text: string, url = gameUrl()): string => `${text}\n${url}`;

async function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<null>(resolve => { timer = setTimeout(resolve, ms, null); })]);
  } finally { clearTimeout(timer); }
}

/**
 * Waits while a card is made. The font wait is generous because the card is prepared before anyone asks for it. A share
 * must still open its sheet inside the tap's activation window, while a download can wait for the whole render.
 */
const FONT_MS = 2000, SHARE_MS = 800, SAVE_MS = 6000;

export async function renderShareCard(ctx: CanvasRenderingContext2D, card: ShareCard): Promise<void> {
  const { emblem: _emblem, ...words } = card;
  const sample = Object.values(words).flat().join("") + "Abraxas";
  const fonts = [500, 600, 700, 800].map(weight => document.fonts?.load(`${weight} 40px ${FONT}`, sample));
  // Reuse the title art within the font deadline. Missing artwork must not block sharing.
  const wordmark = typeof Image === "undefined" ? undefined : new Image();
  if (wordmark) wordmark.src = new URL("./wordmark.svg", import.meta.url).href;
  await within(Promise.allSettled([...fonts, wordmark?.decode?.()]), FONT_MS);
  drawShareCard(ctx, card, wordmark);
}

async function cardFile(card: ShareCard): Promise<File | null> {
  const canvas = document.createElement("canvas"); canvas.width = WIDTH; canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d"); if (!ctx) return null;
  await renderShareCard(ctx, card);
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/png"));
  return blob && new File([blob], "abraxas.png", { type: "image/png" });
}

// One card at a time, keyed by everything drawn on it: another result or language replaces it.
let prepared: { key: string; file: Promise<File | null> } | null = null;

function preparedFile(card: ShareCard): Promise<File | null> {
  const key = JSON.stringify(card);
  if (prepared?.key === key) return prepared.file;
  const entry = { key, file: cardFile(card) };
  prepared = entry;
  // A failed render is forgotten so the next tap tries again.
  const forget = () => { if (prepared === entry) prepared = null; };
  entry.file.then(file => { if (!file) forget(); }, forget);
  return entry.file;
}

/** Starts making the card image as the first mirror opens, so a later share or save finds it ready. */
export function prepareShareCard(card: ShareCard): void { void preparedFile(card); }

/** Opens the native share sheet with the card image where the device allows files, and with the words and link alone elsewhere. */
export async function shareResultCard(card: ShareCard, text: string, current = () => true): Promise<void> {
  const payload: ShareData = { text: shareMessage(text) };
  // An image that is still being made must not consume the whole transient user activation window.
  try {
    if (navigator.canShare) {
      const file = await within(preparedFile(card), SHARE_MS);
      if (file && current() && navigator.canShare({ files: [file], text: payload.text })) payload.files = [file];
    }
  } catch { /* Some browsers throw when probing file support. The words and link still work. */ }
  if (!current()) return;
  try { await navigator.share(payload); } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
  }
}

/** Saves the card image as a file. */
export async function saveResultCard(card: ShareCard, current = () => true): Promise<void> {
  const file = await within(preparedFile(card), SAVE_MS);
  // An encoder that never answers must not block the next attempt.
  if (!file) prepared = null;
  if (!current()) return;
  if (!file) throw new Error("Could not create the result image");
  const link = document.createElement("a"), url = URL.createObjectURL(file);
  link.href = url; link.download = file.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Copies the game link. Where the clipboard is missing or refused (in-app browsers), the link is shown in a prompt
 * titled `manualLabel` so the player can copy it by hand. Returns whether the clipboard took it.
 */
export async function copyGameLink(manualLabel: string, url = gameUrl(), current = () => true): Promise<boolean> {
  try { await navigator.clipboard.writeText(url); return true; } catch { /* Fall through to the manual prompt. */ }
  if (current()) window.prompt(manualLabel, url);
  return false;
}
