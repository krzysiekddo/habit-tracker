import { onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, deleteDoc, doc, getDocs, onSnapshot, setDoc, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db, googleProvider } from "./firebase.js";
import {
  addDays, dayNumber, daysBetween, formatDate, formatLong, formatShort, relativeLabel, todayKey,
  weekDays, weekStart, WEEKDAYS_SHORT,
} from "./dates.js";
import { ACCENTS, THEMES, applySettings, isDark, loadSettings, updateSettings } from "./settings.js";
import {
  PERIODS, QUOTES, SOS_TIPS, STREAK_QUOTES, TYPES, daysWord, milestonesFor, plural, typeOf,
} from "./content.js";

applySettings();

const BRAND = "Smoke Free";
const root = document.getElementById("root");

const ERROR_MESSAGES = {
  "auth/popup-blocked": "Przeglądarka zablokowała okno logowania. Zezwól na wyskakujące okna i spróbuj ponownie.",
  "auth/unauthorized-domain": "Ta domena nie jest dodana w Firebase: Authentication > Settings > Authorized domains.",
  "auth/network-request-failed": "Brak połączenia. Sprawdź internet i spróbuj ponownie.",
};
const IGNORED_ERRORS = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];

// ---------- stan ----------
const S = {
  user: undefined,        // undefined = sesja jeszcze nie odtworzona
  profile: null,
  profileLoaded: false,
  daysLoaded: false,
  days: new Map(),        // data -> "clean" | "slip"
  error: null,
  tab: "today",
  today: todayKey(),
  selected: todayKey(),
  quoteShift: 0,
  sheet: null,            // "settings" | "sos" | "slip" | null
  confirmReset: false,
  editing: false,         // edycja danych z ustawień
  ob: null,               // szkic ankiety
  signInBusy: false,
  signInError: null,
  toast: null,
};
let unsubs = [];
let lastKey = "";

// ---------- pomocnicze ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (s) => {
  const t = String(s ?? "").trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};
const money = (n) =>
  new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: n >= 100 ? 0 : 2, minimumFractionDigits: n >= 100 ? 0 : 2 }).format(n || 0);
const fmtNum = (n) => new Intl.NumberFormat("pl-PL", { maximumFractionDigits: n >= 10 ? 0 : 1 }).format(n);

const PATHS = {
  today: "M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  history: "M4 19h16M7 16v-5m5 5V7m5 9v-8",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17l9-10",
  chevron: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  flame: "M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9Z",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  wind: "M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
};
const icon = (name, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

// ---------- logika palenia ----------
const P = () => S.profile;
const perDay = (p = P()) => (p ? (typeOf(p.type).perWeek ? p.amount / 7 : p.amount) : 0);
const costPerDay = (p = P()) => (p ? p.money / (PERIODS.find((x) => x.id === p.period)?.days ?? 1) : 0);
const statusOf = (k) => S.days.get(k);

/** Seria: kolejne dni bez palenia aż do dziś (dzisiejszy nieodhaczony dzień jeszcze jej nie przerywa). */
function streak() {
  if (!P()) return 0;
  let k = S.today;
  if (statusOf(k) !== "clean") k = addDays(k, -1);
  let n = 0;
  while (k >= P().quitDate && statusOf(k) === "clean") { n++; k = addDays(k, -1); }
  return n;
}
function bestStreak() {
  if (!P()) return 0;
  let best = 0, run = 0;
  for (let k = P().quitDate; k <= S.today; k = addDays(k, 1)) {
    if (statusOf(k) === "clean") { run++; best = Math.max(best, run); }
    else if (k !== S.today) run = 0;
  }
  return best;
}
function cleanDays() {
  let n = 0;
  for (const [k, v] of S.days) if (v === "clean" && P() && k >= P().quitDate && k <= S.today) n++;
  return n;
}
function slipDays() {
  let n = 0;
  for (const [k, v] of S.days) if (v === "slip" && P() && k >= P().quitDate && k <= S.today) n++;
  return n;
}
function unitText(n, p = P()) {
  const t = typeOf(p?.type);
  return `${fmtNum(n)} ${t.id === "epapieros" ? "ml" : plural(n, t.forms)}`;
}

function quoteFor(dayIndex) {
  const s = streak();
  if (S.quoteShift === 0 && STREAK_QUOTES[s] && S.selected === S.today) return STREAK_QUOTES[s];
  const q = QUOTES[((dayIndex + S.quoteShift) % QUOTES.length + QUOTES.length) % QUOTES.length];
  const c = cleanDays();
  return q
    .replace("{money}", money(c * costPerDay()))
    .replace("{count}", unitText(c * perDay()))
    .replace("{days}", String(s))
    .replace("{daysWord}", daysWord(s));
}

// ---------- zapis ----------
const profileRef = () => doc(db, "users", S.user.uid, "smoke", "profile");
const daysCol = () => collection(db, "users", S.user.uid, "smokeDays");

function setDay(k, status) {
  if (status) S.days.set(k, status); else S.days.delete(k);
  render(true);
  const ref = doc(daysCol(), k);
  (status ? setDoc(ref, { status }) : deleteDoc(ref)).catch((e) => { console.error(e); notify("Serwer nie przyjął zmian."); });
}

async function deleteAll() {
  const snap = await getDocs(daysCol());
  const batch = writeBatch(db);
  snap.forEach((d) => batch.delete(d.ref));
  batch.delete(profileRef());
  return batch.commit();
}

let toastTimer = 0;
function notify(text) {
  S.toast = text;
  render(true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; render(true); }, 2600);
}

