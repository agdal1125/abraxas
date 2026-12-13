import "./minigames.css";
import { boardClock } from "./board-clock";
import { edgeArt, hearthArt, POINTER, ribbonArt, STONE, WHEEL } from "./minigame-art";
import { sfx } from "./sfx";
import { aligned, gauge, inZone, scrambled, seeded, sequence, shelfHint, shuffledOrder, sorted, swap, turn } from "../core/minigames";

// One round of an errand minigame. `clear` fires once when the round is won; the caller saves progress
// and renders the next round. The element the player should tap next carries data-solve, so the
// manual E2E scenario can play it the way a person would.
export type MinigameKind = "ribbons" | "oven" | "shelf" | "gears";
export type MinigameCopy = { title: string; howto: string; watch: string; yourTurn: string; retry: string; cleared: string; action: string; early: string; late: string; stone?: string; marks: string[]; marksField?: string[]; directions?: string[]; round: string };
export type Round = { kind: MinigameKind; index: number; rounds: number; label?: string; variant?: string };
// round.variant "field" (lumi_04 = b) swaps the ribbon bows for a pinecone and leaves; order, length and tones stay the same.
export type Controls = { auto: string; close: string; onAuto: () => void; onClose: () => void };

export const MINIGAME_ROUNDS = 3;
const RIBBONS = ["pink", "yellow", "mint", "lilac"] as const;
const OVEN_ZONE = [.62, .8] as const;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// Static SVG only, never interpolate player or server text.
const art = (className: string, markup: string): HTMLElement => { const node = document.createElement("span"); node.className = className; node.setAttribute("aria-hidden", "true"); node.innerHTML = markup; return node; };

type Prompt = "howto" | "watch" | "yourTurn" | "retry" | "cleared" | "early" | "late";
type Say = (prompt: Prompt, note?: string) => void;
type Labels = { game: MinigameCopy; puzzle: Pick<Controls, "auto" | "close"> };
const focusedPiece = new WeakMap<HTMLElement, HTMLButtonElement>();

export function minigameBoard(round: Round, initial: MinigameCopy, controls: Controls, clear: () => void, boardClass = "resident-board") {
  // Timed callbacks share this board's text, never mutate the language tables.
  const copy = { ...initial };
  const board = document.createElement("div"); board.className = `panel ${boardClass} minigame minigame-${round.kind}`;
  board.setAttribute("role", "dialog");
  const heading = document.createElement("p"); heading.className = "minigame-heading";
  const status = document.createElement("p"); status.className = "minigame-status"; status.setAttribute("role", "status");
  let current: Prompt = "howto";
  const say: Say = (prompt, note) => {
    current = prompt;
    status.textContent = copy[prompt];
    if (note) {
      const detail = document.createElement("span"); detail.className = "minigame-note";
      detail.textContent = " " + note; status.append(detail);
    }
  };
  const stage = document.createElement("div"); stage.className = "minigame-stage";
  stage.append(art("tray-horizon", edgeArt(round.kind)));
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
    sfx.cleared(); say("cleared"); board.classList.add("is-cleared");
    stage.inert = footer.inert = true;
    clock.after(650, clear);
  };
  const auto = document.createElement("button"); auto.onclick = () => { finish(); controls.onAuto(); };
  const close = document.createElement("button"); close.onclick = () => { finish(); controls.onClose(); };
  footer.append(auto, close);
  board.append(heading, status, stage, footer);
  stage.addEventListener("focusin", event => {
    if (event.target instanceof HTMLButtonElement) focusedPiece.set(board, event.target);
  });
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
  const refresh = { ribbons, oven, shelf, gears }[round.kind](stage, say, copy, round, win, clock);
  function relabel({ game, puzzle }: Labels, label?: string) {
    Object.assign(copy, game);
    board.setAttribute("aria-label", copy.title);
    const counter = copy.round.replace("{n}", String(round.index + 1)).replace("{total}", String(round.rounds));
    heading.textContent = [copy.title, counter, label].filter(Boolean).join(" · ");
    auto.textContent = puzzle.auto; close.textContent = puzzle.close;
    say(current);
    refresh();
  }
  relabel({ game: initial, puzzle: controls }, round.label);
  return Object.assign(board, { relabel });
}

