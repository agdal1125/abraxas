import "./minigames.css";
import { boardClock } from "./board-clock";
import { sfx } from "./sfx";
import { aligned, gauge, inZone, scrambled, seeded, sequence, shelfHint, shuffledOrder, sorted, swap, turn } from "../core/minigames";

// One round of an errand minigame. `clear` fires once when the round is won; the caller saves progress
// and renders the next round. The element the player should tap next carries data-solve, so the
// manual E2E scenario can play it the way a person would.
export type MinigameKind = "ribbons" | "oven" | "shelf" | "gears";
export type MinigameCopy = { title: string; howto: string; watch: string; yourTurn: string; retry: string; cleared: string; action: string; early: string; late: string; stone?: string; marks: string[]; marksField?: string[]; round: string };
export type Round = { kind: MinigameKind; index: number; rounds: number; label?: string; variant?: string };
// round.variant "field" (lumi_04 = b) swaps the ribbon bows for a pinecone and leaves; order, length and tones stay the same.
export type Controls = { auto: string; close: string; onAuto: () => void; onClose: () => void };

export const MINIGAME_ROUNDS = 3;
const RIBBONS = ["pink", "yellow", "mint", "lilac"] as const;
const OVEN_ZONE = [.62, .8] as const;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// Static, trusted markup only: the art below never contains player or server text.
const art = (className: string, markup: string): HTMLElement => { const node = document.createElement("span"); node.className = className; node.setAttribute("aria-hidden", "true"); node.innerHTML = markup; return node; };

export function minigameBoard(round: Round, copy: MinigameCopy, controls: Controls, clear: () => void, boardClass = "resident-board"): HTMLElement {
  const board = document.createElement("div"); board.className = `panel ${boardClass} minigame minigame-${round.kind}`;
  board.setAttribute("role", "dialog"); board.setAttribute("aria-label", copy.title);
  const heading = document.createElement("p"); heading.className = "minigame-heading";
  heading.textContent = `${copy.title} · ${copy.round.replace("{n}", String(round.index + 1)).replace("{total}", String(round.rounds))}${round.label ? ` · ${round.label}` : ""}`;
  const status = document.createElement("p"); status.className = "minigame-status"; status.setAttribute("role", "status"); status.textContent = copy.howto;
  const stage = document.createElement("div"); stage.className = "minigame-stage";
  const footer = document.createElement("div"); footer.className = "minigame-footer";
  const clock = boardClock(board);
  let done = false;
  // Also block repeat taps during the short success pose, before the next round is saved.
  board.addEventListener("click", event => {
    if (done || !clock.active()) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  function finish() { done = true; clock.stop(); }
  const win = () => {
    finish();
    sfx.cleared(); status.textContent = copy.cleared; board.classList.add("is-cleared");
    stage.inert = footer.inert = true;
    clock.after(650, clear);
  };
  const auto = document.createElement("button"); auto.textContent = controls.auto; auto.onclick = () => { finish(); controls.onAuto(); };
  const close = document.createElement("button"); close.textContent = controls.close; close.onclick = () => { finish(); controls.onClose(); };
  footer.append(auto, close);
  board.append(heading, status, stage, footer);
  stage.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey || done) return;
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const pieces = Array.from(stage.querySelectorAll<HTMLButtonElement>("button:enabled"));
    const index = pieces.findIndex(button => button === event.target);
    if (index < 0 || pieces.length < 2) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? pieces.length - 1
      : (index + (event.key === "ArrowLeft" ? -1 : 1) + pieces.length) % pieces.length;
    pieces[next]!.focus();
  });
  ({ ribbons, oven, shelf, gears })[round.kind](stage, status, copy, round, win, clock);
  return board;
}

// Starts focus on the play area, never on the skip button: the ribbons are disabled while they play back.
export function focusMinigame(board: HTMLElement): void {
  const target = board.querySelector<HTMLElement>(".minigame-stage button:not(:disabled)");
  if (target) { target.focus(); return; }
  board.tabIndex = -1; board.focus();
}

type Game = (stage: HTMLElement, status: HTMLElement, copy: MinigameCopy, round: Round, win: () => void, clock: ReturnType<typeof boardClock>) => void;

