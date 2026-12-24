import "./minigames.css";
import { visibleClock } from "./visible-clock";
import { sfx } from "./sfx";
import { aligned, gauge, inZone, scrambled, seeded, sequence, shelfHint, shuffledOrder, sorted, swap, turn } from "../core/minigames";

// Winning starts the save immediately. Only a confirmed round can signal success and move on.
// The manual E2E scenario follows data-solve to operate the board.
export type MinigameKind = "ribbons" | "oven" | "shelf" | "gears";
export type MinigameCopy = { title: string; howto: string; watch: string; yourTurn: string; retry: string; cleared: string; action: string; early: string; late: string; stone?: string; aligned?: string; unaligned?: string; marks: string[]; marksField?: string[]; round: string };
export type Round = { kind: MinigameKind; index: number; rounds: number; variant?: string };
// round.variant "field" (lumi_04 = b) swaps the ribbon bows for a pinecone and leaves; order, length and tones stay the same.
export type BoardCopy = { game: MinigameCopy; puzzle: { auto: string; close: string }; items?: Record<string, string> };
type Controls = { onAuto: () => void; onClose: () => void };

export const MINIGAME_ROUNDS = 3;
const RIBBONS = ["pink", "yellow", "mint", "lilac"] as const;
const OVEN_ZONE = [.62, .8] as const;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// Static, trusted markup only: the art below never contains player or server text.
const art = (className: string, markup: string): HTMLElement => { const node = document.createElement("span"); node.className = className; node.setAttribute("aria-hidden", "true"); node.innerHTML = markup; return node; };

type Hint = "howto" | "watch" | "yourTurn" | "retry" | "early" | "late" | "cleared";
type Game = (stage: HTMLElement, say: (key: Hint) => void, round: Round, win: () => void, time: ReturnType<typeof visibleClock>, board: HTMLElement) => (copy: MinigameCopy) => void;

export function minigameBoard(round: Round, text: () => BoardCopy, controls: Controls, save: () => void, boardClass = "resident-board") {
  const board = document.createElement("div"); board.className = `panel ${boardClass} minigame minigame-${round.kind}`;
  board.setAttribute("role", "dialog");
  const heading = document.createElement("p"); heading.className = "minigame-heading";
  const status = document.createElement("p"); status.className = "minigame-status"; status.setAttribute("role", "status");
  const stage = document.createElement("div"); stage.className = "minigame-stage";
  const footer = document.createElement("div"); footer.className = "minigame-footer";
  const time = visibleClock(board);
  let message: Hint = "howto", done = false;
  const say = (key: Hint) => { message = key; status.textContent = text().game[key]; };
  const finish = (action: () => void) => {
    if (done) return;
    done = true; time.stop();
    board.querySelectorAll("button").forEach(button => { button.disabled = true; });
    action();
  };
  const win = () => finish(save);
  const confirm = (next: () => void) => {
    sfx.cleared(); say("cleared"); board.classList.add("is-cleared");
    time.after(650, next);
  };
  const auto = document.createElement("button"); auto.onclick = () => finish(controls.onAuto);
  const close = document.createElement("button"); close.onclick = () => finish(controls.onClose);
  footer.append(auto, close);
  board.append(heading, status, stage, footer);
  const labelStage = { ribbons, oven, shelf, gears }[round.kind](stage, say, round, win, time, board);
  const refresh = (saving?: string) => {
    const { game, puzzle, items } = text();
    const label = round.kind === "oven" && round.variant ? items?.[round.variant] : undefined;
    board.setAttribute("aria-label", game.title);
    heading.textContent = `${game.title} · ${game.round.replace("{n}", String(round.index + 1)).replace("{total}", String(round.rounds))}${label ? ` · ${label}` : ""}`;
    status.textContent = saving ?? game[message];
    auto.textContent = puzzle.auto; close.textContent = puzzle.close;
    labelStage(game);
  };
  refresh();
  return { board, refresh, confirm };
}

// Starts focus on the play area, never on the skip button: the ribbons are disabled while they play back.
export function focusMinigame(board: HTMLElement): void {
  const target = board.querySelector<HTMLElement>(".minigame-stage button:not(:disabled)");
  if (target) { target.focus(); return; }
  board.tabIndex = -1; board.focus();
}

