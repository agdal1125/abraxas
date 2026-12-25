import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { SPRITES } from "../scenes/sprite-figure";
import { data, translations } from "../content";
import { measuredPortrait, PORTRAIT_FILES, portraitElement, portraitFor } from "./speaker-portrait";

describe("speaker portraits", () => {
  for (const lang of ["ko", "en"] as const) {
    const { ui } = translations(lang);
    it(`maps every ${lang} speaker tag to one of its own portraits`, () => {
      expect([ui.npc.lumi, ui.npc.moka, ui.npc.echo, ui.npc.or].map(name => portraitFor(name, ui))).toEqual(["sola", "pomu", "selen", "tors"]);
      expect([ui.questNpc.s1j2, ui.questNpc.v1j2, ui.questNpc.t1p2, ui.questNpc.s2j2].map(name => portraitFor(name, ui))).toEqual(["garland", "hearth", "archive", "anvil"]);
      expect([ui.names.postman, ui.names.demi, ui.names.dogUnknown, ui.names.shoreSprite, ui.names.littleSprite].map(name => portraitFor(name, ui))).toEqual(["wisp", "demi", "demi", "shore", "little-a"]);
    });
    it(`gives the second little sprite its own picture under the same ${lang} name`, () => {
      expect(portraitFor(ui.names.littleSprite, ui, "little-b")).toBe("little-b");
      expect(portraitFor(ui.names.littleSprite, ui, "bogus")).toBe("little-a");
      expect(portraitFor(ui.npc.lumi, ui, "little-b")).toBe("sola");
    });
    it(`shows the tucked seed only for Pomu's ${lang} variant`, () => {
      expect(portraitFor(ui.npc.moka, ui, "pomu-tucked")).toBe("pomu-tucked");
      expect(portraitFor(ui.npc.lumi, ui, "pomu-tucked")).toBe("sola");
    });
    it(`recognizes the ${lang} player and leaves unknown names without a portrait`, () => {
      expect(portraitFor(ui.names.player, ui)).toBe("player");
      expect(portraitFor("Abraxas", ui)).toBeNull();
      expect(portraitFor("toString", ui)).toBeNull();
    });
  }

  it("has a dedicated portrait for every voiced world model", () => {
    // The drifter appears in the world, but only the narrator describes the pair at the shore.
    const voiced = Object.values(SPRITES).map(actor => actor.file).filter(file => file !== "drifter");
    expect([...PORTRAIT_FILES].sort()).toEqual([...voiced, "pomu-tucked"].sort());
    for (const file of PORTRAIT_FILES) {
      const bytes = readFileSync(new URL(`../../public/assets/abraxas/portraits/${file}.webp`, import.meta.url));
      expect(bytes.toString("ascii", 8, 16), file).toBe("WEBPVP8X");
      expect(bytes[20]! & 0x10, file).toBe(0x10);
      expect([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], file).toEqual([192, 192]);
    }
  });

  it("uses the unmodified December 16 illustrations for every NPC but Demi, including both Pomu states", () => {
    const originals = new URL("../../../docs/reviews/2026-12-24-cast/portraits-1216/", import.meta.url);
    for (const file of PORTRAIT_FILES) {
      if (file === "player") continue;
      const name = file === "pomu-tucked" ? "pomu" : file;
      const actual = readFileSync(new URL(`../../public/assets/abraxas/portraits/${file}.webp`, import.meta.url));
      // Demi was redrawn in T054 together with the new model.
      if (file === "demi") { expect(createHash("sha256").update(actual).digest("hex")).toBe("1448525ef974c48f1cd28086ebe4d0ce8d0a545a624e076381428897abae58d0"); continue; }
      expect(actual.equals(readFileSync(new URL(name + ".webp", originals))), file).toBe(true);
    }
  });

  it("draws a still, unlabelled picture that screen readers skip", () => {
    const element = () => { const attrs: Record<string, string> = {}; const node = { className: "", dataset: {} as Record<string, string>, children: [] as unknown[], alt: "x", src: "", setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k] ?? null, append: (...c: unknown[]) => node.children.push(...c), querySelector: () => node.children[0], classList: { contains: (name: string) => node.className.split(" ").includes(name) } }; return node; };
    vi.stubGlobal("document", { createElement: element });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const still = portraitElement("sola", false), fresh = portraitElement("demi", true);
    expect(still.getAttribute("aria-hidden")).toBe("true");
    expect(still.querySelector("img")?.alt).toBe("");
    expect(still.querySelector("img")?.src).toContain("assets/abraxas/portraits/sola.webp");
    expect(still.classList.contains("is-new")).toBe(false);
    expect(portraitElement("player", false).querySelector("img")?.src).toContain("assets/abraxas/portraits/player.webp");
    expect(fresh.classList.contains("is-new")).toBe(true);
    expect(new Set(PORTRAIT_FILES).size).toBe(PORTRAIT_FILES.length);
  });
});

