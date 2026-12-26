import { defineConfig } from "vitest/config";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { contentVersion } from "../scripts/content-version.mjs";

const root = resolve(import.meta.dirname, "..");
const version = contentVersion(root);
const publicDir = resolve(import.meta.dirname, "public");

// The sprite atlases stay in public/ for the tests, the manifest and the art documents, but the game draws every actor from a GLB.
function isDeployed(file: string): boolean {
  const name = relative(publicDir, file).replaceAll("\\", "/");
  return name !== "assets/abraxas/sprites" && !name.startsWith("assets/abraxas/sprites/") && !/(^|\/)\.DS_Store$/.test(name);
}

// Hash of every model and texture the game loads at run time. It is appended to their URLs so they can be cached for a long time.
function assetVersion(dir: string): string {
  const digest = createHash("sha256");
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name)).filter(isDeployed)
    .map(file => ({ file, name: file.slice(dir.length).replaceAll("\\", "/") }))
    .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
  for (const { file, name } of files) digest.update(name).update(readFileSync(file));
  return digest.digest("hex").slice(0, 10);
}

// three.js ships default Draco decoder URLs (new URL(..., import.meta.url)) that Vite copies into dist as five files.
// actor-models.ts always calls setDecoderPath() with the decoders in public/, so those copies are never requested.
const dropUnusedDracoCopies = {
  name: "abraxas-drop-unused-draco-copies",
  apply: "build" as const,
  generateBundle(_: unknown, bundle: Record<string, unknown>) {
    for (const name of Object.keys(bundle)) if (/^assets\/draco_(decoder|wasm_wrapper)-/.test(name)) delete bundle[name];
  },
};

// Vite copies public/ without a filter, so build.copyPublicDir is off and this copies only the deployed files.
const copyDeployedPublicFiles = {
  name: "abraxas-copy-deployed-public-files",
  apply: "build" as const,
  writeBundle({ dir }: { dir?: string }) {
    if (!dir) throw new Error("The build has no output directory");
    cpSync(publicDir, dir, { recursive: true, filter: isDeployed });
    // Firebase ships the identifier only. The public Draco decoder is outside Vite's module graph.
    const apache = readFileSync(join(import.meta.dirname, "licenses/apache-2.0.txt"), "utf8");
    appendFileSync(join(dir, "licenses.md"), "\n## Google Draco (Apache-2.0)\n\n다음 전문은 Google Draco와 위의 Apache-2.0 패키지에 공통으로 적용됩니다.\n\n" + apache);
  },
};

// Link preview tags. Crawlers need absolute URLs, so the image and page URL are only written when the deploy sets ABRAXAS_SITE_URL.
// The description is the title screen subtitle, so previews never say more than the game does.
const socialMeta = {
  name: "abraxas-social-meta",
  transformIndexHtml() {
    const site = (process.env.ABRAXAS_SITE_URL ?? "").replace(/\/+$/, "");
    const subtitle = JSON.parse(readFileSync(join(root, "content/i18n/ko/ui.json"), "utf8")).title.subtitle as string;
    const description = subtitle.replace(/\s+/g, " ").trim();
    const meta = (key: "name" | "property", name: string, content: string) => ({ tag: "meta", attrs: { [key]: name, content }, injectTo: "head" as const });
    return [
      meta("name", "description", description),
      meta("property", "og:type", "website"), meta("property", "og:site_name", "Abraxas"), meta("property", "og:title", "Abraxas"), meta("property", "og:description", description),
      meta("property", "og:locale", "ko_KR"), meta("property", "og:locale:alternate", "en_US"),
      meta("name", "twitter:card", site ? "summary_large_image" : "summary"), meta("name", "twitter:title", "Abraxas"), meta("name", "twitter:description", description),
      ...(site ? [
        meta("property", "og:url", `${site}/`), meta("property", "og:image", `${site}/og.jpg`), meta("property", "og:image:width", "1200"), meta("property", "og:image:height", "630"),
        meta("name", "twitter:image", `${site}/og.jpg`),
      ] : []),
    ];
  },
};

export default defineConfig({
  base: "./",
  plugins: [dropUnusedDracoCopies, copyDeployedPublicFiles, socialMeta],
  define: {
    __CONTENT_VERSION__: JSON.stringify(version),
    __ASSET_VERSION__: JSON.stringify(assetVersion(join(publicDir, "assets/abraxas"))),
  },
  server: {
    fs: { allow: [".."] },
    proxy: { "/v1": process.env.ABRAXAS_API_ORIGIN || "http://127.0.0.1:8080" },
    port: 5173,
    strictPort: false,
  },
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    copyPublicDir: false,
    // The default .vite/license.md would not be deployed: Firebase Hosting ignores dot folders.
    license: { fileName: "licenses.md" },
    // three.js gets its own chunk: it changes rarely, so a game update does not make players download it again.
    chunkSizeWarningLimit: 750,
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: "three", test: /[\\/]node_modules[\\/]three[\\/]/ },
      // Cache baked lighting across UI changes without delaying the first frame.
      { name: "actor-visibility", test: /[\\/]scenes[\\/]visibility[\\/]/ },
      // Keeps the entry chunk under the limit. Listed after actor-visibility, which these modules import.
      { name: "turn-actors", test: /[\\/]scenes[\\/]turn-[^\\/]*\.ts$/ },
    ] } } },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Map-wide route and replay tests take 6~7s alone and more under CI load; the 5s default made them flaky.
    testTimeout: 20_000,
  },
});