// A faceted four-point starlight prism: two bright and two shadow facets around a constellation core.
const BOW = `<svg viewBox="0 0 64 64"><path class="light" d="M32 6 22 26 32 32Z"/><path class="dark" d="M32 6 42 26 32 32Z"/><path class="light" d="M58 32 38 22 32 32Z"/><path class="dark" d="M58 32 38 42 32 32Z"/><path class="dark" d="M32 58 22 38 32 32Z"/><path class="light" d="M32 58 42 38 32 32Z"/><path class="dark" d="M6 32 26 22 32 32Z"/><path class="light" d="M6 32 26 42 32 32Z"/><path class="rim" d="M32 6 42 26 58 32 42 38 32 58 22 38 6 32 22 26Z"/><path class="knot" d="M32 25 39 32 32 39 25 32Z"/><path class="core" d="M32 29 35 32 32 35 29 32Z"/></svg>`;
// Field pieces for lumi_04 = b: one star pinecone, then three moon leaves, in the same four slots with the same rim and core.
const CONE = `<svg viewBox="0 0 64 64"><path class="light" d="M32 6 14 20 14 46 32 60Z"/><path class="dark" d="M32 6 50 20 50 46 32 60Z"/><path class="knot" d="M16 24 32 30 48 24 48 27 32 33 16 27Z"/><path class="knot" d="M16 35 32 41 48 35 48 38 32 44 16 38Z"/><path class="rim" d="M32 6 50 20 50 46 32 60 14 46 14 20Z"/><path class="core" d="M32 11 35 15 32 19 29 15Z"/></svg>`;
const LEAF = `<svg viewBox="0 0 64 64"><path class="light" d="M32 4 12 30 32 52Z"/><path class="dark" d="M32 4 52 30 32 52Z"/><path class="knot" d="M30.5 46h3v14h-3Z"/><path class="rim" d="M32 4 52 30 32 52 12 30Z"/><path class="core" d="M32 24 36 30 32 36 28 30Z"/></svg>`;
// Lumi: watch the ribbons light up, then tap them back in the same order. A garland fills one pennant per correct tap.
const ribbons: Game = (stage, status, copy, round, win, clock) => {
  const field = round.variant === "field", marks = field ? copy.marksField ?? copy.marks : copy.marks;
  if (field) stage.dataset.look = "field";
  const order = sequence(RIBBONS, 3 + round.index, seeded(101 + round.index));
  const garland = document.createElement("div"); garland.className = "garland"; garland.setAttribute("aria-hidden", "true");
  const flags = order.map(() => { const flag = document.createElement("span"); flag.className = "pennant"; garland.append(flag); return flag; });
  const row = document.createElement("div"); row.className = "ribbon-row";
  const buttons = RIBBONS.map((color, i) => { const b = document.createElement("button"); b.className = `ribbon ribbon-${color}`; b.dataset.ribbon = color; b.setAttribute("aria-label", marks[i] ?? color); b.append(art("ribbon-art", field ? (i === 0 ? CONE : LEAF) : BOW)); row.append(b); return b; });
  stage.append(garland, row);
  const board = stage.parentElement!;
  let step = 0;
  const mark = () => { for (const b of buttons) delete b.dataset.solve; if (step < order.length) buttons[RIBBONS.indexOf(order[step]!)]!.dataset.solve = "1"; };
  const fill = () => flags.forEach((flag, i) => { flag.className = i < step ? `pennant ribbon-${order[i]}` : "pennant"; });
  const lock = () => {
    if (row.contains(document.activeElement)) board.focus({ preventScroll: true });
    for (const b of buttons) { b.disabled = true; delete b.dataset.solve; }
  };
  const show = (intro = false) => {
    step = 0; fill(); lock();
    const beat = reducedMotion() ? 900 : 650, lead = intro ? 2200 : 0;
    if (intro) clock.after(lead - 300, () => { status.textContent = copy.watch; });
    else status.textContent = copy.watch;
    order.forEach((color, i) => {
      const index = RIBBONS.indexOf(color), b = buttons[index]!, at = lead + beat * i + 300;
      clock.after(at, () => { b.classList.add("lit"); sfx.ribbon(index); });
      clock.after(at + beat * .6, () => b.classList.remove("lit"));
    });
    clock.after(lead + beat * order.length + 300, () => {
      for (const b of buttons) b.disabled = false;
      status.textContent = copy.yourTurn; mark();
      if (document.activeElement === board) focusMinigame(board);
    });
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (RIBBONS[i] !== order[step]) {
      sfx.wrong(); status.textContent = copy.retry; garland.classList.add("shake"); lock();
      clock.after(400, () => garland.classList.remove("shake"));
      clock.after(700, () => show());
      return;
    }
    b.classList.add("lit"); sfx.ribbon(i); clock.after(200, () => b.classList.remove("lit"));
    step++; fill(); mark(); if (step === order.length) win();
  }));
  show(true);
};

