#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CINEMATIC_BYTES = 13 * 1024 * 1024; // 13 MB, the opening film is fetched only when a new run starts
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(scriptDir, "..", "dist");
const cinematicDir = path.join(distDir, "cinematics");
const audioDir = path.resolve(scriptDir, "../src/ui/audio");

function getDirectorySizeBytes(dirPath, extension = "") {
  let total = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirectorySizeBytes(fullPath, extension);
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      total += fs.statSync(fullPath).size;
    }
  }
  return total;
}

if (!fs.existsSync(distDir)) {
  console.error("dist directory not found. Run 'npm --prefix client run build' first.");
  process.exit(1);
}

const licenses = fs.readFileSync(path.join(distDir, "licenses.md"), "utf8");
const apache = fs.readFileSync(path.resolve(scriptDir, "../licenses/apache-2.0.txt"), "utf8");
if (!licenses.includes("## Google Draco (Apache-2.0)") || !apache.includes("END OF TERMS AND CONDITIONS") || !licenses.includes(apache)) {
  throw new Error("Missing Draco notice or Apache-2.0 license text");
}
const cinematicBytes = fs.existsSync(cinematicDir) ? getDirectorySizeBytes(cinematicDir) : 0;
const totalBytes = getDirectorySizeBytes(distDir) - cinematicBytes;
const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
const cinematicMb = (cinematicBytes / (1024 * 1024)).toFixed(2);

console.log(`dist size: ${totalMb} MiB (limit: 10.00 MiB)`);
console.log(`cinematics size: ${cinematicMb} MiB (limit: 13.00 MiB)`);
console.log(`audio assets: ${getDirectorySizeBytes(distDir, ".mp3")} B in dist, ${getDirectorySizeBytes(audioDir, ".mp3")} B in source sprites`);

if (cinematicBytes > MAX_CINEMATIC_BYTES) {
  console.error(`Cinematic size limit exceeded: ${cinematicMb} MiB > 13.00 MiB`);
  process.exit(1);
}

if (totalBytes > MAX_BYTES) {
  console.error(`Bundle size limit exceeded: ${totalMb} MiB > 10.00 MiB`);
  process.exit(1);
}