// Match the glass inlays on the ribbon and leaf sets. Each is legible without colour.
const INLAYS = [
  "M0-8 2.6-2.6 8 0 2.6 2.6 0 8-2.6 2.6-8 0-2.6-2.6Z",
  "M-7 0A7 7 0 1 0 7 0A7 7 0 1 0-7 0Z",
  "M0-8 7 6H-7Z",
  "M-6-6H6V6H-6Z",
];
const FIELD = [
  "M32 3 47 10 55 23 53 29 57 37 51 47 41 53 32 60 23 53 13 47 7 37 11 29 9 23 17 10Z",
  "M32 2C57 18 65 44 32 56 0 44 7 18 32 2Z",
  "M32 2 44 15 54 12 53 26 60 27 50 46 32 56 14 46 4 27 11 26 10 12 20 15Z",
  "M32 3 41 17 59 10 53 27 62 29 50 40 54 48 38 48 32 57 26 48 10 48 14 40 2 29 11 27 5 10 23 17Z",
];
const PRISM = "M32 2 43 21 62 32 43 43 32 62 21 43 2 32 21 21Z";
function jewel(i: number, field: boolean): string {
  const outline = field ? FIELD[i] : PRISM;
  const details = field ? (i ? "M32 8V55M14 29 32 42 50 29" : "M15 17 32 24 49 17M13 38 32 49 51 38")
    : "M32 4V60M4 32H60";
  return `<svg viewBox="0 0 64 64">
    ${field && i ? '<path class="stem" d="M32 48v12"/>' : ""}
    <path class="light" d="${outline}"/>
    <path class="dark" d="${field ? "M32 4 47 25 43 42 32 54Z" : "M32 3 43 21 32 32 61 32 43 43 32 32 32 61 21 43 32 32 3 32 21 21 32 32Z"}"/>
    <path class="rim" d="${outline}"/>
    <path class="veins" d="${details}"/>
    <g transform="translate(32 31)">
      <circle class="setting" r="11.5"/>
      <path class="core" d="${INLAYS[i]}"/>
    </g>
  </svg>`;
}
// Lumi: watch the ribbons light up, then tap them back in the same order. A garland fills one pennant per correct tap.
const ribbons: Game = (stage, say, round, win, time, board) => {
  const field = round.variant === "field";
  if (field) stage.dataset.look = "field";
  const order = sequence(RIBBONS, 3 + round.index, seeded(101 + round.index));
  const garland = document.createElement("div"); garland.className = "garland"; garland.setAttribute("aria-hidden", "true");
  const flags = order.map(() => { const flag = document.createElement("span"); flag.className = "pennant"; garland.append(flag); return flag; });
  const row = document.createElement("div"); row.className = "ribbon-row";
  const buttons = RIBBONS.map((color, i) => { const b = document.createElement("button"); b.className = `ribbon ribbon-${color}`; b.dataset.ribbon = color; b.append(art("ribbon-art", jewel(i, field))); row.append(b); return b; });
  stage.append(garland, row);
  let step = 0;
  const mark = () => { for (const b of buttons) delete b.dataset.solve; if (step < order.length) buttons[RIBBONS.indexOf(order[step]!)]!.dataset.solve = "1"; };
  const fill = () => flags.forEach((flag, i) => { flag.className = i < step ? `pennant ribbon-${order[i]}` : "pennant"; });
  // The first showing keeps the how-to on screen for a moment before the pattern plays; a replay after a miss starts at once.
  const INTRO_MS = 2200;
  const show = (intro = false) => {
    step = 0; fill(); for (const b of buttons) { b.disabled = true; delete b.dataset.solve; }
    const beat = reducedMotion() ? 900 : 650, lead = intro ? INTRO_MS : 0;
    if (intro) time.after(lead - 300, () => say("watch")); else say("watch");
    order.forEach((color, i) => {
      const b = buttons[RIBBONS.indexOf(color)]!, flag = flags[i]!;
      time.after(lead + beat * i + 300, () => { b.classList.add("lit"); flag.classList.add("lit"); sfx.ribbon(RIBBONS.indexOf(color)); });
      time.after(lead + beat * i + 300 + beat * .6, () => { b.classList.remove("lit"); flag.classList.remove("lit"); });
    });
    time.after(lead + beat * order.length + 300, () => {
      for (const b of buttons) b.disabled = false;
      say("yourTurn");
      mark();
      if (typeof document !== "undefined" && (document.activeElement === board || document.activeElement === document.body)) {
        buttons[0]?.focus?.({ preventScroll: true });
      }
    });
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (RIBBONS[i] !== order[step]) {
      sfx.wrong(); say("retry"); garland.classList.add("shake");
      time.after(400, () => garland.classList.remove("shake")); time.after(700, () => show());
      for (const x of buttons) x.disabled = true;
      return;
    }
    b.classList.add("lit"); sfx.ribbon(i); time.after(200, () => b.classList.remove("lit"));
    step++; fill(); mark(); if (step === order.length) win();
  }));
  show(true);
  return copy => {
    const marks = field ? copy.marksField ?? copy.marks : copy.marks;
    buttons.forEach((button, i) => button.setAttribute("aria-label", marks[i] ?? RIBBONS[i]!));
  };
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
const oven: Game = (stage, say, round, win, time) => {
  // A faceted moonstone shrine arch on a night plinth, with a crystal keystone and star seams instead of bricks.
  const box = art("oven", `<svg viewBox="0 0 160 96"><path class="plinth" d="M6 86h148v10H6Z"/><path class="brick" d="M14 88V44L34 20 62 10h36l28 10 20 24v44Z"/><path class="brick-shade" d="M80 10h18l28 10 20 24v44H124V54L114 38 98 31 80 30Z"/><path class="brick-line" d="M14 44 34 20 62 10h36l28 10 20 24M14 70h22M124 70h22"/><path class="seam-star" d="M24 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="seam-star" d="M136 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="mouth" d="M36 88V54L46 38 62 31h36l16 7 10 16v34Z"/><path class="keystone" d="M80 6l9 9-9 12-9-12Z"/><path class="arch" d="M30 87V54L42 34 61 25H99L118 34 130 54V87M34 21 43 34M126 21 117 34M14 45 31 51M146 45 129 51"/>
  <path class="hearth" d="M40 86 48 76H112L120 86Z"/>
  <path class="embers" d="M46 62 48 55 50 62 48 65ZM112 53 115 48 118 53 115 58ZM56 48 58 44 60 48 58 52Z"/>
  <g class="bread" transform="translate(40 39)">${BREAD[round.variant ?? "walnut"] ?? BREAD.walnut}</g></svg>`);
  const bar = document.createElement("div"); bar.className = "oven-bar";
  const zone = document.createElement("span"); zone.className = "oven-zone"; zone.style.left = `${OVEN_ZONE[0] * 100}%`; zone.style.width = `${(OVEN_ZONE[1] - OVEN_ZONE[0]) * 100}%`;
  const needle = document.createElement("span"); needle.className = "oven-needle"; bar.append(zone, needle);
  const button = document.createElement("button"); button.className = "oven-action";
  const controls = document.createElement("div"); controls.className = "oven-controls"; controls.append(bar, button);
  stage.append(box, controls);
  const bread = box.querySelector<SVGGElement>(".bread")!;
  const period = (reducedMotion() ? 3.2 : 2.2) - round.index * .2;
  // Hold the exact missed position, then resume the same sweep on the visible clock.
  const HOLD_MS = 750;
  let value = 0, inside = false, held = 0;
  time.animate(ms => {
    if (bar.dataset.miss) return;
    value = gauge((ms - held) / 1000, period);
    // A soft tick as the needle enters the band gives an audio cue for the timing.
    if (inZone(value, OVEN_ZONE) !== inside) { inside = !inside; if (inside) sfx.ovenTick(); }
    needle.style.left = `${value * 100}%`; bread.style.setProperty("--crust", crust(value));
    if (inside) button.dataset.solve = "1"; else delete button.dataset.solve;
  });
  button.addEventListener("click", () => {
    if (bar.dataset.miss) return;
    if (inside) { sfx.ovenDing(); win(); return; }
    const miss = value < OVEN_ZONE[0] ? "early" : "late";
    bar.dataset.miss = miss;
    button.setAttribute("aria-disabled", "true");
    sfx.ovenThud(); say(miss);
    time.after(HOLD_MS, () => {
      held += HOLD_MS;
      delete bar.dataset.miss;
      button.setAttribute("aria-disabled", "false");
      say("howto");
    });
  });
  return copy => { button.textContent = copy.action; };
};