// Dream-sweet silhouettes for each round's hearth warming, matching the 3D crafts: faceted dream seed,
// round cloud puff, star-blossom crystal.
const BREAD: Record<string, string> = {
  walnut: `<path class="crust" d="M28 17h24l7 13-7 13H28l-7-13Z"/><path class="score" d="M28 17l6 13-6 13M52 17l-6 13 6 13M34 30h12"/>`,
  roll: `<g class="crust"><circle cx="28" cy="33" r="9"/><circle cx="52" cy="33" r="9"/><circle cx="40" cy="27" r="12"/><path d="M22 36h36l-3 7H25Z"/></g><path class="score" d="M33 24q7-5 14 0"/>`,
  flower: `<g class="crust"><polygon points="40,12 46,24 40,30 34,24"/><polygon points="56,22 48,33 40,30 46,24"/><polygon points="52,42 40,38 40,30 48,33"/><polygon points="28,42 32,33 40,30 40,38"/><polygon points="24,22 34,24 40,30 32,33"/></g><circle class="score-dot" cx="40" cy="30" r="3.5"/>`,
};
// Cool moonlit seed -> warm golden starlight -> deep amber -> smoky nebula violet.
const DOUGH: [number, [number, number, number]][] = [[0, [228, 222, 246]], [.62, [255, 206, 98]], [.8, [236, 152, 64]], [1, [104, 82, 128]]];
function crust(value: number): string {
  const upper = DOUGH.findIndex(([at]) => at >= value), [b, to] = DOUGH[Math.max(upper, 1)]!, [a, from] = DOUGH[Math.max(upper, 1) - 1]!;
  const t = b === a ? 0 : (value - a) / (b - a);
  return `rgb(${from.map((c, i) => Math.round(c + (to[i]! - c) * t)).join(" ")})`;
}
// Pomu: stop the hearth needle inside the golden resonance band as the dream-seed warms.
const oven: Game = (stage, status, copy, round, win, clock) => {
  // A faceted moonstone shrine arch on a night plinth, with a crystal keystone and star seams instead of bricks.
  const box = art("oven", `<svg viewBox="0 0 160 96"><path class="plinth" d="M6 86h148v10H6Z"/><path class="brick" d="M14 88V44L34 20 62 10h36l28 10 20 24v44Z"/><path class="brick-shade" d="M80 10h18l28 10 20 24v44H124V54L114 38 98 31 80 30Z"/><path class="brick-line" d="M14 44 34 20 62 10h36l28 10 20 24M14 70h22M124 70h22"/><path class="seam-star" d="M24 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="seam-star" d="M136 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="mouth" d="M36 88V54L46 38 62 31h36l16 7 10 16v34Z"/><path class="keystone" d="M80 6l9 9-9 12-9-12Z"/><g class="bread" transform="translate(40 40)">${BREAD[round.variant ?? "walnut"] ?? BREAD.walnut}</g></svg>`);
  const bar = document.createElement("div"); bar.className = "oven-bar";
  const zone = document.createElement("span"); zone.className = "oven-zone"; zone.style.left = `${OVEN_ZONE[0] * 100}%`; zone.style.width = `${(OVEN_ZONE[1] - OVEN_ZONE[0]) * 100}%`;
  const needle = document.createElement("span"); needle.className = "oven-needle"; bar.append(zone, needle);
  const button = document.createElement("button"); button.className = "oven-action"; button.textContent = copy.action;
  const controls = document.createElement("div"); controls.className = "oven-controls"; controls.append(bar, button);
  stage.append(box, controls);
  const bread = box.querySelector<SVGGElement>(".bread")!;
  const period = (reducedMotion() ? 3.2 : 2.2) - round.index * .2;
  let value = 0, inside = false;
  clock.animate(ms => {
    value = gauge(ms / 1000, period);
    // A soft tick as the needle enters the band gives an audio cue for the timing.
    if (inZone(value, OVEN_ZONE) !== inside) { inside = !inside; if (inside) sfx.ovenTick(); }
    needle.style.left = `${value * 100}%`; bread.style.setProperty("--crust", crust(value));
    if (inZone(value, OVEN_ZONE)) button.dataset.solve = "1"; else delete button.dataset.solve;
  });
  button.addEventListener("click", () => { if (inZone(value, OVEN_ZONE)) { sfx.ovenDing(); win(); } else { sfx.ovenThud(); status.textContent = value < OVEN_ZONE[0] ? copy.early : copy.late; } });
};

