import "./minigames.css";
import { sfx } from "./sfx";
import { aligned, gauge, inZone, scrambled, seeded, sequence, shelfHint, shuffledOrder, sorted, swap, turn } from "../core/minigames";

// Winning starts the save immediately. Only a confirmed round can signal success and move on.
// The manual E2E scenario follows data-solve to operate the board.
export type MinigameKind = "ribbons" | "oven" | "shelf" | "gears";
export type MinigameCopy = { title: string; howto: string; watch: string; yourTurn: string; retry: string; cleared: string; action: string; early: string; late: string; stone?: string; marks: string[]; marksField?: string[]; round: string };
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

// Only the time a player can see and operate the board counts toward its cues and completion.
function boardClock(board: HTMLElement) {
  let elapsed = 0, last = 0, frame = 0;
  let draw: ((ms: number) => void) | undefined;
  const pending = new Set<{ at: number; run: () => void }>();
  const tick = (now: number) => {
    if (!board.isConnected) return;
    if (document.hidden || board.closest("[inert]")) last = 0;
    else {
      // A suspended tab can resume without a single hidden frame.
      if (last) elapsed += Math.min(100, Math.max(0, now - last));
      last = now;
      for (const task of pending) if (task.at <= elapsed) { pending.delete(task); task.run(); }
      draw?.(elapsed);
    }
    frame = draw || pending.size ? requestAnimationFrame(tick) : 0;
  };
  const start = () => { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };
  return {
    after: (ms: number, run: () => void) => { pending.add({ at: elapsed + ms, run }); start(); },
    animate: (paint: (ms: number) => void) => { draw = paint; start(); },
    stop: () => { cancelAnimationFrame(frame); frame = 0; pending.clear(); draw = undefined; },
  };
}

type Hint = "howto" | "watch" | "yourTurn" | "retry" | "early" | "late" | "cleared";
type Game = (stage: HTMLElement, say: (key: Hint) => void, round: Round, win: () => void, time: ReturnType<typeof boardClock>) => (copy: MinigameCopy) => void;

export function minigameBoard(round: Round, text: () => BoardCopy, controls: Controls, save: () => void, boardClass = "resident-board") {
  const board = document.createElement("div"); board.className = `panel ${boardClass} minigame minigame-${round.kind}`;
  board.setAttribute("role", "dialog");
  const heading = document.createElement("p"); heading.className = "minigame-heading";
  const status = document.createElement("p"); status.className = "minigame-status"; status.setAttribute("role", "status");
  const stage = document.createElement("div"); stage.className = "minigame-stage";
  const footer = document.createElement("div"); footer.className = "minigame-footer";
  const time = boardClock(board);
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
  const labelStage = { ribbons, oven, shelf, gears }[round.kind](stage, say, round, win, time);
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

// A faceted four-point starlight prism: two bright and two shadow facets around a constellation core.
const BOW = `<svg viewBox="0 0 64 64"><path class="light" d="M32 6 22 26 32 32Z"/><path class="dark" d="M32 6 42 26 32 32Z"/><path class="light" d="M58 32 38 22 32 32Z"/><path class="dark" d="M58 32 38 42 32 32Z"/><path class="dark" d="M32 58 22 38 32 32Z"/><path class="light" d="M32 58 42 38 32 32Z"/><path class="dark" d="M6 32 26 22 32 32Z"/><path class="light" d="M6 32 26 42 32 32Z"/><path class="rim" d="M32 6 42 26 58 32 42 38 32 58 22 38 6 32 22 26Z"/><path class="knot" d="M32 25 39 32 32 39 25 32Z"/><path class="core" d="M32 29 35 32 32 35 29 32Z"/></svg>`;
// Field pieces for lumi_04 = b: one star pinecone, then three moon leaves, in the same four slots with the same rim and core.
const CONE = `<svg viewBox="0 0 64 64"><path class="light" d="M32 6 14 20 14 46 32 60Z"/><path class="dark" d="M32 6 50 20 50 46 32 60Z"/><path class="knot" d="M16 24 32 30 48 24 48 27 32 33 16 27Z"/><path class="knot" d="M16 35 32 41 48 35 48 38 32 44 16 38Z"/><path class="rim" d="M32 6 50 20 50 46 32 60 14 46 14 20Z"/><path class="core" d="M32 11 35 15 32 19 29 15Z"/></svg>`;
const LEAF = `<svg viewBox="0 0 64 64"><path class="light" d="M32 4 12 30 32 52Z"/><path class="dark" d="M32 4 52 30 32 52Z"/><path class="knot" d="M30.5 46h3v14h-3Z"/><path class="rim" d="M32 4 52 30 32 52 12 30Z"/><path class="core" d="M32 24 36 30 32 36 28 30Z"/></svg>`;
// Lumi: watch the ribbons light up, then tap them back in the same order. A garland fills one pennant per correct tap.
const ribbons: Game = (stage, say, round, win, time) => {
  const field = round.variant === "field";
  if (field) stage.dataset.look = "field";
  const order = sequence(RIBBONS, 3 + round.index, seeded(101 + round.index));
  const garland = document.createElement("div"); garland.className = "garland"; garland.setAttribute("aria-hidden", "true");
  const flags = order.map(() => { const flag = document.createElement("span"); flag.className = "pennant"; garland.append(flag); return flag; });
  const row = document.createElement("div"); row.className = "ribbon-row";
  const buttons = RIBBONS.map((color, i) => { const b = document.createElement("button"); b.className = `ribbon ribbon-${color}`; b.dataset.ribbon = color; b.append(art("ribbon-art", field ? (i === 0 ? CONE : LEAF) : BOW)); row.append(b); return b; });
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
      const b = buttons[RIBBONS.indexOf(color)]!;
      time.after(lead + beat * i + 300, () => { b.classList.add("lit"); sfx.ribbon(RIBBONS.indexOf(color)); });
      time.after(lead + beat * i + 300 + beat * .6, () => b.classList.remove("lit"));
    });
    time.after(lead + beat * order.length + 300, () => { for (const b of buttons) b.disabled = false; say("yourTurn"); mark(); });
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
  const box = art("oven", `<svg viewBox="0 0 160 96"><path class="plinth" d="M6 86h148v10H6Z"/><path class="brick" d="M14 88V44L34 20 62 10h36l28 10 20 24v44Z"/><path class="brick-shade" d="M80 10h18l28 10 20 24v44H124V54L114 38 98 31 80 30Z"/><path class="brick-line" d="M14 44 34 20 62 10h36l28 10 20 24M14 70h22M124 70h22"/><path class="seam-star" d="M24 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="seam-star" d="M136 57l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/><path class="mouth" d="M36 88V54L46 38 62 31h36l16 7 10 16v34Z"/><path class="keystone" d="M80 6l9 9-9 12-9-12Z"/><g class="bread" transform="translate(40 40)">${BREAD[round.variant ?? "walnut"] ?? BREAD.walnut}</g></svg>`);
  const bar = document.createElement("div"); bar.className = "oven-bar";
  const zone = document.createElement("span"); zone.className = "oven-zone"; zone.style.left = `${OVEN_ZONE[0] * 100}%`; zone.style.width = `${(OVEN_ZONE[1] - OVEN_ZONE[0]) * 100}%`;
  const needle = document.createElement("span"); needle.className = "oven-needle"; bar.append(zone, needle);
  const button = document.createElement("button"); button.className = "oven-action";
  const controls = document.createElement("div"); controls.className = "oven-controls"; controls.append(bar, button);
  stage.append(box, controls);
  const bread = box.querySelector<SVGGElement>(".bread")!;
  const period = (reducedMotion() ? 3.2 : 2.2) - round.index * .2;
  let value = 0, inside = false;
  time.animate(ms => {
    value = gauge(ms / 1000, period);
    // A soft tick as the needle enters the band gives an audio cue for the timing.
    if (inZone(value, OVEN_ZONE) !== inside) { inside = !inside; if (inside) sfx.ovenTick(); }
    needle.style.left = `${value * 100}%`; bread.style.setProperty("--crust", crust(value));
    if (inZone(value, OVEN_ZONE)) button.dataset.solve = "1"; else delete button.dataset.solve;
  });
  button.addEventListener("click", () => {
    if (inZone(value, OVEN_ZONE)) { sfx.ovenDing(); win(); }
    else { sfx.ovenThud(); say(value < OVEN_ZONE[0] ? "early" : "late"); }
  });
  return copy => { button.textContent = copy.action; };
};

