export type Language = "ko" | "en";
const preference = "abraxas-language";

// A deliberate choice belongs to the device, including server plays. Never overwrite a journey to save it.
export function preferredLanguage(fallback: Language = "ko"): Language {
  try {
    const selected = localStorage.getItem(preference);
    if (selected === "ko" || selected === "en") return selected;
    const previous = JSON.parse(localStorage.getItem("abraxas-prototype") || "null");
    if (previous?.lang === "ko" || previous?.lang === "en") return previous.lang;
  } catch { /* A new session can still switch languages without storage. */ }
  return fallback;
}

export function rememberLanguage(lang: Language): void {
  try { localStorage.setItem(preference, lang); } catch { /* Keep using the current session's choice. */ }
}