describe("portraits beside measured choices", () => {
  const items = [...data.items, ...data.tiebreakers];
  const npcOf = (id: string) => { const item = items.find(candidate => candidate.id === id); return item && "npc" in item ? item.npc : null; };
  // The line left on screen above an item's choices: the nearest spoken or narrated line before its first choice.
  const askers = (lang: "ko" | "en") => {
    const found = new Map<string, string>();
    const dir = new URL(`../../../content/ink/${lang}/`, import.meta.url);
    for (const file of readdirSync(dir).filter(name => name.endsWith(".ink"))) {
      const lines = readFileSync(new URL(file, dir), "utf8").split(/\r?\n/).map(line => line.trim());
      lines.forEach((line, index) => {
        const id = line.startsWith("*") ? line.match(/# item:(\w+)/)?.[1] : undefined;
        if (!id || found.has(id)) return;
        for (let i = index - 1; i >= 0; i--) {
          const prev = lines[i]!;
          if (!prev || prev.startsWith("*") || prev.startsWith("->") || prev.startsWith("//") || prev.startsWith("~") || prev.startsWith("#")) continue;
          if (!prev.startsWith("===")) found.set(id, prev);
          break;
        }
      });
    }
    return found;
  };

  it("keeps a face only in its own episode", () => {
    expect(measuredPortrait("tors", "or")).toBe("tors");
    expect(measuredPortrait("anvil", "or")).toBe("anvil");
    expect(measuredPortrait("selen", "or")).toBeNull();
    expect(measuredPortrait("tors", null)).toBeNull();
    expect(measuredPortrait(null, "or")).toBeNull();
  });

  for (const lang of ["ko", "en"] as const) {
    it(`hides the face only beside festival_02-04 in ${lang}, and never shows one beside an item with no npc`, () => {
      const { ui } = translations(lang);
      const hidden: string[] = [];
      for (const [id, line] of askers(lang)) {
        const speaker = portraitFor(line.match(/^([^:]+):/)?.[1]?.trim() ?? "", ui);
        const shown = measuredPortrait(speaker, npcOf(id));
        if (npcOf(id) === null) expect(shown, id).toBeNull();
        if (speaker && speaker !== "player" && !shown) hidden.push(id);
      }
      expect(hidden.sort()).toEqual(["festival_02", "festival_03", "festival_04"]);
    });
  }
});

describe("portrait variants", () => {
  // Lumi's errand sends the player to lumi-neighbor-1 (resident-villager-a) and then lumi-neighbor-2 (resident-villager-b).
  for (const lang of ["ko", "en"] as const) {
    it(`uses portrait tags only on the intended ${lang} lines`, () => {
      const dir = new URL(`../../../content/ink/${lang}/`, import.meta.url);
      const tagged: string[] = [];
      for (const file of readdirSync(dir).filter(name => name.endsWith(".ink"))) {
        let knot = "";
        for (const line of readFileSync(new URL(file, dir), "utf8").split(/\r?\n/)) {
          knot = line.match(/^===\s*(\w+)\s*===/)?.[1] ?? knot;
          if (/^#\s*portrait:/.test(line.trim())) tagged.push(`${knot} ${line.trim()}`);
        }
      }
      expect(tagged.sort()).toEqual([
        "lumi_notice_second_a # portrait:little-b",
        "moka_completed # portrait:pomu-tucked",
        "moka_report # portrait:pomu-tucked",
      ]);
    });
  }
});