// Echo: swap books until their spine marks run in order. Taller books carry later marks, so the finished row steps up.
const shelf: Game = (stage, say, round, win) => {
  let order = shuffledOrder(4 + Math.min(round.index, 1), seeded(211 + round.index)), picked: number | null = null;
  const case_ = document.createElement("div"); case_.className = "bookcase";
  const row = document.createElement("div"); row.className = "shelf-row"; case_.append(row); stage.append(case_);
  const books = order.map((_, spot) => {
    const button = document.createElement("button");
    const plate = document.createElement("span"); plate.className = "book-plate";
    const bands = document.createElement("span"); bands.className = "book-bands"; bands.setAttribute("aria-hidden", "true");
    button.append(bands, plate); row.append(button);
    return { button, plate, spot };
  });
  const render = (copy: MinigameCopy) => {
    const hint = shelfHint(order);
    for (const { button, plate, spot } of books) {
      const book = order[spot]!;
      button.className = `book book-${book}`; button.style.setProperty("--height", `${78 + book * 6}px`);
      plate.textContent = copy.marks[book] ?? String(book + 1);
      button.setAttribute("aria-label", (copy.stone ?? "{n}").replace("{n}", plate.textContent));
      button.setAttribute("aria-pressed", String(picked === spot)); if (book === spot) button.classList.add("in-place");
      if (hint && spot === (picked === hint[0] ? hint[1] : hint[0])) button.dataset.solve = "1";
      else delete button.dataset.solve;
      button.onclick = () => {
        // Some browsers activate a stone without moving focus off the previous one.
        button.focus({ preventScroll: true });
        if (picked === null) { picked = spot; sfx.bookTok(); say("yourTurn"); render(copy); return; }
        if (picked !== spot) { order = swap(order, picked, spot); sfx.bookSwap(); }
        picked = null; say("howto"); render(copy); if (sorted(order)) win();
      };
    }
  };
  return render;
};

