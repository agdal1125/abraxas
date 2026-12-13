import { afterEach, expect, test, vi } from "vitest";
import { preferredLanguage, rememberLanguage } from "./language";

afterEach(() => vi.unstubAllGlobals());

test("a language change survives a server reload without replacing the local journey", () => {
  const save = JSON.stringify({ lang: "ko", playId: "local", log: [{ id: "prologue_01", pick: "a" }] });
  const store = new Map([["abraxas-prototype", save]]);
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value) });
  expect(preferredLanguage()).toBe("ko");
  rememberLanguage("en");
  expect(preferredLanguage()).toBe("en");
  expect(store.get("abraxas-prototype")).toBe(save);
  rememberLanguage("ko");
  expect(preferredLanguage()).toBe("ko");
});

test("legacy and malformed saves cannot select a missing dictionary", () => {
  const legacy = vi.fn().mockReturnValueOnce('{"lang":"en"}').mockReturnValueOnce('{"lang":"invalid"}').mockReturnValueOnce('{');
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === "abraxas-prototype" ? legacy() : "bad" });
  expect(preferredLanguage()).toBe("en");
  expect(preferredLanguage()).toBe("ko");
  expect(preferredLanguage()).toBe("ko");
});

test("blocked storage cannot prevent starting or changing languages", () => {
  const blocked = () => { throw new Error("storage disabled"); };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  expect(preferredLanguage()).toBe("ko");
  expect(() => rememberLanguage("en")).not.toThrow();
});
