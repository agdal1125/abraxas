import { expect, test, vi } from "vitest";
import { postEvent } from "./plays";
import { trackSegment, watchErrors } from "./events";

vi.mock("./plays", () => ({ postEvent: vi.fn(async () => {}) }));

test("reports only error categories while a server play is active", () => {
  const target = new EventTarget();
  watchErrors(target as Window);
  const error = Object.assign(new Event("error"), {
    message: "player alias", filename: "https://example.invalid/private-name.js?player", lineno: 41,
  });
  const rejection = Object.assign(new Event("unhandledrejection"), { reason: new Error("player alias") });
  target.dispatchEvent(error);
  expect(postEvent).not.toHaveBeenCalled();
  trackSegment("prologue", "ko");
  target.dispatchEvent(error);
  target.dispatchEvent(rejection);
  expect(vi.mocked(postEvent).mock.calls.map(([e]) => e.message)).toEqual([undefined, "error", "unhandledrejection"]);
  trackSegment(null, "ko");
  target.dispatchEvent(error);
  expect(postEvent).toHaveBeenCalledTimes(3);
  trackSegment("prologue", "en");
  for (let i = 0; i < 10; i++) target.dispatchEvent(rejection);
  expect(postEvent).toHaveBeenCalledTimes(7);
  expect(vi.mocked(postEvent).mock.calls[3]![0]).toMatchObject({ name: "segment_enter", lang: "en" });
});
