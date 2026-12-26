// iPhone browsers (Safari, and Chrome which runs on the same engine) have no element fullscreen. They do fold their
// address bar away while the page is scrolled down, so the page is made taller than the screen and the player is asked
// to swipe up once. The game box is position: fixed and follows the visible viewport, so it stays put while the page
// underneath scrolls. Tapping the status bar scrolls back to the top; the hint then comes back.

import { translations } from "./content";

type SwipeCopy = { title: string; body: string; dismiss: string };

// Used only while a language file has no `installGuide.swipe`.
const FALLBACK: Record<"ko" | "en", SwipeCopy> = {
  ko: { title: "화면을 위로 밀어 올려 주세요", body: "주소창이 접히고 성소가 더 넓어져요.", dismiss: "그냥 할게요" },
  en: { title: "Swipe up gently", body: "The address bar tucks away for a wider sanctuary view.", dismiss: "Keep as is" },
};

export function swipeCopy(lang: "ko" | "en"): SwipeCopy {
  const { swipe } = translations(lang).ui.installGuide as { swipe?: Partial<SwipeCopy> };
  return { ...FALLBACK[lang], ...swipe };
}

export function offerSwipeToHideToolbar(win: Window, doc: Document, changed: () => void): HTMLElement {
  doc.documentElement.classList.add("soft-fullscreen");
  const spacer = doc.createElement("div"), hint = doc.createElement("div");
  const title = doc.createElement("strong"), detail = doc.createElement("span"), skip = doc.createElement("button");
  spacer.className = "soft-fullscreen-spacer"; spacer.setAttribute("aria-hidden", "true");
  hint.className = "swipe-hint"; hint.setAttribute("role", "status");
  skip.type = "button";
  hint.append(title, detail, skip); doc.body.append(spacer, hint);

  let skipped = false;
  // Scrolled at all means the browser has folded its bars; back at the very top means they are showing again.
  const update = () => {
    const hidden = skipped || win.scrollY > 0;
    const lang = doc.documentElement.lang === "en" ? "en" : "ko";
    if (!hidden && hint.lang !== lang) {
      hint.lang = lang;
      const copy = swipeCopy(lang);
      title.textContent = copy.title; detail.textContent = copy.body; skip.textContent = copy.dismiss;
    }
    if (hidden === hint.hidden) return;
    hint.hidden = hidden; changed();
  };
  skip.addEventListener("click", () => { skipped = true; update(); });
  win.addEventListener("scroll", update, { passive: true });
  win.addEventListener("resize", update);
  win.addEventListener("orientationchange", update);
  update();
  return hint;
}
