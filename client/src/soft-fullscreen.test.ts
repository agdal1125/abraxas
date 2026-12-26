import { expect, it, onTestFinished } from "vitest";
import { translations } from "./content";
import { offerSwipeToHideToolbar } from "./soft-fullscreen";

class Node extends EventTarget {
  className = ""; textContent = ""; type = ""; hidden = false; children: Node[] = [];
  classes = new Set<string>();
  classList = { add: (name: string) => { this.classes.add(name); } };
  append(...children: Node[]) { this.children.push(...children); }
  setAttribute() {}
}

function phone(lang = "ko") {
  const root = Object.assign(new Node(), { lang }), body = new Node();
  const doc = { documentElement: root, body, createElement: () => new Node() };
  const win = Object.assign(new EventTarget(), { scrollY: 0, navigator: { language: "ko-KR" } });
  offerSwipeToHideToolbar(win as unknown as Window, doc as unknown as Document, () => {});
  const hint = body.children.find(child => child.className === "swipe-hint")!;
  const scrollTo = (y: number) => { win.scrollY = y; win.dispatchEvent(new Event("scroll")); };
  return { root, hint, scrollTo, skip: hint.children.at(-1)! };
}

it("asks for a swipe while the page is at the top and steps aside once it has scrolled", () => {
  const { root, hint, scrollTo } = phone();
  expect(root.classes.has("soft-fullscreen")).toBe(true);
  expect(hint.hidden).toBe(false);
  scrollTo(40);
  expect(hint.hidden).toBe(true);
  scrollTo(0); // a tap on the status bar scrolls back up and the bars return
  expect(hint.hidden).toBe(false);
});

it("stays away after the player skips it", () => {
  const { hint, scrollTo, skip } = phone();
  skip.dispatchEvent(new Event("click"));
  expect(hint.hidden).toBe(true);
  scrollTo(0);
  expect(hint.hidden).toBe(true);
});

it.each([
  ["ko", ["화면을 위로 밀어 올려 주세요", "주소창이 접히고 성소가 더 넓어져요.", "그냥 할게요"]],
  ["en", ["Swipe up gently", "The address bar tucks away for a wider sanctuary view.", "Keep as is"]],
] as const)("words the hint from the language file and has the same words without it (%s)", (lang, words) => {
  const guide = translations(lang).ui.installGuide as { swipe?: { title: string; body: string; dismiss: string } };
  const original = guide.swipe;
  onTestFinished(() => { if (original) guide.swipe = original; else delete guide.swipe; });
  const shown = () => phone(lang).hint.children.map(child => child.textContent);
  delete guide.swipe;
  expect(shown()).toEqual(words);
  guide.swipe = { title: "T", body: "B", dismiss: "D" };
  expect(shown()).toEqual(["T", "B", "D"]);
});