// Echo: swap books until their spine marks run in order. Taller books carry later marks, so the finished row steps up.
const shelf: Game = (stage, status, copy, round, win) => {
  let order = shuffledOrder(4 + Math.min(round.index, 1), seeded(211 + round.index)), picked: number | null = null;
  const case_ = document.createElement("div"); case_.className = "bookcase";
  const row = document.createElement("div"); row.className = "shelf-row"; case_.append(row); stage.append(case_);
  // Slots own the buttons. Swapping their contents keeps keyboard focus and the
  // accessibility tree anchored to the same place on the shelf.
  const slots = order.map((_, spot) => {
    const b = document.createElement("button");
    const plate = document.createElement("span"); plate.className = "book-plate";
    const bands = document.createElement("span"); bands.className = "book-bands"; bands.setAttribute("aria-hidden", "true");
    b.append(bands, plate); row.append(b);
    b.onclick = () => {
      if (picked === null) { picked = spot; sfx.bookTok(); render(); return; }
      if (picked !== spot) { order = swap(order, picked, spot); sfx.bookSwap(); }
      picked = null; render(); if (sorted(order)) win();
    };
    return { b, plate };
  });
  const render = () => {
    const hint = shelfHint(order);
    order.forEach((book, spot) => {
      const { b, plate } = slots[spot]!;
      b.className = `book book-${book % 4}`; b.style.setProperty("--height", `${78 + book * 6}px`);
      plate.textContent = copy.marks[book] ?? String(book + 1);
      b.setAttribute("aria-label", (copy.stone ?? "{n}").replace("{n}", plate.textContent));
      b.setAttribute("aria-pressed", String(picked === spot)); b.classList.toggle("in-place", book === spot);
      if (hint && spot === (picked === null ? hint[0] : picked === hint[0] ? hint[1] : hint[0])) b.dataset.solve = "1";
      else delete b.dataset.solve;
    });
  };
  render();
};

// An eight-tooth orrery wheel: faceted teeth, a bronze rim, cross spokes and one bright key tooth that must point up to the arrow.
const GEAR = `<svg viewBox="-34 -34 68 68"><g class="gear-body">${Array.from({ length: 8 }, (_, i) => `<path class="tooth${i === 0 ? " key" : ""}" d="M-7-20-4.5-32h9L7-20Z" transform="rotate(${i * 45})"/>`).join("")}<circle class="rim" r="22"/><circle class="face" r="16"/><path class="spoke" d="M-15-2h30v4h-30ZM-2-15h4v30h-4Z"/><path class="hub" d="M0-7 7 0 0 7-7 0Z"/></g></svg>`;
// Or: turn each gear until its bright tooth points up to the arrow.
const gears: Game = (stage, status, copy, round, win) => {
  let rotations = scrambled(2 + round.index, seeded(307 + round.index));
  const row = document.createElement("div"); row.className = "gear-row"; stage.append(row);
  const buttons = rotations.map((_, i) => {
    const b = document.createElement("button"); b.className = "gear"; b.setAttribute("aria-label", `${copy.marks[i] ?? i + 1}`);
    b.append(art("gear-arrow", "▼"), art("gear-art", GEAR));
    b.onclick = () => { rotations = turn(rotations, i); if (rotations[i] === 0) sfx.gearSet(); else sfx.gearClick(); paint(); if (aligned(rotations)) win(); };
    row.append(b); return b;
  });
  // Rotation accumulates so a quarter turn from 270° keeps spinning forward instead of snapping back.
  const spins = rotations.map(value => value);
  const paint = () => buttons.forEach((b, i) => {
    const value = rotations[i]!;
    while (spins[i]! % 4 !== value) spins[i] = spins[i]! + 1;
    b.style.setProperty("--turn", String(spins[i]));
    b.classList.toggle("set", value === 0);
    if (value !== 0) b.dataset.solve = "1"; else delete b.dataset.solve;
  });
  paint();
};