// Starts focus on the play area, never on the skip button: the ribbons are disabled while they play back.
export function focusMinigame(board: HTMLElement): void {
  const piece = focusedPiece.get(board);
  const target = piece && !piece.disabled ? piece : board.querySelector<HTMLElement>(".minigame-stage button:not(:disabled)");
  if (target) { target.focus(); return; }
  board.tabIndex = -1; board.focus();
}

// A language change refreshes text on the same pieces, keeping rotations, timing and the selected slot.
type Game = (stage: HTMLElement, say: Say, copy: MinigameCopy, round: Round, win: () => void, clock: ReturnType<typeof boardClock>) => () => void;

// Lumi: watch the ribbons light up, then tap them back in the same order. A garland fills one pennant per correct tap.
const ribbons: Game = (stage, say, copy, round, win, clock) => {
  const field = round.variant === "field";
  const markName = (index: number) => (field ? copy.marksField ?? copy.marks : copy.marks)[index] ?? RIBBONS[index]!;
  if (field) stage.dataset.look = "field";
  const order = sequence(RIBBONS, 3 + round.index, seeded(101 + round.index));
  const garland = document.createElement("div"); garland.className = "garland"; garland.setAttribute("aria-hidden", "true");
  const flags = order.map(() => { const flag = document.createElement("span"); flag.className = "pennant"; garland.append(flag); return flag; });
  const row = document.createElement("div"); row.className = "ribbon-row";
  const buttons = RIBBONS.map((color, i) => {
    const b = document.createElement("button"); b.className = `ribbon ribbon-${color}`; b.dataset.ribbon = color;
    b.append(art("ribbon-art", ribbonArt(i, field))); row.append(b);
    return b;
  });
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
    if (intro) clock.after(lead - 300, () => say("watch"));
    else say("watch");
    order.forEach((color, i) => {
      const index = RIBBONS.indexOf(color), b = buttons[index]!, at = lead + beat * i + 300;
      clock.after(at, () => {
        b.classList.add("lit"); flags[i]!.classList.add("listening"); sfx.ribbon(index);
        say("watch", `${i + 1}. ${markName(index)}`);
      });
      clock.after(at + beat * .6, () => { b.classList.remove("lit"); flags[i]!.classList.remove("listening"); });
    });
    clock.after(lead + beat * order.length + 300, () => {
      for (const b of buttons) b.disabled = false;
      say("yourTurn"); mark();
      if (document.activeElement === board) focusMinigame(board);
    });
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (RIBBONS[i] !== order[step]) {
      sfx.wrong(); say("retry"); garland.classList.add("shake"); lock();
      clock.after(400, () => garland.classList.remove("shake"));
      clock.after(700, () => show());
      return;
    }
    b.classList.add("lit"); sfx.ribbon(i); clock.after(200, () => b.classList.remove("lit"));
    step++; fill(); mark(); if (step === order.length) win();
  }));
  show(true);
  return () => buttons.forEach((button, i) => button.setAttribute("aria-label", markName(i)));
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
const oven: Game = (stage, say, copy, round, win, clock) => {
  const box = art("oven", hearthArt(BREAD[round.variant ?? "walnut"] ?? BREAD.walnut!));
  const bar = document.createElement("div"); bar.className = "oven-bar";
  const zone = document.createElement("span"); zone.className = "oven-zone"; zone.style.left = `${OVEN_ZONE[0] * 100}%`; zone.style.width = `${(OVEN_ZONE[1] - OVEN_ZONE[0]) * 100}%`;
  const needle = document.createElement("span"); needle.className = "oven-needle"; bar.append(zone, needle);
  const button = document.createElement("button"); button.className = "oven-action";
  const controls = document.createElement("div"); controls.className = "oven-controls"; controls.append(bar, button);
  stage.append(box, controls);
  const bread = box.querySelector<SVGGElement>(".bread")!;
  const coals = box.querySelector<SVGGElement>(".embers")!;
  const period = (reducedMotion() ? 3.2 : 2.2) - round.index * .2;
  let value = 0, inside = false;
  clock.animate(ms => {
    value = gauge(ms / 1000, period);
    // A soft tick as the needle enters the band gives an audio cue for the timing.
    if (inZone(value, OVEN_ZONE) !== inside) {
      inside = !inside; zone.classList.toggle("in-band", inside);
      if (inside) { sfx.ovenTick(); button.dataset.solve = "1"; }
      else delete button.dataset.solve;
    }
    needle.style.left = `${value * 100}%`; bread.style.setProperty("--crust", crust(value));
    coals.style.opacity = String(.3 + .7 * value);
  });
  button.addEventListener("click", () => {
    if (inside) { sfx.ovenDing(); win(); }
    else { sfx.ovenThud(); say(value < OVEN_ZONE[0] ? "early" : "late"); }
  });
  return () => { button.textContent = copy.action; };
};

