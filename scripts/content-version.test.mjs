import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { contentVersion } from "./content-version.mjs";

// Keep the choice contract, every speaker, beat and branch, and the recorded and canonical lines intact.
// Only presentation text and the new derived ending fields can vary across these builds.
function projectEnding(root) {
  const mask = value => JSON.parse(JSON.stringify(value, (_, part) =>
    typeof part === "string" ? (part.match(/\{\w+\}/g) ?? []).sort().join("") : part));
  for (const lang of ["ko", "en"]) {
    const file = join(root, "content/i18n", lang, "ui.json");
    const ui = JSON.parse(readFileSync(file, "utf8"));
    ui.confession = mask(ui.confession);
    ui.festival.companionMemory = mask(ui.festival.companionMemory);
    ui.discoveries.ending = mask(ui.discoveries.ending);
    for (const key of ["reading", "traits", "gateSource", "fromGate", "gateAlignment", "evidence", "picture", "change"]) delete ui.result[key];
    delete ui.result.moments.boundary;
    for (const pole of Object.values(ui.result.poles)) delete pole.both;
    for (const key of ["title", "resonance", "ideal", "askYourself", "reflection", "first", "nextMirror", "previous",
      "review", "shareFirst", "confirmRestart", "continueEnding", "poles", "restart", "share", "values", "moments", "experiment"]) {
      ui.result[key] = mask(ui.result[key]);
    }
    writeFileSync(file, JSON.stringify(ui));

    for (const scene of ["gate", "last_walk", "confession", "ending"]) {
      const path = join(root, "content/ink", lang, scene + ".ink");
      let knot, beat;
      const lines = readFileSync(path, "utf8").split("\n").map(line => {
        if (line.startsWith("=== ")) { knot = line.split(" ")[1]; beat = 0; return line; }
        if (!line || line.startsWith("->") || scene === "gate" && knot !== "gate_outro") return line;
        beat++;
        if (knot === "ending_cards" && beat === 1 || lang === "ko" && knot === "ending_shell" && beat === 5) return line;
        assert.doesNotMatch(line, /^\s*[-+=]|[\[\]{}#<>*|~]/);
        return (line.match(/^[^:：]+[:：] /)?.[0] ?? "") + "_";
      });
      writeFileSync(path, lines.join("\n"));
    }
  }
}

test("supported saves differ only in the ending presentation and the Korean player name", t => {
  const repo = dirname(import.meta.dirname);
  const versions = JSON.parse(readFileSync(join(repo, "content/save-compatibility.json"), "utf8"));
  assert.equal(contentVersion(repo), versions.build, "Review save compatibility before changing the target build");
  const root = mkdtempSync(join(tmpdir(), "abraxas-rename-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ["scoring", "quests", "i18n", "ink"]) {
    cpSync(join(repo, "content", dir), join(root, "content", dir), { recursive: true });
  }
  projectEnding(root);
  // T062–T064, after the rename.
  assert.equal(versions.renamed, "sha256:50747df1321b671e4e2590186d4df79b56f059e279f45d3499796c193158229f");
  assert.equal(contentVersion(root), "sha256:c5df02f28d2c6bbe604301f7409a28feba94202b10ab3c513a218f1644d54346");
  for (const path of ["i18n/ko/ui.json", "ink/ko/prologue.ink", "ink/ko/ep_echo.ink"]) {
    const file = join(root, "content", path);
    const text = readFileSync(file, "utf8");
    assert.ok(text.includes("별의 아이"));
    writeFileSync(file, text.replace("별의 아이", name => name.replace("의 ", "")));
  }
  // T060–T061, before the rename.
  assert.equal(versions.saved, "sha256:0fddf53d0e6116eb706308e3b92702846807e9594867102d7422cd562bd526ea");
  assert.equal(contentVersion(root), "sha256:a7945860b403c4ae76dd0b61ced8d10dc9de62243273c9b39d560c25d9ba25e9");
});

const files = [
  "content/scoring/items.json", "content/scoring/npcs.json", "content/scoring/rules.json",
  ...["moka", "lumi", "echo", "or"].map(npc => `content/quests/${npc}-errand.json`),
  ...["ko", "en"].flatMap(lang => [`content/i18n/${lang}/text.json`, `content/ink/${lang}/story.ink`]),
];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "abraxas-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), `fixture ${path}\n`);
  }
  return root;
}

for (const npc of ["lumi", "echo", "or"]) {
  test(`${npc} contract changes the version and is required`, t => {
    const root = fixture(t);
    const path = join(root, `content/quests/${npc}-errand.json`);
    const original = contentVersion(root);
    writeFileSync(path, "changed\n");
    assert.notEqual(contentVersion(root), original);
    unlinkSync(path);
    assert.throws(() => contentVersion(root), { code: "ENOENT" });
  });
}

test("existing inputs and raw line endings affect a reproducible version", t => {
  const root = fixture(t);
  const original = contentVersion(root);
  assert.match(original, /^sha256:[0-9a-f]{64}$/);
  assert.equal(contentVersion(root), original);
  for (const path of files) {
    const fullPath = join(root, path);
    writeFileSync(fullPath, `fixture ${path}\r\n`);
    assert.notEqual(contentVersion(root), original, path);
    writeFileSync(fullPath, `fixture ${path}\n`);
  }
  assert.equal(contentVersion(root), original);
  writeFileSync(join(root, "content/i18n/ko/ignored.txt"), "ignored");
  assert.equal(contentVersion(root), original);
});
