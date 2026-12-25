// Lay the film's own title and the current tagline over the Cycles backdrop.
//   node compose_og.mjs <backdrop.png> <out.jpg>
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.env.ABRAXAS_ROOT || ".");
const [backdrop, out] = process.argv.slice(2).map(path => resolve(path));
const chrome = process.env.ABRAXAS_BROWSER || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = path => pathToFileURL(path).href;
const folder = mkdtempSync(join(tmpdir(), "abraxas-og-"));
const page = join(folder, "og.html"), shot = join(folder, "og.png");
writeFileSync(page, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${url(join(root, "client/public/fonts/pretendard/pretendardvariable-dynamic-subset.css"))}">
<style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: url("${url(backdrop)}") 0 0 / 1200px 630px; }
  img { position: absolute; left: -292px; top: 118px; width: 1280px; }
  p { position: absolute; left: 0; width: 696px; top: 356px; margin: 0; text-align: center; color: #f6f3fc;
      font: 600 30px "Pretendard Variable"; text-shadow: 0 0 14px rgba(8, 6, 20, .8); }
</style>
<img src="${url(join(root, "assets/source/cinematics/prelude-v4/title/000031.png"))}"><p>선택으로 그려 가는 나의 우주</p>`);
try {
  execFileSync(chrome, ["--headless=new", "--disable-extensions", "--no-first-run", "--allow-file-access-from-files", "--hide-scrollbars",
    "--user-data-dir=" + join(folder, "profile"), "--window-size=1200,630", "--virtual-time-budget=5000", "--screenshot=" + shot, url(page)],
    { stdio: "ignore", timeout: 60000, windowsHide: true });
  execFileSync(process.env.ABRAXAS_FFMPEG || "ffmpeg", ["-v", "error", "-y", "-i", shot, "-frames:v", "1", "-pix_fmt", "yuvj444p", "-q:v", "2", "-update", "1", out]);
} finally { rmSync(folder, { recursive: true, force: true }); }
