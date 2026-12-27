import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const lines = [
  "주인공: …여긴 어디지? 이름도 떠오르지 않아.",
  "셀렌: 갓 깨어난 별의 아이구나.",
  "포무: 어서 와. 마침 손이 필요했어.",
  "토르스: 공명의 종을 빚고 있다.",
  "솔라: 바람 악사들이 악보를 펼쳤어!",
  "문지기령: 네 마음이 향한 곳도 기억의 한 조각이란다."
];

function checkSteps(buffer) {
  const rate = 48000;
  assert.equal(buffer.length, rate * 4 * 4);
  const pcm = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4);
  let last = -rate, count = 0;
  for (let i = 0; i < pcm.length; i++) {
    const level = Math.abs(pcm[i]);
    assert.ok(level < 1, "Invalid or clipped step");
    if (level < 1e-8) continue;
    if (i - last > rate * .05) {
      assert.ok(Math.abs(i / rate - (.04 + count * .56)) < .0001, "Footfall out of sync");
      count++;
    }
    last = i;
  }
  assert.equal(count, 6);
}

export async function capture({ evaluate, send, out }) {
  const dir = join(out, "village");
  mkdirSync(dir, {recursive:true});
  const chapters = ["prologue", "ep_echo", "ep_moka", "ep_or", "ep_lumi", "prologue"];
  lines.forEach((line, i) => {
    const source = new URL("../../../../content/ink/ko/" + chapters[i] + ".ink", import.meta.url);
    assert.ok(readFileSync(source, "utf8").split(/\r?\n/).includes(line), "Check the source dialogue for " + chapters[i]);
  });
  const script = readFileSync(new URL("./village.js", import.meta.url), "utf8");
  const config = {width:768, height:432, ratio:5, lines};
  const size = await evaluate("(" + script + ")(" + JSON.stringify(config) + ")");
  assert.deepEqual(size, [768,432,3840,2160]);
  const steps = Buffer.from(await evaluate("footfalls()"), "base64");
  checkSteps(steps);
  writeFileSync(join(out, "moss.f32le"), steps);

  // The last pose lines up with the very first frame of the title.
  for (let i = 270; i < 798; i++) {
    const text = await evaluate("compose(" + i + ")");
    const id = i < 360 ? 0 : Math.min(5, 1 + Math.floor((i - 360) / 75));
    const expected = lines[id].replace("주인공:", "별의 아이:").split(": ");
    assert.deepEqual(text, [...expected, "게임 화면 재구성"]);
    const {data} = await send("Page.captureScreenshot", {format:"png", fromSurface:true});
    const png = Buffer.from(data, "base64");
    assert.ok(png.length > 200000 && png.readUInt32BE(0) === 0x89504e47, "Empty shot at " + i);
    assert.equal(png.readUInt32BE(16), 1920);
    assert.equal(png.readUInt32BE(20), 1080);
    assert.equal(png.toString("ascii", png.length - 8, png.length - 4), "IEND");
    writeFileSync(join(dir, String(i).padStart(4, "0") + ".png"), png);
    if (i % 30 === 0 || i === 797) console.log("Village", i, "/ 797");
  }
}
