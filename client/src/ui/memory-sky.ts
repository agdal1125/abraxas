import { data, translations, type UI } from "../content";
import { constellation, echoes, type Echo, type Sky } from "../core/constellation";
import type { Moment } from "../core/reflection";
import type { Input } from "../core/scoring";
import "./memory-sky.css";

type MomentText = { label: string; situation: string; choice: string };
type MemoryBook = { sky: Sky; entries: MomentText[]; pairs: Echo[]; copy: UI["result"]["moments"]; lang: string };

/** Only this opt-in, local view holds the lines a player picked. Never use it as a share model. */
export function memoryBook(log: Input["log"], moments: Moment[], lang: string): MemoryBook | null {
  const sky = constellation(log, data);
  if (!sky) return null;
  const { ui, items } = translations(lang), copy = ui.result.moments;
  const entries = log.map(({ id, pick }) => {
    const item = data.items.find(item => item.id === id);
    const source = item ?? data.tiebreakers.find(item => item.id === id)!;
    const label = item?.npc ? ui.npc[item.npc as keyof typeof ui.npc] : !item ? copy.gate
      : item.segment === "prologue" ? ui.map.zones.entrance : item.segment === "festival" ? ui.map.zones.plaza : ui.map.zones.lake;
    return { label, situation: items[id]?.situation ?? source.situation, choice: items[id]?.picks[pick] ?? source.picks[pick]!.text };
  });
  return { sky, entries, pairs: echoes(log, moments, data), copy, lang };
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const el = document.createElement(tag); el.className = cls;
  if (text) el.textContent = text;
  return el;
}

function action(key: string, label: string, run: () => void) {
  const btn = node("button", "", label); btn.type = "button"; btn.dataset.action = "result-moments-" + key;
  btn.addEventListener("click", run);
  return btn;
}

/** The same drawing as the shell, in a quiet reader. Tapping a star opens its actual scene.
 * The linear controls are an equivalent path for keyboard readers and small touch screens. */
export function presentMemory(overlay: HTMLElement, book: MemoryBook, back: () => void): void {
  const { sky, entries, pairs, copy } = book;
  const dlg = node("dialog", "memory-sky"); dlg.lang = book.lang;
  dlg.setAttribute("aria-label", copy.title);
  const art = node("section", "memory-sky-art"), plot = node("div", "memory-plot");
  const page = node("section", "memory-page"), story = node("article", "memory-scenes");
  story.setAttribute("aria-live", "polite"); story.setAttribute("aria-atomic", "true"); story.tabIndex = 0;
  const nav = node("div", "memory-nav");
  const points = sky.stars.map(star => ({ x: 50 + star.x * 39, y: 50 - star.y * 39 }));
  const line = (a: number, b: number) => `M${points[a]!.x} ${points[a]!.y} L${points[b]!.x} ${points[b]!.y}`;
  // Only generated numeric coordinates and constant SVG markup go into the drawing.
  plot.innerHTML = `<svg aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48"/><circle cx="50" cy="50" r="46.4" stroke-dasharray=".5 2"/>
    <path d="${sky.edges.map(([a, b]) => line(a,b)).join(" ")}"/><path class="memory-thread"/></svg>`;
  const thread = plot.querySelector(".memory-thread")!;
  const jewels = points.map(({ x, y }) => {
    const star = node("i", "memory-jewel");
    star.style.left = x + "%"; star.style.top = y + "%";
    star.setAttribute("aria-hidden", "true"); plot.append(star);
    return star;
  });
  let pairIndex = 0, scene = 0, together = pairs.length > 0;
  const flip = action("view", "", () => { together = !together; scene = 0; draw(); });
  function change(delta: number) {
    if (together) pairIndex = (pairIndex + pairs.length + delta) % pairs.length;
    else scene = (scene + entries.length + delta) % entries.length;
    draw();
  }
  function draw() {
    const pair = together ? pairs[pairIndex] : undefined;
    const selected = pair ? [pair.earlier, pair.gate] : [scene];
    thread.setAttribute("d", pair ? line(pair.earlier, pair.gate) : "");
    jewels.forEach((star, index) => star.classList.toggle("is-lit", selected.includes(index)));
    story.replaceChildren(); story.scrollTop = 0;
    flip.textContent = pair ? copy.day : copy.pairs;
    if (pair) {
      const question = copy.prompts[pair.axis][pair.apart ? "apart" : "same"];
      story.append(node("h2", "", question));
    }
    for (const i of selected) {
      const entry = entries[i]!;
      const block = node("div", "memory-quote");
      block.append(node("span", "", entry.label || copy.walk));
      if (!pair) block.append(node("p", "", entry.situation));
      block.append(node("blockquote", "", book.lang === "ko" ? `‘${entry.choice}’` : `“${entry.choice}”`));
      story.append(block);
    }
    if (pair?.boundary) story.append(node("p", "memory-coda", copy.boundary));
  }
  plot.addEventListener("click", event => {
    const rect = plot.getBoundingClientRect();
    const x = 100 * (event.clientX - rect.left) / rect.width, y = 100 * (event.clientY - rect.top) / rect.height;
    let distance = 10, nearest = -1;
    points.forEach((star, i) => {
      const d = Math.hypot(star.x-x,star.y-y);
      if (d < distance) { nearest = i; distance = d; }
    });
    if (nearest >= 0) { together = false; scene = nearest; draw(); }
  });
  dlg.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); change(event.key === "ArrowLeft" ? -1 : 1); }
  });
  const close = action("back", copy.back, () => dlg.close());
  dlg.addEventListener("close", () => { dlg.remove(); back(); }, { once: true });
  nav.append(action("prev", copy.previous, () => change(-1)), action("next", copy.next, () => change(1)), close);
  const name = node("h2", "memory-sky-name", copy.title);
  const space = node("div", "memory-window");
  space.append(plot);
  art.append(name, space, node("p", "", copy.hint));
  if (pairs.length) art.append(flip);
  page.append(story, nav, node("p", "memory-private", copy.privacy));
  dlg.append(art, page); overlay.append(dlg); draw(); dlg.showModal();
  story.focus({ preventScroll: true });
}
