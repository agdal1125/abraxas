import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
function forbidden(text, lang) {
  return /[a-z]\d[a-z]\d/i.test(text) || (lang === "ko"
    ? /(?<![A-Za-z0-9])[ABCD](?![A-Za-z0-9])/.test(text)
    : /(?<![A-Za-z0-9])(?:[BCD](?![A-Za-z0-9])|A(?=\s*[:：,.!?]|['’]s\b|$|\s+(?:asks|offers|lays|welcomes|points|holds|says|walks|tells|arrives|and\b|at\b))|(?:to|with|and)\s+A(?![A-Za-z0-9]))/.test(text));
}
assert.ok(forbidden("A가 왔다", "ko"));
assert.ok(forbidden("B에게 돌아가자", "ko"));
assert.ok(forbidden("A asks for help", "en"));
assert.ok(forbidden("I'm A. Hello!", "en"));
assert.ok(forbidden("A arrives at the plaza", "en"));
assert.ok(forbidden("Return to B", "en"));
assert.ok(forbidden("v1j2: Hello", "en"));
assert.ok(!forbidden("A warm breeze arrives.", "en"));

function strings(value, path = "") {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, entry]) => strings(entry, path ? `${path}.${key}` : key));
  return [];
}
// Allowed speakers: docs/design/cosmic-overhaul-canon.md section 2.2.
const speakers = {
  ko: new Set(["주인공", "문지기령", "???", "데미", "솔라", "포무", "셀렌", "토르스", "작은 정령", "빛줄 정령", "온기 정령", "서고 정령", "물가 정령", "유랑 정령", "모루 정령"]),
  en: new Set(["You", "Threshold Wisp", "???", "Demi", "Sola", "Pomu", "Selen", "Tors", "Little Sprite", "Garland Sprite", "Hearth Sprite", "Archive Sprite", "Shore Sprite", "Drifter Sprite", "Anvil Sprite"]),
};
// Retired human-village names, places and gendered pronouns must not reach the screen.
// Dog words are allowed again: Demi is the white puppy of the opening film (2026-12-04).
const legacy = {
  ko: /우체부|우편|(?<![가-힣])루미|모카|에코|(?<![가-힣])오르(?=(?:가|와|에게|랑|의|도|야)?(?:[^가-힣]|$))|주민|무대지기|시식 안내인|책 정리인|낚시꾼|(?<![가-힣])상인|공방 조수|도리마을|빵집|대장간|도서관|그녀|(?<![가-힣])그이(?:가|는|를|의|에게)?(?![가-힣])/u,
  en: /Mail Carrier|\b[Mm]ail|\bLumi\b|\bMoka\b|\bEcho\b|\bOr(?=[:,'’!?.]|\s+(?:asks|says|nods|hands|is|was|and|looks|smiles|holds|turns|gives|points|walks|waits)\b)|\b(?:with|to|and|for|from|asks?|tell|meet|help|visit)\s+Or\b|\bDori\b|Stagehand|Tasting Guide|Book Keeper|\bFishers?\b|\bAnglers?\b|\bMerchants?\b|Workshop Apprentice|\b[Nn]eighbors?\b|\b[Vv]illag(?:e|er|ers)\b|\b[Bb]akery\b|\b[Ss]mithy\b|\b[Ll]ibrary\b|\b(?:[Hh]e|[Ss]he|[Hh]im|[Hh]er|[Hh]is|[Hh]ers|[Hh]imself|[Hh]erself)\b/u,
};
assert.ok(legacy.ko.test("모카에게 가 보자") && legacy.ko.test("오르, 고마워") && legacy.ko.test("그녀가 웃는다"));
assert.ok(!legacy.ko.test("언덕을 오르는 길") && !legacy.ko.test("별빛이 떠오른다"));
assert.ok(legacy.en.test("Walk with Lumi") && legacy.en.test("Or nods slowly") && legacy.en.test("She smiles"));
assert.ok(!legacy.en.test("Or maybe the quiet path") && !legacy.en.test("Tors nods, then the bell's echo fades.") && !legacy.en.test("There, where the theme hides"));
const failures = [];
const check = (where, text, lang) => { const hit = text.match(legacy[lang]); if (hit) failures.push(`${where}: retired name "${hit[0]}" in: ${text}`); };
const broken = (text, unknown = false) => /\uFFFD|[\u1100-\u11ff]|\?{2,}/u.test(unknown ? text.replaceAll('???', '') : text);
assert.ok(broken('??') && broken('\uFFFD') && broken('???') && !broken('???', true));
for (const lang of ["ko", "en"]) {
  for (const file of await readdir(join(root, "content/i18n", lang))) {
    if (!file.endsWith(".json")) continue;
    const values = strings(JSON.parse(await readFile(join(root, "content/i18n", lang, file), "utf8")));
    for (const [key, text] of values) {
      assert.ok(!forbidden(text, lang) && !broken(text, file === 'ui.json' && key === 'names.dogUnknown' && text === '???'), `${lang}/${file}: ${text}`);
      check(`${lang}/${file} ${key}`, text, lang);
    }
  }
  for (const file of await readdir(join(root, "content/ink", lang))) {
    if (!file.endsWith(".ink")) continue;
    const source = await readFile(join(root, "content/ink", lang, file), "utf8");
    const visible = source.replace(/^\s*(?:===.*|->.*)$/gm, "").replace(/#\s*(?:item|pick):[\w]+/g, "");
    for (const line of visible.split(/\r?\n/)) {
      const text = line.trim();
      assert.ok(!forbidden(text, lang) && !broken(text, /^\?\?\?[:：]/.test(text) || /^(?:\?\?\?가|\?\?\?는|\?\?\?이|\?\?\?\s)/.test(text)), `${lang}/${file}: ${line}`);
      const speaker = text.match(/^([^:{}]+):\s+/)?.[1];
      if (speaker && speaker.split(/\s+/).length <= 2 && !speakers[lang].has(speaker)) failures.push(`${lang}/${file}: unknown speaker ${speaker}`);
      if (text && !text.startsWith("//")) check(`${lang}/${file}`, text, lang);
    }
  }
}
const scoring = JSON.parse(await readFile(join(root, "content/scoring/items.json"), "utf8"));
for (const item of [...scoring.items, ...scoring.tiebreakers]) {
  for (const text of [item.situation, ...Object.values(item.picks).map((pick) => pick.text)]) {
    assert.ok(!forbidden(text, "ko"), `${item.id}: ${text}`);
    check(`scoring ${item.id}`, text, "ko");
  }
}
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("Visible names: i18n, ink and scoring text verified.");
