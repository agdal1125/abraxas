// A tab may reload mid-walk. Keep a bounded set of scene-only thumbnails apart from all saves.
const fallback = new Map<string, string>();
const key = (itemId: string) => "abraxas-moment-" + itemId;

export function keepMoment(playId: string, itemId: string, pick: string, photo: string): void {
  const slot = key(itemId);
  const frame = JSON.stringify([playId, pick, photo]);
  try {
    sessionStorage.setItem(slot, frame);
    fallback.delete(slot);
  } catch {
    fallback.set(slot, frame);
  }
}

export function momentPhoto(playId: string, itemId: string, pick: string): string | undefined {
  try {
    const stored = fallback.get(key(itemId)) ?? sessionStorage.getItem(key(itemId));
    if (!stored) return;
    const frame: unknown = JSON.parse(stored);
    if (!Array.isArray(frame) || frame[0] !== playId || frame[1] !== pick) return;
    const photo: unknown = frame[2];
    if (typeof photo === "string" && photo.length < 160_000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)) return photo;
  } catch { /* Missing storage must never hide the actual choice. */ }
}
