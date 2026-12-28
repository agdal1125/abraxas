import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { copyGameLink, drawShareCard, gameUrl, prepareShareCard, saveResultCard, shareMessage, shareResultCard, SHARE_COLORS, SHARE_MEDALLION, wrapText, type ShareCard } from "./share-card";
import ko from "../../../content/i18n/ko/ui.json";
import en from "../../../content/i18n/en/ui.json";
import { ARCHETYPE_CODES } from "./emblems";

type Drawn = { text: string; color: string; size: number; x: number; y: number; align: string };

// Records text draws and measures a glyph as 0.6em, which is enough to exercise wrapping and fitting.
function canvasContext(texts: Drawn[] = [], calls: string[] = [], em = .6) {
  const state: Record<string, unknown> = { font: "", fillStyle: "", textAlign: "left" };
  const size = () => Number(/(\d+)px/.exec(String(state.font))?.[1] ?? 0);
  const own: Record<string, unknown> = {
    measureText: (value: string) => ({ width: value.length * size() * em }),
    fillText: (text: string, x: number, y: number) => texts.push({ text, color: String(state.fillStyle), size: size(), x, y, align: String(state.textAlign) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const ctx = new Proxy(state, {
    get: (target, key: string) => key in own ? own[key] : key in target ? target[key] : () => { calls.push(key); },
    set: (target, key: string, value) => { target[key] = value; return true; },
  });
  return ctx as unknown as CanvasRenderingContext2D;
}

function draw(card: ShareCard, calls: string[] = []): Drawn[] {
  const texts: Drawn[] = [];
  drawShareCard(canvasContext(texts, calls), card);
  return texts;
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  return .2126 * r! + .7152 * g! + .0722 * b!;
};
const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);

const card: ShareCard = { title: "나의 우주", first: "처음의 나", modifier: "오늘을 사는", lines: ["먼저 다가가 말을 건다", "마음이 움직이는 쪽을 고른다", "새 길을 먼저 걸어 본다", "스스로 정한 일을 해낸다"], valuesLabel: "소중히 여긴 것", values: "조화 · 성취 · 안전", disclaimer: "재미로 보는 심리 게임이며 전문 심리검사가 아닙니다" };
const C = SHARE_COLORS;

describe("share card", () => {
  it("wraps at spaces and splits a word wider than the line", () => {
    const measure = (text: string) => text.length;
    expect(wrapText("one two three", 7, measure)).toEqual(["one two", "three"]);
    expect(wrapText("abcdefghij", 4, measure)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("keeps every text colour at 4.5:1 or more on the surface it is drawn on", () => {
    for (const [text, surface] of [[C.ink, C.slate], [C.inkSoft, C.slate], [C.star, C.badge], ...C.sky.map(stop => [C.starlight, stop])] as [string, string][]) {
      expect(contrast(text, surface), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("uses the title wordmark when loaded and keeps the text fallback when unavailable", () => {
    for (const naturalWidth of [0, 348]) {
      const texts: Drawn[] = [], calls: string[] = [];
      drawShareCard(canvasContext(texts, calls), card, { naturalWidth } as HTMLImageElement);
      expect(calls.includes("drawImage")).toBe(naturalWidth > 0);
      expect(texts.some(line => line.text === "Abraxas")).toBe(naturalWidth === 0);
    }
  });

  it("draws an existing card without a mirror summary", () => {
    const texts = draw(card), colorOf = (text: string) => texts.find(drawn => drawn.text === text)?.color;
    expect(colorOf(card.title)).toBe(C.ink);
    expect(colorOf("Abraxas")).toBe(C.starlight);
    expect(colorOf(card.modifier)).toBe(C.star);
    for (const soft of [card.first!, card.valuesLabel, card.disclaimer]) expect(colorOf(soft)).toBe(C.inkSoft);
    expect(colorOf(card.values)).toBe(C.ink);
    const traits = texts.filter(row => row.color === C.ink && row.text !== card.title && row.text !== card.values);
    expect(traits.map(row => row.text).join(" ")).toBe(card.lines.join(" "));
    const starts = traits.filter((row, i) => row.x !== traits[i - 1]?.x);
    expect(starts).toHaveLength(4);
    expect(starts.every((row, i) => row.x === starts[i % 2]!.x && row.align === "left")).toBe(true);
    expect(starts[0]!.x).toBeLessThan(starts[1]!.x);
    expect(starts[0]!.y).toBeLessThan(starts[2]!.y);
    expect(texts).toHaveLength(traits.length + 7);
    expect(texts.map(drawn => drawn.text).join(" ")).not.toContain("undefined");
  });

  it("keeps a legacy mirror summary out of the shared image", () => {
    const legacy = { ...card, mirrorSummary: ["어울리는 상대 · 솔라", "그리는 이상향 · 포개진 궤도"] };
    expect(draw(legacy)).toEqual(draw(card));
    const calls: string[] = [];
    draw({ ...legacy, emblem: "ideal:spark-mirror" } as unknown as ShareCard, calls);
    expect(calls).not.toContain("ellipse");
  });

  it("shrinks a long result so nothing runs past the slate or into the disclaimer", () => {
    const long: ShareCard = { ...card, title: "Time-Tempering Bronze Tortoise", lines: card.lines.map(line => `${line} ${line} ${line}`), values: "Harmony · Achievement · Safety · Tradition · Freedom" };
    const texts = draw(long), allowed = [long.title, long.first!, long.modifier, ...long.lines, long.valuesLabel, long.values, long.disclaimer, "Abraxas"];
    const note = texts.filter(drawn => drawn.color === C.inkSoft && long.disclaimer.includes(drawn.text));
    expect(note.length).toBeGreaterThan(0);
    const noteTop = Math.min(...note.map(drawn => drawn.y - drawn.size));
    for (const drawn of texts) {
      // The card shows nothing it was not handed, so a choice wording can only get in through the caller.
      expect(allowed.some(source => source.includes(drawn.text)), drawn.text).toBe(true);
      const width = drawn.text.length * drawn.size * .6, start = drawn.align === "center" ? drawn.x - width / 2 : drawn.x;
      expect(start, drawn.text).toBeGreaterThanOrEqual(80);
      expect(start + width, drawn.text).toBeLessThanOrEqual(1000);
      if (drawn.color === C.ink) expect(drawn.y, drawn.text).toBeLessThan(noteTop);
    }
    expect(texts.filter(drawn => drawn.color === C.ink).length).toBeGreaterThan(long.lines.length + 1);
  });

  // Pretendard 600 averages about .52em for English and .85em for Korean; .6em and .9em keep a margin over both.
  it.each([["ko", ko, .9], ["en", en, .6]] as const)("keeps the first-run header inside the frame and the disclaimer readable (%s)", (_lang, ui, em) => {
    const first = `${ui.result.title} · ${ui.result.first}`;
    const poles = Object.values(ui.result.traits);
    for (const [code, title] of Object.entries(ui.result.archetypes)) {
      const texts: Drawn[] = [];
      drawShareCard(canvasContext(texts, [], em), {
        title, first, modifier: ui.result.modifier.today, reading: ui.result.reading[code as keyof typeof ui.result.reading],
        lines: poles.map((pole, i) => code[i] === "OHVG"[i] ? pole.plus : pole.minus),
        valuesLabel: ui.result.values, values: Object.values(ui.result.valueNames).slice(0, 3).join(" · "), disclaimer: ui.result.disclaimer,
      });
      const header = texts.filter(drawn => drawn.color === C.inkSoft && first.includes(drawn.text));
      expect(header.map(drawn => drawn.text).join(" · "), code).toBe(first);
      const note = texts.filter(drawn => ui.result.disclaimer.includes(drawn.text));
      expect(note.map(drawn => drawn.text).join(" ")).toBe(ui.result.disclaimer);
      // At least 9px once the 1080px image is shown on a 360px screen.
      for (const drawn of note) expect(drawn.size * 360 / 1080).toBeGreaterThanOrEqual(9);
      for (const drawn of [...header, ...note]) expect(drawn.text.length * drawn.size * em, drawn.text).toBeLessThanOrEqual(784);
      const body = texts.filter(drawn => drawn.color === C.ink);
      expect(Math.max(...body.map(drawn => drawn.y)), code).toBeLessThan(Math.min(...note.map(drawn => drawn.y - drawn.size)));
    }
  });

  it("inlays a different figure for every sky without changing the words or exposing choices", () => {
    const paths: string[] = [];
    vi.stubGlobal("Path2D", class { constructor(data: string) { paths.push(data); } });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const expected = draw(card), outlines = new Set<string>();
    for (const emblem of ARCHETYPE_CODES) {
      paths.length = 0;
      expect(draw({ ...card, emblem })).toEqual(expected);
      expect(paths[0]).toMatch(/^M.*Z$/);
      outlines.add(paths[0]!);
    }
    expect(outlines.size).toBe(ARCHETYPE_CODES.length);
  });

  it("puts the emblem in the mirror above the text and makes the archetype name the largest words", () => {
    const calls: string[] = [], texts = draw({ ...card, emblem: "IHKG" }, calls);
    expect(calls).toContain("ellipse");
    const without: string[] = [];
    draw(card, without);
    expect(without).not.toContain("ellipse");
    const title = texts.find(drawn => drawn.text === card.title)!;
    expect(Math.max(...texts.map(drawn => drawn.size))).toBe(title.size);
    const mirrorBottom = SHARE_MEDALLION.cy + SHARE_MEDALLION.r;
    for (const drawn of texts) expect(drawn.y - drawn.size, drawn.text).toBeGreaterThan(mirrorBottom);
  });

  it("lays out every archetype the same way: the emblem adds no text and moves nothing", () => {
    const plain = draw(card);
    for (const code of ARCHETYPE_CODES) expect(draw({ ...card, emblem: code }), code).toEqual(plain);
  });
});

describe("share link", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the game address with the words, without query or hash", () => {
    vi.stubGlobal("location", { href: "https://abraxas.example/play/?debug=1#top" });
    expect(gameUrl()).toBe("https://abraxas.example/play/");
    expect(shareMessage("hello")).toBe("hello\nhttps://abraxas.example/play/");
  });

  // The prepared image outlives a test, so each test that renders uses its own card.
  let cards = 0;
  const fresh = (): ShareCard => ({ ...card, title: `card ${cards++}` });

  it("has the image ready when a slow phone's player taps share, then reuses it for saving", async () => {
    vi.useFakeTimers();
    onTestFinished(() => { vi.useRealTimers(); });
    const share = vi.fn(), click = vi.fn();
    const toBlob = vi.fn((done: BlobCallback) => { setTimeout(() => done(new Blob(["png"])), 3000); });
    vi.stubGlobal("location", { href: "https://a.example/" });
    vi.stubGlobal("navigator", { share, canShare: () => true });
    vi.stubGlobal("document", {
      fonts: { load: () => new Promise(done => { setTimeout(done, 900); }) },
      createElement: () => ({ click, getContext: () => canvasContext(), toBlob }),
    });
    const mine = fresh();
    prepareShareCard(mine);
    await vi.advanceTimersByTimeAsync(3900);
    await shareResultCard({ ...mine }, "hello");
    expect(share).toHaveBeenCalledExactlyOnceWith({ text: "hello\nhttps://a.example/", files: [expect.any(File)] });
    await saveResultCard(mine);
    expect(click).toHaveBeenCalledOnce();
    prepareShareCard({ ...mine });
    expect(toBlob).toHaveBeenCalledOnce();

    // Another language or result is another card. Until its image is ready, only the words go out.
    share.mockClear();
    const pending = shareResultCard({ ...mine, title: "Another language" }, "hello");
    await vi.advanceTimersByTimeAsync(4000);
    await pending;
    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(share).toHaveBeenCalledExactlyOnceWith({ text: "hello\nhttps://a.example/" });
  });

  it("renders again after a failed preparation", async () => {
    const click = vi.fn(), answers = [null, new Blob()];
    vi.stubGlobal("document", { createElement: () => ({ click, getContext: () => canvasContext(), toBlob: (done: BlobCallback) => done(answers.shift()!) }) });
    const mine = fresh();
    prepareShareCard(mine);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    await new Promise(done => setTimeout(done));
    await saveResultCard(mine);
    expect(click).toHaveBeenCalledOnce();
  });

  it("falls back to text when rendering fails and reports an unavailable download", async () => {
    const share = vi.fn();
    vi.stubGlobal("location", { href: "https://a.example/?private=1" });
    vi.stubGlobal("navigator", { share, canShare: () => true });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => { throw new Error("canvas unavailable"); } }) });
    await shareResultCard(card, "hello");
    expect(share).toHaveBeenCalledExactlyOnceWith({ text: "hello\nhttps://a.example/" });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    await expect(saveResultCard(card)).rejects.toThrow();
  });

  it("shares text if the platform throws while probing file support", async () => {
    const share = vi.fn();
    vi.stubGlobal("location", { href: "https://a.example/" });
    vi.stubGlobal("navigator", { share, canShare: () => { throw new TypeError("unsupported"); } });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => canvasContext(), toBlob: (done: BlobCallback) => done(new Blob()) }) });
    await shareResultCard(fresh(), "hello");
    expect(share).toHaveBeenCalledExactlyOnceWith({ text: "hello\nhttps://a.example/" });
  });

  it("keeps sharing responsive when fonts or image encoding never finish", async () => {
    vi.useFakeTimers();
    const share = vi.fn(), toBlob = vi.fn();
    vi.stubGlobal("location", { href: "https://a.example/" });
    vi.stubGlobal("navigator", { share, canShare: () => true });
    vi.stubGlobal("document", { fonts: { load: () => new Promise(() => {}) }, createElement: () => ({ getContext: () => canvasContext(), toBlob }) });
    try {
      const mine = fresh(), pending = shareResultCard(mine, "hello");
      await vi.advanceTimersByTimeAsync(900);
      expect(share).toHaveBeenCalledExactlyOnceWith({ text: "hello\nhttps://a.example/" });
      await pending;
      const failed = expect(saveResultCard(mine)).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(6000);
      await failed;
      expect(toBlob).toHaveBeenCalledOnce();
      // The stuck encoder is abandoned: the next attempt starts over.
      const retried = expect(saveResultCard(mine)).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(6000);
      await retried;
      expect(toBlob).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("does not open a share sheet, file or manual prompt after leaving the first mirror", async () => {
    const share = vi.fn(), prompt = vi.fn(), click = vi.fn();
    vi.stubGlobal("location", { href: "https://a.example/" });
    vi.stubGlobal("navigator", { share, canShare: () => true });
    vi.stubGlobal("document", { createElement: () => ({ click, getContext: () => canvasContext(), toBlob: (done: BlobCallback) => done(new Blob()) }) });
    vi.stubGlobal("window", { prompt });
    let active = true;
    const mine = fresh();
    const work = [shareResultCard(mine, "hello", () => active), saveResultCard(mine, () => active), copyGameLink("manual", undefined, () => false)];
    active = false;
    await Promise.all(work);
    expect(share).not.toHaveBeenCalled(); expect(prompt).not.toHaveBeenCalled(); expect(click).not.toHaveBeenCalled();
  });

  it("stays quiet on cancellation but surfaces real share errors", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("cancelled", "AbortError"))
      .mockRejectedValueOnce(new DOMException("not allowed", "NotAllowedError"));
    vi.stubGlobal("navigator", { share });
    vi.stubGlobal("location", { href: "https://a.example/" });
    await expect(shareResultCard(card, "hello")).resolves.toBeUndefined();
    await expect(shareResultCard(card, "hello")).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(share).toHaveBeenCalledTimes(2);
  });

  it("copies through the clipboard when it works", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined), prompt = vi.fn();
    vi.stubGlobal("navigator", { clipboard: { writeText } }); vi.stubGlobal("window", { prompt });
    expect(await copyGameLink("manual", "https://a.example/")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://a.example/"); expect(prompt).not.toHaveBeenCalled();
  });

  it.each([["is refused", { clipboard: { writeText: () => Promise.reject(new Error("denied")) } }], ["is missing", {}]])("shows the link to copy by hand when the clipboard %s", async (_name, nav) => {
    const prompt = vi.fn();
    vi.stubGlobal("navigator", nav); vi.stubGlobal("window", { prompt });
    expect(await copyGameLink("manual", "https://a.example/")).toBe(false);
    expect(prompt).toHaveBeenCalledWith("manual", "https://a.example/");
  });

  it("keeps internal codes and the measurement's name out of the share wording", () => {
    for (const { result: { share } } of [ko, en]) {
      const words = Object.values(share).join(" ");
      expect(words).not.toMatch(/MBTI|[A-E]\b[:=]|\b[OIHLVKGC]{4}\b/);
      expect(share.text).toContain("{type}");
    }
  });
});