// An eight-tooth orrery wheel: faceted teeth, a bronze rim, cross spokes and one bright key tooth that must point up to the arrow.
const GEAR = `<svg viewBox="-36 -36 72 72"><g class="gear-body">
  ${Array.from({ length: 8 }, (_, i) => `<path class="tooth${i === 0 ? " key" : ""}" d="M-7-20-5-31-3-33H3L5-31 7-20Z" transform="rotate(${i * 45})"/>`).join("")}
  <circle class="rim" r="23"/><circle class="face" r="18"/>
  <circle fill="none" stroke="#fff5d1" stroke-width="2" stroke-dasharray="2 5.07" r="20.25"/>
  <path class="spoke" d="M-17-2H17V2H-17ZM-2-17H2V17H-2Z"/>
  <path class="hub" d="M0-9 9 0 0 9-9 0Z"/><circle r="3.4" fill="#fff1ce"/>
  <path d="M-3-26 0-30 3-26 0-23Z" fill="#4c3259"/>
</g></svg>`;
// Or: turn each gear until its bright tooth points up to the arrow.
const gears: Game = (stage, _say, round, win) => {
  let rotations = scrambled(2 + round.index, seeded(307 + round.index));
  const row = document.createElement("div"); row.className = "gear-row"; stage.append(row);
  const buttons = rotations.map((_, i) => {
    const b = document.createElement("button"); b.className = "gear";
    b.append(art("gear-arrow", '<svg viewBox="0 0 22 14"><path fill="currentColor" d="M1 1 11 4 21 1 11 13Z"/></svg>'), art("gear-art", GEAR));
    b.onclick = () => { rotations = turn(rotations, i); if (rotations[i] === 0) sfx.gearSet(); else sfx.gearClick(); paint(); if (aligned(rotations)) win(); };
    row.append(b); return b;
  });
  // Rotation accumulates so a quarter turn from 270° keeps spinning forward instead of snapping back.
  const spins = rotations.map(value => value);
  let currentCopy: MinigameCopy | undefined;
  const label = () => {
    if (!currentCopy) return;
    buttons.forEach((b, i) => {
      const name = String(currentCopy!.marks[i] ?? i + 1);
      const state = rotations[i] === 0 ? currentCopy!.aligned : currentCopy!.unaligned;
      b.setAttribute("aria-label", state ? `${name}, ${state}` : name);
    });
  };
  const paint = () => {
    buttons.forEach((b, i) => {
      const value = rotations[i]!;
      while (spins[i]! % 4 !== value) spins[i] = spins[i]! + 1;
      b.style.setProperty("--turn", String(spins[i]));
      b.classList.toggle("set", value === 0);
      b.setAttribute("aria-pressed", String(value === 0));
      if (value !== 0) b.dataset.solve = "1"; else delete b.dataset.solve;
    });
    label();
  };
  paint();
  return copy => { currentCopy = copy; label(); };
};
