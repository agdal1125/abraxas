import { postEvent } from "./plays";

// Anonymous progress and error reports. They carry no answers, names or account ids: only which segment a session reached and whether the client broke.
const MAX_ERRORS = 5, MAX_MESSAGE = 100;
const session = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, "0")).join("");
const started = performance.now();
let last: { segment: string; lang: "ko" | "en" } | null = null, errors = 0;

function send(name: "segment_enter" | "client_error", message?: string): void {
  if (!last) return;
  void postEvent({ name, session, segment: last.segment, lang: last.lang, elapsedSec: Math.round((performance.now() - started) / 1000), ...(message ? { message } : {}) }).catch(() => {});
}

/** Call only for a server play: the first call is what lets reports use the signed-in transport. */
export function trackSegment(segment: string, lang: "ko" | "en"): void {
  if (last?.segment === segment) return;
  last = { segment, lang }; send("segment_enter");
}

export function reportError(message: string): void {
  if (!last || errors >= MAX_ERRORS || !message) return;
  errors++; send("client_error", message.slice(0, MAX_MESSAGE));
}

export function watchErrors(target: Window): void {
  target.addEventListener("error", event => reportError(`${event.message} @${(event.filename ?? "").split("/").pop()?.split("?")[0] ?? ""}:${event.lineno ?? 0}`));
  target.addEventListener("unhandledrejection", event => reportError(event.reason instanceof Error ? `${event.reason.name}: ${event.reason.message}` : "unhandled rejection"));
}
