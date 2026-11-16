// Daty jako lokalne klucze RRRR-MM-DD, tydzień od poniedziałku.
export const WEEKDAYS = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"];
export const WEEKDAYS_SHORT = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

const pad = (n) => String(n).padStart(2, "0");

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function fromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const todayKey = () => toKey(new Date());
export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}
/** 0 = poniedziałek … 6 = niedziela */
export const weekdayIndex = (key) => (fromKey(key).getDay() + 6) % 7;
export const weekStart = (key) => addDays(key, -weekdayIndex(key));
export function weekDays(key) {
  const s = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}
export const dayNumber = (key) => fromKey(key).getDate();
export function daysBetween(a, b) {
  return Math.round((fromKey(b) - fromKey(a)) / 86400000);
}

const longFmt = new Intl.DateTimeFormat("pl-PL", { weekday: "long", day: "numeric", month: "long" });
const shortFmt = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short" });
const dateFmt = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", year: "numeric" });

export const formatLong = (key) => longFmt.format(fromKey(key));
export const formatShort = (key) => shortFmt.format(fromKey(key));
export const formatDate = (key) => dateFmt.format(fromKey(key));

export function relativeLabel(key, today) {
  if (key === today) return "Dziś";
  if (key === addDays(today, -1)) return "Wczoraj";
  if (key === addDays(today, 1)) return "Jutro";
  return WEEKDAYS[weekdayIndex(key)];
}
