import { postEvent } from "./plays";

// Anonymous progress and error reports. They carry no answers, names or account ids: only which segment a session reached and whether the client broke.
const MAX_ERRORS = 5;
const session = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, "0")).join("");
const started = performance.now();
let last: { segment: string; lang: "ko" | "en" } | null = null, errors = 0;

function send(name: "segment_enter" | "client_error", message?: string): void {
  if (!last) return;
  void postEvent({ name, session, segment: last.segment, lang: last.lang, elapsedSec: Math.round((performance.now() - started) / 1000), ...(message ? { message } : {}) }).catch(() => {});
}

/** Set the last confirmed server segment, or clear it on return to the title or local play. */
export function trackSegment(segment: string | null, lang: "ko" | "en"): void {
  if (!segment) { last = null; return; }
  if (last?.segment === segment) return;
  last = { segment, lang }; send("segment_enter");
}

function reportError(kind: "error" | "unhandledrejection"): void {
  if (!last || errors >= MAX_ERRORS) return;
  errors++; send("client_error", kind);
}

export function watchErrors(target: Window): void {
  target.addEventListener("error", () => reportError("error"));
  target.addEventListener("unhandledrejection", () => reportError("unhandledrejection"));
}