// ---------- logowanie i dane ----------
onAuthStateChanged(auth, (u) => {
  unsubs.forEach((f) => f());
  unsubs = [];
  S.user = u;
  S.profile = null; S.profileLoaded = false; S.daysLoaded = false; S.days = new Map(); S.error = null;
  if (u) subscribe();
  render();
});

function describe(e) {
  const code = e?.code ?? "";
  if (code === "permission-denied") return "Serwer odrzucił dostęp. Sprawdź reguły Firestore (plik firestore.rules).";
  if (code === "unavailable") return "Brak połączenia z bazą. Sprawdź internet.";
  return `Błąd bazy danych${code ? ` (${code})` : ""}.`;
}

function subscribe() {
  const fail = (e) => { console.error(e); S.error = describe(e); render(); };
  unsubs.push(onSnapshot(profileRef(), (snap) => {
    S.profile = snap.exists() ? snap.data() : null;
    S.profileLoaded = true;
    render();
  }, fail));
  unsubs.push(onSnapshot(daysCol(), (snap) => {
    S.days = new Map(snap.docs.map((d) => [d.id, d.data().status]));
    S.daysLoaded = true;
    render();
  }, fail));
}

async function signIn() {
  S.signInBusy = true; S.signInError = null; render();
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (e) {
    if (!IGNORED_ERRORS.includes(e?.code)) {
      console.error(e);
      S.signInError = ERROR_MESSAGES[e?.code] ?? "Logowanie się nie udało. Spróbuj ponownie.";
    }
  } finally {
    S.signInBusy = false; render();
  }
}

// ---------- ekrany ----------
function screen() {
  if (S.user === undefined) return ["loading"];
  if (!S.user) return ["login"];
  if (S.error) return ["error"];
  if (!S.profileLoaded || !S.daysLoaded) return ["loading"];
  if (!S.profile || S.editing) return ["onboarding", S.ob?.step ?? 0];
  return ["home"];
}

/** force=false: nie przerysowuj ankiety, gdy użytkownik w niej pisze. */
function render(force = false) {
  const [name, step] = screen();
  const key = `${name}:${step ?? ""}`;
  if (name === "onboarding" && key === lastKey && !force) return;
  lastKey = key;
  if (name === "loading") root.innerHTML = `<main class="center-screen"><p class="brand pulse">${BRAND}</p></main>`;
  else if (name === "login") root.innerHTML = loginView();
  else if (name === "error") root.innerHTML = `<main class="center-screen"><p class="brand">${BRAND}</p><p class="error">${esc(S.error)}</p></main>`;
  else if (name === "onboarding") root.innerHTML = onboardingView();
  else root.innerHTML = homeView();
}

