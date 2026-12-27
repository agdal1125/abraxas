// The first-light launcher owns the temporary Chrome profile and the localhost connection.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const script = name => readFileSync(new URL(name, import.meta.url), "utf8");
const data = (file, mime) => "data:" + mime + ";base64," + readFileSync(file, "base64");

export async function capture({evaluate, out}) {
  const film = join(out, "film");
  mkdirSync(film, {recursive:true});
  const config = {width:2880, height:1620, paws:data(join(out,"paws.bin"), "application/octet-stream")};
  const size = await evaluate("(" + script("village.js") + ")(" + JSON.stringify(config) + ")");
  assert.deepEqual(size.slice(1), [2880,1620]);
  await evaluate("(" + script("titles.js") + ")().then(() => true)");

  for (let i = 0; i < 900; i++) {
    const name = String(i).padStart(4,"0") + ".png";
    // Composite the village in the same browser without sending the supersampled canvas twice.
    const source = i >= 285 && i < 720
      ? "window.compose(" + i + ")"
      : JSON.stringify(data(join(out,"sea",name), "image/png"));
    const frame = await evaluate("window.finish(" + i + "," + source + ")");
    const png = Buffer.from(frame,"base64");
    assert.ok(png.length > 80000 && png.readUInt32BE(0) === 0x89504e47, "Empty frame " + i);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [1920,1080]);
    assert.equal(png.toString("ascii", png.length - 8, png.length - 4), "IEND");
    writeFileSync(join(film,name), png);
    if ((i+1)%30 === 0) console.log("Starlit", i+1, "/ 900");
  }
}