// Echo: swap books until their spine marks run in order. Taller books carry later marks, so the finished row steps up.
const shelf: Game = (stage, _say, round, win) => {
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
      button.className = `book book-${book % 4}`; button.style.setProperty("--height", `${78 + book * 6}px`);
      plate.textContent = copy.marks[book] ?? String(book + 1);
      button.setAttribute("aria-label", (copy.stone ?? "{n}").replace("{n}", plate.textContent));
      button.setAttribute("aria-pressed", String(picked === spot)); if (book === spot) button.classList.add("in-place");
      if (hint && spot === (picked === hint[0] ? hint[1] : hint[0])) button.dataset.solve = "1";
      else delete button.dataset.solve;
      button.onclick = () => {
        if (picked === null) { picked = spot; sfx.bookTok(); render(copy); return; }
        if (picked !== spot) { order = swap(order, picked, spot); sfx.bookSwap(); }
        picked = null; render(copy); if (sorted(order)) win();
      };
    }
  };
  return render;
};

// An eight-tooth orrery wheel: faceted teeth, a bronze rim, cross spokes and one bright key tooth that must point up to the arrow.
const GEAR = `<svg viewBox="-34 -34 68 68"><g class="gear-body">${Array.from({ length: 8 }, (_, i) => `<path class="tooth${i === 0 ? " key" : ""}" d="M-7-20-4.5-32h9L7-20Z" transform="rotate(${i * 45})"/>`).join("")}<circle class="rim" r="22"/><circle class="face" r="16"/><path class="spoke" d="M-15-2h30v4h-30ZM-2-15h4v30h-4Z"/><path class="hub" d="M0-7 7 0 0 7-7 0Z"/></g></svg>`;
// Or: turn each gear until its bright tooth points up to the arrow.
const gears: Game = (stage, _say, round, win) => {
  let rotations = scrambled(2 + round.index, seeded(307 + round.index));
  const row = document.createElement("div"); row.className = "gear-row"; stage.append(row);
  const buttons = rotations.map((_, i) => {
    const b = document.createElement("button"); b.className = "gear";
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
  return copy => buttons.forEach((b, i) => b.setAttribute("aria-label", String(copy.marks[i] ?? i + 1)));
};
