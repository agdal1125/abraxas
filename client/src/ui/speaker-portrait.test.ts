import { describe, expect, it, onTestFinished, vi } from "vitest";
import { translations } from "../content";
import { PORTRAIT_FILES, portraitElement, portraitFor } from "./speaker-portrait";

describe("speaker portraits", () => {
  for (const lang of ["ko", "en"] as const) {
    const { ui } = translations(lang);
    it(`maps every ${lang} speaker tag to one of its own portraits`, () => {
      expect([ui.npc.lumi, ui.npc.moka, ui.npc.echo, ui.npc.or].map(name => portraitFor(name, ui))).toEqual(["sola", "pomu", "selen", "tors"]);
      expect([ui.questNpc.s1j2, ui.questNpc.v1j2, ui.questNpc.t1p2, ui.questNpc.s2j2].map(name => portraitFor(name, ui))).toEqual(["garland", "hearth", "archive", "anvil"]);
      expect([ui.names.postman, ui.names.demi, ui.names.dogUnknown, ui.names.shoreSprite, ui.names.littleSprite].map(name => portraitFor(name, ui))).toEqual(["wisp", "demi", "demi", "shore", "little-a"]);
    });
    it(`leaves the ${lang} player and unknown names without a portrait`, () => {
      expect(portraitFor(ui.names.player, ui)).toBeNull();
      expect(portraitFor("Abraxas", ui)).toBeNull();
      expect(portraitFor("toString", ui)).toBeNull();
    });
  }

  it("draws a still, unlabelled picture that screen readers skip", () => {
    const element = () => { const attrs: Record<string, string> = {}; const node = { className: "", dataset: {} as Record<string, string>, children: [] as unknown[], alt: "x", src: "", setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k] ?? null, append: (...c: unknown[]) => node.children.push(...c), querySelector: () => node.children[0], classList: { contains: (name: string) => node.className.split(" ").includes(name) } }; return node; };
    vi.stubGlobal("document", { createElement: element });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const still = portraitElement("sola", false), fresh = portraitElement("demi", true);
    expect(still.getAttribute("aria-hidden")).toBe("true");
    expect(still.querySelector("img")?.alt).toBe("");
    expect(still.querySelector("img")?.src).toContain("assets/abraxas/portraits/sola.webp");
    expect(still.classList.contains("is-new")).toBe(false);
    expect(fresh.classList.contains("is-new")).toBe(true);
    expect(new Set(PORTRAIT_FILES).size).toBe(PORTRAIT_FILES.length);
  });
});