function loginView() {
  return `<main class="center-screen login">
    <p class="brand">${BRAND}</p>
    <h1>Rzuć palenie. Dzień po dniu.</h1>
    <p class="muted">Odhaczasz kolejne dni bez palenia i widzisz, ile już zyskałeś: pieniędzy, zdrowia i wolnego czasu.</p>
    <button class="primary" data-action="sign-in" ${S.signInBusy ? "disabled" : ""}>Zaloguj się przez Google</button>
    ${S.signInError ? `<p class="error" role="alert">${esc(S.signInError)}</p>` : ""}
  </main>`;
}

// ---------- ankieta ----------
function newDraft(p) {
  return {
    step: 0,
    type: p?.type ?? null,
    amount: p ? String(p.amount).replace(".", ",") : "",
    money: p ? String(p.money).replace(".", ",") : "",
    period: p?.period ?? "week",
    startChoice: p ? "other" : "today",
    quitDate: p?.quitDate ?? todayKey(),
  };
}
const OB_STEPS = ["type", "amount", "money", "start", "summary"];

function obValid(d, step) {
  const s = OB_STEPS[step];
  if (s === "type") return !!d.type;
  if (s === "amount") { const n = num(d.amount); return n !== null && !Number.isNaN(n) && n > 0 && n <= 500; }
  if (s === "money") { const n = num(d.money); return n !== null && !Number.isNaN(n) && n >= 0 && n <= 100000; }
  if (s === "start") return d.quitDate <= todayKey() && d.quitDate >= addDays(todayKey(), -3650);
  return true;
}

function draftProfile(d) {
  return {
    type: d.type,
    amount: num(d.amount),
    money: num(d.money),
    period: d.period,
    quitDate: d.startChoice === "today" ? todayKey() : d.startChoice === "yesterday" ? addDays(todayKey(), -1) : d.quitDate,
    createdAt: S.profile?.createdAt ?? new Date().toISOString(),
  };
}

