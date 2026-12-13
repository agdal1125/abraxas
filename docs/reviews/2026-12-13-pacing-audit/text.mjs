// Counts what a first-time Korean player reads and taps per segment, in server (snapshot) mode.
// Usage: node text.mjs <repo root>
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2];
const ink = {};
const knots = {};
for (const f of ["prologue", "hub", "ep_lumi", "ep_moka", "ep_echo", "ep_or", "interlude_1", "interlude_2", "interlude_3", "festival", "gate", "confession", "last_walk", "ending"]) {
  let cur = null;
  for (const raw of readFileSync(join(root, "content/ink/ko", f + ".ink"), "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(/^===\s*(\S+)\s*===/);
    if (m) { cur = m[1]; knots[cur] = { lines: [], choices: [] }; continue; }
    if (!cur || !line || line.startsWith("->") || line.startsWith("#")) continue;
    if (line.startsWith("*")) { knots[cur].choices.push(line.replace(/^\*\s*\[/, "").replace(/#.*$/, "").replace(/\]\s*$/, "").trim()); continue; }
    knots[cur].lines.push(line);
  }
}
const ui = JSON.parse(readFileSync(join(root, "content/i18n/ko/ui.json"), "utf8"));
const reactions = JSON.parse(readFileSync(join(root, "content/i18n/ko/dialogue.json"), "utf8")).reactions;
const reactionChars = id => { const r = reactions[id]; return Math.round((r.empathy.length + r.thinking.length) / 2) + 4; };

// Model constants (stated in the report).
const CPS = { low: 8, exp: 6, high: 4.5 };          // Korean characters per second
const FLIP = 0.5;                                   // seconds per card flip (tap)
const PAIR = { low: 8, exp: 15, high: 25 };         // seconds per measured choice (read options + decide)

// A segment is a list of steps: ["knot", name, opts] | ["choice", knot, itemId] | ["card", text] | ["fixed", seconds, label] | ["pick", options[], label]
function seg(name, steps) {
  const game = { low: 0, exp: 0, high: 0 }; let cards = 0, chars = 0, taps = 0, items = 0, picks = 0, fixed = 0, choiceChars = 0;
  for (const s of steps) {
    if (s[0] === "knot" || s[0] === "choice") {
      const k = knots[s[1]]; if (!k) throw new Error("no knot " + s[1]);
      let lines = k.lines.slice();
      // postman_* pairs: lines 2+3 share a card (game.ts narrative), postman_name pairs 1+2.
      const paired = s[2]?.paired ?? 0;
      chars += lines.join("").length; cards += lines.length - paired; taps += lines.length - paired;
      if (s[0] === "choice") {
        // Non-prologue choice knots: the last line is a tap card AND then the choice prompt (advance() only breaks early for prologue).
        if (s[2]?.prologue) taps -= 1;
        if (lines.length === 0) {} // festival_01 shows an empty prompt
        items++; taps += 2; choiceChars += k.choices.join("").length; // choice tap + reaction tap
        chars += reactionChars(s[3] ?? s[1]); cards += 1;
      }
    } else if (s[0] === "card") { chars += s[1].length; cards++; taps++; }
    else if (s[0] === "fixed") { fixed += s[1]; }
    else if (s[0] === "pick") { picks++; taps++; choiceChars += s[1].join("").length; }
    else if (s[0] === "tap") { taps += s[1]; }
    else if (s[0] === "game") { game.low += s[1]; game.exp += s[2]; game.high += s[3]; }
  }
  const t = k => chars / CPS[k] + taps * FLIP + items * PAIR[k] + picks * PAIR[k] * 0.6 + fixed + game[k];
  return { name, cards, chars, taps, items, picks, choiceChars, fixed, low: t("low"), exp: t("exp"), high: t("high") };
}
const C = (k, item, extra = {}) => ["choice", k, extra, item];
const K = (k, o) => ["knot", k, o];
const chime = ["card", ui.hud.resonanceChime];

const segments = [
  seg("opening (intent+film+demi+postman)", [["card", ui.intent.text], ["fixed", 24, "film"], K("demi_follow"), ["fixed", 2.1, "walk"], K("postman_intro", { paired: 1 }), ["card", ui.howTo.choose]]),
  seg("prologue_01..03+name", [C("prologue_01", "prologue_01", { prologue: true }), K("postman_name", { paired: 1 }), ["fixed", 8, "name input"], K("postman_named", { paired: 1 }), ["fixed", 2.7, "walk"], C("prologue_02", "prologue_02", { prologue: true }), ["fixed", 2.5, "walk"], C("prologue_03", "prologue_03", { prologue: true }), K("prologue_outro")]),
  seg("hub_intro", [K("hub_intro")]),
  seg("ep_lumi", [C("lumi_choose_01", "lumi_01"), ["tap", 1], C("lumi_choose_02", "lumi_02"), ["tap", 1], C("lumi_choose_03", "lumi_03"), K("lumi_notice_first_a"), K("lumi_notice_second_a"), K("lumi_stagekeeper"), C("lumi_choose_04", "lumi_04"), ["tap", 1], C("lumi_choose_05", "lumi_05"), ["tap", 1], C("lumi_choose_06", "lumi_06"), ["tap", 1], K("lumi_report"), K("lumi_completed"), chime, ["game", 18, 27, 40]]),
  seg("ep_moka", [C("moka_meet", "moka_01"), K("moka_delivered"), C("moka_reservation", "moka_02"), ["tap", 1], C("moka_choose_display", "moka_03"), K("moka_arrange"), C("moka_share", "moka_04"), ["tap", 1], C("moka_order", "moka_05"), ["tap", 1], C("moka_feedback", "moka_06"), K("moka_report"), K("moka_completed"), chime, ["game", 8, 14, 30]]),
  seg("ep_echo", [C("echo_choose_01", "echo_01"), ["tap", 2], C("echo_choose_02", "echo_02"), ["tap", 2], C("echo_choose_03", "echo_03"), ["tap", 1], K("echo_organizer"), C("echo_choose_04", "echo_04"), K("echo_reading"), C("echo_choose_05", "echo_05"), ["tap", 1], C("echo_choose_06", "echo_06"), ["tap", 1], K("echo_report"), K("echo_completed"), chime, ["game", 10, 18, 30]]),
  seg("ep_or", [C("or_choose_01", "or_01"), ["tap", 1], C("or_choose_02", "or_02"), K("or_find_sand_b"), ["tap", 2], C("or_choose_03", "or_03"), ["tap", 1], K("or_assistant"), C("or_choose_04", "or_04"), K("or_review_a"), ["pick", ["link", "hint", "auto"], "lantern_link"], C("or_choose_05", "or_05"), ["tap", 1], C("or_choose_06", "or_06"), K("or_finish_b"), ["tap", 1], K("or_report_b"), K("or_completed"), chime, ["game", 6, 12, 20]]),
  seg("interlude_1", [K("interlude_1_intro"), C("interlude_1_01", "interlude_1_01"), C("interlude_1_02", "interlude_1_02"), K("interlude_1_outro"), K("hub_return")]),
  seg("interlude_2", [K("interlude_2_intro"), C("interlude_2_01", "interlude_2_01"), C("interlude_2_02", "interlude_2_02"), K("interlude_2_outro_a"), K("hub_return")]),
  seg("interlude_3", [K("interlude_3_intro"), C("interlude_3_01", "interlude_3_01"), C("interlude_3_02", "interlude_3_02"), K("interlude_3_outro"), K("hub_return")]),
  seg("festival", [K("festival_intro"), C("festival_01", "festival_01"), C("festival_02", "festival_02"), C("festival_03", "festival_03"), C("festival_04", "festival_04"), K("festival_lights"), C("festival_05", "festival_05"), K("festival_companion_intro"), ["pick", Object.values(ui.festival.companion), "companion"], K("festival_companion_moka"), K("festival_outro")]),
  seg("gate", [["card", ui.hud.fragmentsGate], K("gate_intro"), C("gate_a", "gate_a"), C("gate_b", "gate_b"), C("gate_c", "gate_c"), C("gate_d", "gate_d"), K("gate_outro")]),
  seg("demi_reveal+last_walk", [K("demi_reveal"), K("walk_intro"), K("walk_lumi_A_steady"), K("walk_moka_B_steady"), K("walk_echo_B_steady"), K("walk_or_A_steady")]),
  seg("confession (4 ideal picks)", [K("confession_intro"), ["card", ui.confession.auraPrompt], ["pick", Object.values(ui.confession.aura), "aura"], ["card", ui.confession.bondPrompt], ["pick", Object.values(ui.confession.bond), "bond"], ["card", ui.confession.targetPrompt], ["pick", ["a", "b", "c", "d"], "target"], ["card", ui.confession.reasonPrompt], ["pick", Object.values(ui.confession.reason), "reason"], K("confession_send"), K("confession_moka_aligned"), ["fixed", 0.9, "egg"], K("ending_shell"), K("ending_cards")]),
];
let tot = { low: 0, exp: 0, high: 0, chars: 0, taps: 0, items: 0 };
console.log("segment | cards | chars | taps | items | picks | choiceChars | low | exp | high (s, walking excluded)");
for (const s of segments) {
  console.log(`${s.name} | ${s.cards} | ${s.chars} | ${s.taps} | ${s.items} | ${s.picks} | ${s.choiceChars} | ${s.low.toFixed(0)} | ${s.exp.toFixed(0)} | ${s.high.toFixed(0)}`);
  for (const k of ["low", "exp", "high", "chars", "taps", "items"]) tot[k] += s[k];
}
console.log("TOTAL", JSON.stringify(Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v)]))));
// Duplicate prompt taps: one per non-prologue choice knot that has at least one line.
const ids = Object.keys(knots).filter(k => knots[k].choices.length && !k.startsWith("prologue_") && knots[k].lines.length);
console.log("duplicate-prompt choice knots:", ids.length, ids.join(","));
// Per-knot detail for the episode/festival choice knots: lines before the choice, chars.
for (const k of Object.keys(knots)) if (knots[k].choices.length) console.log(`  ${k}: lines=${knots[k].lines.length} chars=${knots[k].lines.join("").length} choiceChars=${knots[k].choices.join("").length}`);