// Echo: swap books until their spine marks run in order. Taller books carry later marks, so the finished row steps up.
const shelf: Game = (stage, _say, copy, round, win) => {
  let order = shuffledOrder(4 + Math.min(round.index, 1), seeded(211 + round.index)), picked: number | null = null;
  const case_ = document.createElement("div"); case_.className = "bookcase";
  const row = document.createElement("div"); row.className = "shelf-row"; case_.append(row); stage.append(case_);
  // Slots own the buttons. Swapping their contents keeps keyboard focus and the
  // accessibility tree anchored to the same place on the shelf.
  const slots = order.map((_, spot) => {
    const b = document.createElement("button");
    const plate = document.createElement("span"); plate.className = "book-plate";
    const face = document.createElement("span"); face.className = "book-face";
    face.append(art("book-bands", STONE), plate); b.append(face); row.append(b);
    b.onclick = () => {
      if (picked === null) { picked = spot; sfx.bookTok(); render(); return; }
      const from = picked;
      picked = null;
      if (from === spot) { render(); return; }
      order = swap(order, from, spot);
      sfx.bookSwap();
      render();
      // Move only the drawings, never the hit targets. The lifted stone crosses in front.
      if (!reducedMotion()) {
        const other = slots[from]!, dx = other.b.offsetLeft - b.offsetLeft;
        const timing = { duration: 240, easing: "cubic-bezier(.21,.71,.27,1)" };
        for (const el of [face, other.face]) for (const motion of el.getAnimations()) motion.cancel();
        face.animate([
          { transform: `translate(${dx}px, -7px)`, zIndex: 2 },
          { transform: "translate(0, 0)", zIndex: 2 },
        ], timing);
        other.face.animate([{ transform: `translateX(${-dx}px)` }, { transform: "translateX(0)" }], timing);
      }
      if (sorted(order)) win();
    };
    return { b, plate, face };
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
  return render;
};

// Or: turn each gear until its bright tooth points up to the arrow.
const gears: Game = (stage, _say, copy, round, win) => {
  let rotations = scrambled(2 + round.index, seeded(307 + round.index));
  const row = document.createElement("div"); row.className = "gear-row"; stage.append(row);
  const buttons = rotations.map((_, i) => {
    const b = document.createElement("button"); b.className = "gear";
    b.append(art("gear-arrow", POINTER), art("gear-art", WHEEL));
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
    b.setAttribute("aria-label", [copy.marks[i] ?? i + 1, copy.directions?.[value]].filter(Boolean).join(" · "));
    if (value !== 0) b.dataset.solve = "1"; else delete b.dataset.solve;
  });
  return paint;
};
