// Wygląd na tym urządzeniu: motyw i kolor akcentu (localStorage) — tak samo jak w Runs i Lock In.
const KEY = "hard75.settings";

export const ACCENTS = [
  { id: "graphite", name: "Grafit", light: "#1c2430", dark: "#e9edf2" },
  { id: "blue", name: "Niebieski", light: "#2459c9", dark: "#7aa7ff" },
  { id: "teal", name: "Morski", light: "#0f6f66", dark: "#4fd1be" },
  { id: "green", name: "Zielony", light: "#2f7a32", dark: "#7fd67f" },
  { id: "orange", name: "Pomarańczowy", light: "#b4480c", dark: "#fb9a5b" },
  { id: "pink", name: "Różowy", light: "#b0245e", dark: "#f586b5" },
];

export const THEMES = [
  { id: "system", label: "Systemowy" },
  { id: "light", label: "Jasny" },
  { id: "dark", label: "Ciemny" },
];

const DEFAULTS = { theme: "system", accent: "graphite" };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

const prefersDark = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

export function isDark(s = loadSettings()) {
  return s.theme === "dark" || (s.theme === "system" && prefersDark());
}

export function applySettings(s = loadSettings()) {
  const root = document.documentElement;
  if (s.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = s.theme;
  const dark = isDark(s);
  const accent = ACCENTS.find((a) => a.id === s.accent) ?? ACCENTS[0];
  root.style.setProperty("--accent", dark ? accent.dark : accent.light);
  root.style.setProperty("--on-accent", dark ? "#12161c" : "#ffffff");
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    if (s.theme === "system") meta.content = meta.media.includes("dark") ? "#151a21" : "#eef1f5";
    else meta.content = dark ? "#151a21" : "#eef1f5";
  }
}

export function updateSettings(patch) {
  const next = { ...loadSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // tryb prywatny: wybór działa do zamknięcia strony
  }
  applySettings(next);
  return next;
}

if (typeof matchMedia === "function") {
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applySettings());
}
