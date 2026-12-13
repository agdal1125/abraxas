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
  const flip = action("view", "", () => {
    if (together) scene = 0;
    together = !together;
    draw();
  });
  function revisit(index: number) {
    // The two excerpts and the stars lead to the same scene. Keep the pair
    // the reader came from so they can go back and open its other half.
    together = false; scene = index;
    draw();
    story.focus({ preventScroll: true });
  }
  function change(delta: number) {
    if (together) pairIndex = (pairIndex + pairs.length + delta) % pairs.length;
    else scene = (scene + entries.length + delta) % entries.length;
    draw();
  }
  const quoteFor = (entry: MomentText) => book.lang === "ko" ? `‘${entry.choice}’` : `“${entry.choice}”`;
  function draw() {
    const wasReading = story.contains(document.activeElement);
    const pair = together ? pairs[pairIndex] : undefined;
    const selected = pair ? [pair.earlier, pair.gate] : [scene];
    thread.setAttribute("d", pair ? line(pair.earlier, pair.gate) : "");
    jewels.forEach((star, index) => {
      star.classList.remove("is-traced");
      star.classList.toggle("is-lit", selected.includes(index));
    });
    story.replaceChildren(); story.scrollTop = 0;
    flip.textContent = pair ? copy.day : copy.pairs;
    const question = pair ? copy.prompts[pair.axis][pair.apart ? "apart" : "same"] : "";
    art.classList.toggle("has-pair", !!pair);
    caption.textContent = question;
    if (pair) story.append(node("h2", "memory-question", question));
    for (const i of selected) {
      const entry = entries[i]!;
      const place = node("span", "memory-place", entry.label || copy.walk);
      const quote = quoteFor(entry);
      if (pair) {
        const visit = action("revisit", "", () => revisit(i));
        visit.className = "memory-quote memory-visit";
        visit.append(place, node("span", "memory-answer", quote));
        const trace = () => jewels[i]!.classList.toggle("is-traced", visit.matches(":focus-visible, :hover"));
        for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) visit.addEventListener(event, trace);
        story.append(visit);
      } else {
        const block = node("div", "memory-quote");
        block.append(place, node("p", "", entry.situation), node("blockquote", "", quote));
        story.append(block);
      }
    }
    if (pair?.boundary) story.append(node("p", "memory-coda", copy.boundary));
    if (wasReading) story.focus({ preventScroll: true });
  }
  // A fingertip can cover several nearby stars. The page previews the one
  // under it, leaving the plot fixed until release. Cancel restores the pair.
  const preview = node("div", "memory-scenes memory-preview");
  preview.setAttribute("aria-hidden", "true");
  const place = node("span", "memory-place"), situation = node("p", ""), answer = node("blockquote", "");
  const excerpt = node("div", "memory-quote");
  excerpt.append(place, situation, answer); preview.append(excerpt);
  let tracking: number | null = null, aimed = -1;
  function pointAt(event: PointerEvent) {
    const rect = plot.getBoundingClientRect();
    const x = 100 * (event.clientX - rect.left) / rect.width, y = 100 * (event.clientY - rect.top) / rect.height;
    let distance = 10, nearest = -1;
    points.forEach((star, i) => {
      const d = Math.hypot(star.x - x, star.y - y);
      if (d < distance) { nearest = i; distance = d; }
    });
    if (nearest === aimed) return;
    jewels[aimed]?.classList.remove("is-aimed");
    aimed = nearest;
    jewels[aimed]?.classList.add("is-aimed");
    const entry = entries[aimed];
    preview.classList.toggle("is-open", !!entry);
    if (!entry) return;
    place.textContent = entry.label || copy.walk;
    situation.textContent = entry.situation;
    answer.textContent = quoteFor(entry);
    preview.scrollTop = 0;
  }
  function cancel() {
    tracking = null;
    jewels[aimed]?.classList.remove("is-aimed");
    aimed = -1;
    preview.classList.remove("is-open");
    place.textContent = situation.textContent = answer.textContent = "";
  }
  plot.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || tracking !== null) return;
    event.preventDefault();
    tracking = event.pointerId;
    plot.setPointerCapture(tracking);
    pointAt(event);
  });
  plot.addEventListener("pointermove", event => { if (tracking === event.pointerId) pointAt(event); });
  plot.addEventListener("pointerup", event => {
    if (event.pointerId !== tracking) return;
    pointAt(event);
    const index = aimed;
    cancel();
    if (index >= 0) revisit(index);
  });
  plot.addEventListener("lostpointercapture", event => { if (tracking === event.pointerId) cancel(); });
  plot.addEventListener("pointercancel", event => { if (tracking === event.pointerId) cancel(); });
  dlg.addEventListener("keydown", event => {
    if (tracking !== null) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); change(event.key === "ArrowLeft" ? -1 : 1); }
  });
  const close = action("back", copy.back, () => dlg.close());
  dlg.addEventListener("close", () => { dlg.remove(); back(); }, { once: true });
  nav.append(action("prev", copy.previous, () => change(-1)), action("next", copy.next, () => change(1)), close);
  const name = node("h2", "memory-sky-name", copy.title);
  // On a short phone the question sits above the stars, leaving both quotes
  // visible together. The live article is its only accessibility announcement.
  const caption = node("h2", "memory-caption");
  caption.setAttribute("aria-hidden", "true");
  const space = node("div", "memory-window");
  space.append(plot);
  art.append(name, caption, space, node("p", "", copy.hint));
  if (pairs.length) art.append(flip);
  const reader = node("div", "memory-reader");
  reader.append(story, preview);
  page.append(reader, nav, node("p", "memory-private", copy.privacy));
  dlg.append(art, page); overlay.append(dlg); draw(); dlg.showModal();
  story.focus({ preventScroll: true });
}