function chips(field, options, value) {
  return `<div class="chips" role="radiogroup">${options.map((o) =>
    `<button type="button" role="radio" aria-checked="${o.value === value}" class="${o.value === value ? "selected" : ""}" data-action="ob-set" data-field="${field}" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join("")}</div>`;
}

function onboardingView() {
  if (!S.ob) S.ob = newDraft(S.editing ? S.profile : null);
  const d = S.ob;
  const cur = OB_STEPS[d.step];
  const t = d.type ? typeOf(d.type) : null;
  let body = "";

  if (cur === "type") {
    body = step("Co palisz?", "Jeśli kilka rzeczy, wybierz to, czego używasz najczęściej.", `
      <div class="choice-list">${TYPES.map((x) => `
        <button class="choice ${d.type === x.id ? "selected" : ""}" data-action="ob-set" data-field="type" data-value="${x.id}">
          <strong>${x.title}</strong><span>${x.text}</span>
        </button>`).join("")}</div>`);
  }
  if (cur === "amount") {
    body = step(t.amountQ, "Na tej podstawie policzymy, ile odpuszczasz każdego dnia.", `
      <div class="field" role="group" aria-label="${esc(t.amountQ)}">
        ${chips("amount", t.chips.map((c) => ({ value: String(c), label: String(c) })), d.amount)}
      </div>
      <label class="field"><span class="field-label">Albo wpisz</span>
        <div class="input-unit"><input inputmode="decimal" data-input="amount" placeholder="np. ${t.chips[3]}" value="${esc(d.amount)}"><span>${t.unit}</span></div>
        <span class="field-hint">${t.amountHint}</span>
      </label>`);
  }
  if (cur === "money") {
    body = step("Ile wydawałeś na palenie?", "Wystarczy z grubsza. Zobaczysz, ile zostaje Ci w kieszeni.", `
      <label class="field"><span class="field-label">Kwota</span>
        <div class="input-unit"><input inputmode="decimal" data-input="money" placeholder="np. 120" value="${esc(d.money)}"><span>zł</span></div>
      </label>
      <div class="field" role="group" aria-label="Jak często"><span class="field-label">Jak często</span>
        ${chips("period", PERIODS.map((p) => ({ value: p.id, label: p.label })), d.period)}
      </div>`);
  }
  if (cur === "start") {
    body = step("Od kiedy nie palisz?", "Wcześniejsze dni możesz potem odhaczyć wstecz.", `
      <div class="field" role="group" aria-label="Początek">
        ${chips("startChoice", [{ value: "today", label: "Od dziś" }, { value: "yesterday", label: "Od wczoraj" }, { value: "other", label: "Inna data" }], d.startChoice)}
      </div>
      ${d.startChoice === "other" ? `<label class="field"><span class="field-label">Data</span>
        <input type="date" data-input="quitDate" max="${todayKey()}" value="${esc(d.quitDate)}"></label>` : ""}`);
  }
  if (cur === "summary") {
    const p = draftProfile(d);
    const cpd = costPerDay(p), ppd = perDay(p);
    body = step("Tyle zyskujesz", "Każdy odhaczony dzień dokłada się do tych liczb.", `
      <div class="pace-table">
        <div class="pace-row"><span>Każdy dzień</span><strong>${money(cpd)}</strong><em>${unitText(ppd, p)} mniej</em></div>
        <div class="pace-row"><span>Miesiąc</span><strong>${money(cpd * 30.44)}</strong><em>${unitText(ppd * 30.44, p)} mniej</em></div>
        <div class="pace-row"><span>Rok</span><strong>${money(cpd * 365)}</strong><em>${unitText(ppd * 365, p)} mniej</em></div>
      </div>
      <p class="note muted">Start: ${formatDate(p.quitDate)}.</p>`);
  }

  const left = d.step > 0
    ? `<button class="icon-btn" data-action="ob-back" aria-label="Wstecz">${icon("back")}</button>`
    : S.editing ? `<button class="text-btn link" data-action="ob-cancel">Anuluj</button>` : "<span></span>";

  return `<main class="onboarding">
    <div class="ob-top">${left}
      <div class="ob-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${OB_STEPS.length}" aria-valuenow="${d.step + 1}">
        ${OB_STEPS.map((_, i) => `<span class="${i <= d.step ? "on" : ""}"></span>`).join("")}
      </div><span></span>
    </div>
    ${body}
    <div class="ob-actions">
      <button class="primary" data-action="ob-next" ${obValid(d, d.step) ? "" : "disabled"}>${cur === "summary" ? (S.editing ? "Zapisz" : "Zaczynam") : "Dalej"}</button>
    </div>
  </main>`;
}
const step = (title, lead, fields) =>
  `<section class="ob-step"><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}<div class="ob-fields">${fields}</div></section>`;

function refreshObButton() {
  const b = root.querySelector('[data-action="ob-next"]');
  if (b) b.disabled = !obValid(S.ob, S.ob.step);
}

// ---------- ekran główny ----------
function homeView() {
  const tabs = [{ id: "today", label: "Dziś" }, { id: "history", label: "Postępy" }];
  return `<div class="app">
    <main class="content">${S.tab === "today" ? todayView() : historyView()}</main>
    <nav class="tabbar" aria-label="Nawigacja">${tabs.map((t) => `
      <button class="tab ${S.tab === t.id ? "active" : ""}" data-action="tab" data-tab="${t.id}" ${S.tab === t.id ? 'aria-current="page"' : ""}>
        ${icon(t.id)}<span>${t.label}</span></button>`).join("")}
    </nav>
    ${sheetView()}
    ${S.toast ? `<div class="toast" role="status">${esc(S.toast)}</div>` : ""}
  </div>`;
}

const settingsBtn = () => `<button class="icon-btn" data-action="open" data-sheet="settings" aria-label="Ustawienia">${icon("gear", 20)}</button>`;

function todayView() {
  const p = P();
  const sel = S.selected;
  const st = statusOf(sel);
  const s = streak();
  const beforeQuit = sel < p.quitDate;
  const future = sel > S.today;
  const isToday = sel === S.today;
  const clean = cleanDays();
  const dayIdx = daysBetween(p.quitDate, sel);

  const heroState = st === "clean" ? "is-done" : st === "slip" ? "is-slip" : "";
  const tickLabel = isToday ? "Dziś nie palę" : "Ten dzień bez palenia";
  let heroAction = "";
  if (future) heroAction = `<p class="muted">Ten dzień jeszcze przed Tobą.</p>`;
  else if (beforeQuit) heroAction = `<p class="muted">To dzień przed startem (${formatShort(p.quitDate)}).</p>`;
  else {
    heroAction = `<div class="item-main">
        <button class="tick tick-lg ${st === "clean" ? "done" : ""}" data-action="toggle-clean" aria-pressed="${st === "clean"}" aria-label="${tickLabel}">${icon("check", 26)}</button>
        <div class="item-text">
          <h2>${st === "clean" ? (isToday ? "Dziś bez palenia 💪" : "Bez palenia ✓") : st === "slip" ? "Zdarzyło się zapalić" : tickLabel}</h2>
          <p class="muted small">${st === "clean" ? "Odhaczone. Tak trzymaj." : st === "slip" ? "Nie przekreślaj wszystkiego — liczy się następny dzień." : "Odhacz, gdy dzień jest czysty."}</p>
        </div>
      </div>
      ${st !== "clean" ? `<button class="link small ${st === "slip" ? "" : "danger-link"}" data-action="slip">${st === "slip" ? "Cofnij — nie paliłem" : "Zapaliłem"}</button>` : ""}`;
  }

  return `<div class="page">
    <header class="page-head">
      <div>
        <p class="eyebrow">${relativeLabel(sel, S.today)}${!beforeQuit && !future ? ` · dzień ${dayIdx + 1}` : ""}</p>
        <h1>${cap(formatLong(sel))}</h1>
      </div>
      ${settingsBtn()}
    </header>

    ${weekStrip()}

    <section class="card hero ${heroState}">
      <div class="hero-count">
        <strong>${s}</strong>
        <span>${s === 1 ? "dzień" : "dni"} z rzędu bez palenia</span>
      </div>
      ${heroAction}
    </section>

    <section class="card quote-card">
      <p class="eyebrow">${icon("flame", 14)} Na dziś</p>
      <blockquote>${esc(quoteFor(daysBetween("2026-01-01", sel)))}</blockquote>
      <button class="link small" data-action="next-quote">${icon("refresh", 14)} Inny tekst</button>
    </section>

    <div class="stats">
      <div class="stat stat-hero">
        <span class="stat-label">Zaoszczędzone</span>
        <span class="stat-value">${money(clean * costPerDay())}</span>
        <span class="muted small">za ${clean} ${daysWord(clean)} bez palenia</span>
      </div>
      <div class="stat">
        <span class="stat-label">Odpuszczone</span>
        <span class="stat-value">${fmtNum(clean * perDay())}</span>
        <span class="muted small">${typeOf(p.type).id === "epapieros" ? "ml liquidu" : plural(clean * perDay(), typeOf(p.type).forms)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Najdłuższa seria</span>
        <span class="stat-value">${bestStreak()}</span>
        <span class="muted small">${daysWord(bestStreak())}</span>
      </div>
    </div>

    <button class="secondary sos-btn" data-action="open" data-sheet="sos">${icon("wind", 20)} Mam ochotę zapalić</button>
  </div>`;
}

function weekStrip() {
  const days = weekDays(S.selected);
  const p = P();
  return `<div class="week">
    <button class="icon-btn" data-action="week" data-dir="-1" aria-label="Poprzedni tydzień">${icon("back", 18)}</button>
    <div class="week-days">${days.map((k, i) => {
      const st = statusOf(k);
      const state = k > S.today || k < p.quitDate ? "rest" : st === "clean" ? "done" : st === "slip" ? "missed" : "pending";
      return `<button class="wd ${state} ${k === S.selected ? "selected" : ""} ${k === S.today ? "today" : ""}" data-action="select" data-day="${k}"
          aria-label="${WEEKDAYS_SHORT[i]} ${formatShort(k)}" ${k === S.selected ? 'aria-current="date"' : ""}>
          <span class="wd-name">${WEEKDAYS_SHORT[i]}</span>
          <span class="wd-num">${dayNumber(k)}</span>
          <span class="wd-dots">${st ? `<i class="on ${st === "slip" ? "slip" : ""}"></i>` : ""}</span>
        </button>`;
    }).join("")}</div>
    <button class="icon-btn" data-action="week" data-dir="1" aria-label="Następny tydzień">${icon("chevron", 18)}</button>
    ${S.selected !== S.today ? `<button class="link today-link" data-action="select" data-day="${S.today}">Wróć do dziś</button>` : ""}
  </div>`;
}

const WEEKS = 8;
function historyView() {
  const p = P();
  const s = streak();
  const clean = cleanDays();
  const since = daysBetween(p.quitDate, S.today) + 1;
  const firstWeek = addDays(weekStart(S.today), -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, i) => weekDays(addDays(firstWeek, 7 * i))).reverse();

  // początek obecnej serii — od niego liczymy zmiany w organizmie
  const serieDays = s;
  const ms = milestonesFor(p.type);

  return `<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">Postępy</p><h1>Jak idzie</h1></div>
      ${settingsBtn()}
    </header>

    <div class="stats">
      <div class="stat stat-hero">
        <span class="stat-label">${icon("flame", 16)} Seria</span>
        <span class="stat-value">${s}</span>
        <span class="muted small">${daysWord(s)} z rzędu bez palenia</span>
      </div>
      <div class="stat">
        <span class="stat-label">Dni bez palenia</span>
        <span class="stat-value">${clean}<small>/${since}</small></span>
        <span class="muted small">od ${formatShort(p.quitDate)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Zaoszczędzone</span>
        <span class="stat-value">${money(clean * costPerDay())}</span>
        <span class="muted small">${money(costPerDay() * 30.44)} miesięcznie</span>
      </div>
      <div class="stat">
        <span class="stat-label">Wpadki</span>
        <span class="stat-value">${slipDays()}</span>
        <span class="muted small">${slipDays() ? "każda to lekcja" : "zero — brawo"}</span>
      </div>
    </div>

    <section class="card grid-card">
      <div class="grid-row grid-head"><span></span>${WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join("")}</div>
      ${weeks.map((w) => `<div class="grid-row"><span class="grid-label">${formatShort(w[0])}</span>${w.map((k) => {
        const st = statusOf(k);
        const state = k > S.today ? "future" : k < p.quitDate ? "off" : st === "clean" ? "done" : st === "slip" ? "missed" : "open";
        return `<button class="cell ${state} ${k === S.today ? "today" : ""}" data-action="open-day" data-day="${k}" aria-label="${formatShort(k)}" title="${formatShort(k)}"></button>`;
      }).join("")}</div>`).join("")}
      <div class="legend small muted">
        <span><i class="cell done"></i> bez palenia</span>
        <span><i class="cell missed"></i> wpadka</span>
        <span><i class="cell open"></i> nieodhaczony</span>
      </div>
    </section>

    <div class="section-head"><h2>Co się zmienia</h2></div>
    <section class="card list milestones">
      ${ms.map((m) => {
        const pct = Math.min(100, Math.round((serieDays / m.day) * 100));
        const done = serieDays >= m.day;
        return `<div class="list-row ms-row ${done ? "ms-done" : ""}">
          <div class="ms-text">
            <p class="list-title">${done ? "✓ " : ""}${m.title}</p>
            <p class="muted small">${m.text}</p>
            <div class="ms-bar"><i style="width:${pct}%"></i></div>
          </div>
          <span class="ms-day small">${m.day} ${daysWord(m.day)}</span>
        </div>`;
      }).join("")}
    </section>
    <p class="muted small">Liczone od początku obecnej serii. Orientacyjnie — u każdego przebiega to trochę inaczej.</p>
  </div>`;
}

// ---------- arkusze ----------
let sosTimer = 0;
let sosEnd = 0;

function sheetView() {
  if (!S.sheet) return "";
  let title = "", body = "";
  if (S.sheet === "settings") {
    title = "Ustawienia";
    const set = loadSettings();
    const dark = isDark(set);
    const p = P();
    body = `<div class="form">
      <div class="field" role="group" aria-label="Motyw"><span>Motyw</span>
        <div class="segmented" role="radiogroup">${THEMES.map((t) => `
          <button role="radio" aria-checked="${set.theme === t.id}" class="${set.theme === t.id ? "selected" : ""}" data-action="theme" data-value="${t.id}">${t.label}</button>`).join("")}
        </div>
      </div>
      <div class="field" role="group" aria-label="Kolor akcentu"><span>Kolor akcentu</span>
        <div class="swatches" role="radiogroup">${ACCENTS.map((a) => `
          <button role="radio" aria-checked="${set.accent === a.id}" class="swatch ${set.accent === a.id ? "selected" : ""}" data-action="accent" data-value="${a.id}">
            <span class="swatch-dot" style="background:${dark ? a.dark : a.light}">${set.accent === a.id ? icon("check", 16) : ""}</span>
            <span class="small">${a.name}</span>
          </button>`).join("")}
        </div>
        <span class="muted small">Wygląd zapisuje się na tym urządzeniu.</span>
      </div>
      <div class="field"><span>Twoje dane</span>
        <p class="small">${typeOf(p.type).title} · ${unitText(p.amount)}${typeOf(p.type).perWeek ? " tygodniowo" : " dziennie"} · ${money(p.money)} ${PERIODS.find((x) => x.id === p.period)?.label ?? ""} · start ${formatShort(p.quitDate)}</p>
        <button class="secondary" data-action="edit-profile">Zmień dane</button>
      </div>
      ${S.confirmReset ? `<div class="confirm">
          <p class="small">Usunąć wszystkie dane i odhaczone dni? Tego nie da się cofnąć.</p>
          <div class="row"><button class="danger" data-action="reset-yes">Usuń wszystko</button><button class="secondary" data-action="reset-no">Anuluj</button></div>
        </div>` : `<button class="link danger-link" data-action="reset">Usuń moje dane i zacznij od nowa</button>`}
      <p class="muted small">Zalogowano jako ${esc(S.user.displayName ?? S.user.email)}. <button class="link small" data-action="sign-out">Wyloguj</button></p>
    </div>`;
  }
  if (S.sheet === "sos") {
    title = "Przeczekaj to";
    const left = Math.max(0, Math.ceil((sosEnd - Date.now()) / 1000));
    body = `<div class="form sos">
      <p class="sos-lead">Ochota zwykle mija po kilku minutach. Daj sobie 3 minuty.</p>
      <div class="sos-timer" id="sos-timer">${sosEnd ? fmtTimer(left) : "3:00"}</div>
      ${sosEnd ? `<button class="secondary" data-action="sos-stop">Przerwij</button>` : `<button class="primary" data-action="sos-start">Start — 3 minuty</button>`}
      <blockquote class="sos-quote">${esc(QUOTES[Math.floor(Math.random() * QUOTES.length)].replace("{money}", money(cleanDays() * costPerDay())).replace("{count}", unitText(cleanDays() * perDay())).replace("{days}", String(streak())).replace("{daysWord}", daysWord(streak())))}</blockquote>
      <ul class="sos-tips">${SOS_TIPS.map((t) => `<li>${t}</li>`).join("")}</ul>
    </div>`;
  }
  return `<div class="sheet-backdrop" data-action="close">
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${title}" data-action="noop">
      <header class="sheet-head"><h2>${title}</h2>
        <button class="icon-btn" data-action="close" aria-label="Zamknij">${icon("close")}</button></header>
      <div class="sheet-body">${body}</div>
    </section>
  </div>`;
}
const fmtTimer = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
function sosTick() {
  const left = Math.max(0, Math.ceil((sosEnd - Date.now()) / 1000));
  const el = document.getElementById("sos-timer");
  if (el) el.textContent = fmtTimer(left);
  if (left <= 0) {
    clearInterval(sosTimer); sosEnd = 0;
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    S.sheet = null;
    notify("Udało się — przetrwałeś ochotę 💪");
  }
}

// ---------- zdarzenia ----------
const actions = {
  "sign-in": () => signIn(),
  "sign-out": () => { S.sheet = null; signOut(auth); },
  tab: (el) => {
    const t = el.dataset.tab;
    if (t === "today" && S.tab === "today") S.selected = S.today;
    S.tab = t; render(); window.scrollTo(0, 0);
  },
  select: (el) => { S.selected = el.dataset.day; S.quoteShift = 0; render(); },
  week: (el) => { S.selected = addDays(S.selected, 7 * Number(el.dataset.dir)); render(); },
  "open-day": (el) => { if (el.dataset.day > S.today) return; S.selected = el.dataset.day; S.tab = "today"; render(); window.scrollTo(0, 0); },
  "toggle-clean": () => {
    const k = S.selected, on = statusOf(k) === "clean";
    setDay(k, on ? null : "clean");
    if (navigator.vibrate) navigator.vibrate(10);
    if (!on) {
      const s = streak();
      notify(STREAK_QUOTES[s] && k === S.today ? `${s} ${daysWord(s)} 🔥` : "Odhaczone 💪");
    }
  },
  slip: () => {
    const k = S.selected, isSlip = statusOf(k) === "slip";
    setDay(k, isSlip ? null : "slip");
    if (!isSlip) notify("Zdarza się. Liczy się następny dzień.");
  },
  "next-quote": () => { S.quoteShift++; render(); },
  open: (el) => { S.sheet = el.dataset.sheet; S.confirmReset = false; render(); },
  close: () => { S.sheet = null; clearInterval(sosTimer); sosEnd = 0; render(); },
  noop: () => {},
  theme: (el) => { updateSettings({ theme: el.dataset.value }); render(); },
  accent: (el) => { updateSettings({ accent: el.dataset.value }); render(); },
  reset: () => { S.confirmReset = true; render(); },
  "reset-no": () => { S.confirmReset = false; render(); },
  "reset-yes": () => {
    S.sheet = null; S.confirmReset = false; S.ob = null;
    deleteAll().catch((e) => { console.error(e); notify("Nie udało się usunąć danych z serwera."); });
  },
  "edit-profile": () => { S.sheet = null; S.editing = true; S.ob = newDraft(S.profile); render(); window.scrollTo(0, 0); },
  "sos-start": () => { sosEnd = Date.now() + 180000; clearInterval(sosTimer); sosTimer = setInterval(sosTick, 500); render(); },
  "sos-stop": () => { clearInterval(sosTimer); sosEnd = 0; render(); },

  // ankieta
  "ob-set": (el) => {
    if (el.dataset.field === "type" && S.ob.type !== el.dataset.value) S.ob.amount = "";
    S.ob[el.dataset.field] = el.dataset.value;
    render(true);
  },
  "ob-back": () => { S.ob.step = Math.max(0, S.ob.step - 1); render(); },
  "ob-cancel": () => { S.editing = false; S.ob = null; render(); },
  "ob-next": () => {
    const d = S.ob;
    if (!obValid(d, d.step)) return;
    if (d.step < OB_STEPS.length - 1) { d.step++; render(); window.scrollTo(0, 0); return; }
    const p = draftProfile(d);
    S.profile = p; S.editing = false; S.ob = null; S.tab = "today"; S.selected = S.today;
    render();
    setDoc(profileRef(), p).catch((e) => { console.error(e); notify("Serwer nie przyjął zmian."); });
  },
};

root.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  if (el.tagName === "BUTTON") e.preventDefault();
  actions[el.dataset.action]?.(el, e);
});

root.addEventListener("input", (e) => {
  const f = e.target.dataset?.input;
  if (!f || !S.ob) return;
  S.ob[f] = e.target.value;
  if (f === "amount") root.querySelectorAll('[data-field="amount"]').forEach((b) => {
    const on = b.dataset.value === e.target.value.trim();
    b.classList.toggle("selected", on); b.setAttribute("aria-checked", String(on));
  });
  refreshObButton();
});

root.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset?.input) { e.preventDefault(); actions["ob-next"](); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.sheet) actions.close(); });

// Nowy dzień po północy / po powrocie do aplikacji.
function rollDay() {
  const now = todayKey();
  if (now !== S.today) {
    if (S.selected === S.today) S.selected = now;
    S.today = now;
    if (screen()[0] === "home") render();
  }
}
setInterval(rollDay, 60000);
document.addEventListener("visibilitychange", rollDay);
