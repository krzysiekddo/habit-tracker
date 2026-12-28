import { onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, doc, getDocs, onSnapshot, setDoc, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db, googleProvider } from "./firebase.js";
import {
  addDays, dayNumber, daysBetween, formatDate, formatLong, formatShort, relativeLabel, todayKey,
  weekDays, weekStart, WEEKDAYS_SHORT,
} from "./dates.js";
import { ACCENTS, THEMES, applySettings, isDark, loadSettings, updateSettings } from "./settings.js?v=75";
import { DAY_QUOTES, DIETS, MILESTONES, QUOTES, TASKS, TOTAL, WATER_GOAL, daysWord } from "./challenge.js?v=75";

applySettings();

const BRAND = "75 Hard";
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
  profile: null,          // { diet, start, attempts: [{ start, days }], createdAt }
  profileLoaded: false,
  daysLoaded: false,
  days: new Map(),        // data -> { tasks: { id: true }, water: ml }
  error: null,
  tab: "today",
  today: todayKey(),
  selected: todayKey(),
  quoteShift: 0,
  sheet: null,            // "settings" | "restart" | null
  confirmReset: false,
  editing: false,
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
const liters = (ml) => new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 }).format(ml / 1000);

const PATHS = {
  today: "M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  history: "M4 19h16M7 16v-5m5 5V7m5 9v-8",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17l9-10",
  chevron: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  flame: "M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9Z",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  minus: "M6 12h12",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
};
const icon = (name, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

// ---------- logika wyzwania ----------
const P = () => S.profile;
const EMPTY = { tasks: {}, water: 0 };
const dayOf = (k) => S.days.get(k) ?? EMPTY;
const doneCount = (k) => TASKS.filter((t) => dayOf(k).tasks?.[t.id]).length;
const complete = (k) => doneCount(k) === TASKS.length;
const endKey = (p = P()) => addDays(p.start, TOTAL - 1);
const dayNo = (k) => daysBetween(P().start, k) + 1;
const inRange = (k) => k >= P().start && k <= endKey();
const editable = (k) => inRange(k) && k <= S.today;

/** Ile dni z rzędu od startu jest domkniętych w całości. */
function closedDays() {
  let n = 0;
  while (n < TOTAL && addDays(P().start, n) <= S.today && complete(addDays(P().start, n))) n++;
  return n;
}
/** Pierwszy miniony dzień, którego nie domknięto (albo null). */
function brokenDay() {
  const k = addDays(P().start, closedDays());
  return k < S.today && k <= endKey() ? k : null;
}
const finished = () => closedDays() === TOTAL;
const bestRun = () => Math.max(closedDays(), ...(P().attempts ?? []).map((a) => a.days));

function quoteFor(k) {
  const n = dayNo(k);
  if (S.quoteShift === 0 && DAY_QUOTES[n]) return DAY_QUOTES[n];
  const i = daysBetween("2026-01-01", k) + S.quoteShift;
  return QUOTES[((i % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

// ---------- zapis ----------
const profileRef = () => doc(db, "users", S.user.uid, "hard75", "profile");
const daysCol = () => collection(db, "users", S.user.uid, "hard75Days");
const saveFailed = (e) => { console.error(e); notify("Serwer nie przyjął zmian."); };
const fullDay = () => ({ tasks: Object.fromEntries(TASKS.map((t) => [t.id, true])), water: WATER_GOAL });

function setDay(k, day) {
  const was = complete(k);
  S.days.set(k, day);
  setDoc(doc(daysCol(), k), day).catch(saveFailed);
  if (navigator.vibrate) navigator.vibrate(10);
  if (!was && complete(k)) notify(finished() ? "75/75. Zrobione!" : `Dzień ${dayNo(k)} domknięty 💪`);
  else render(true);
}

function saveProfile(p, fillUntil) {
  const batch = writeBatch(db);
  batch.set(profileRef(), p);
  // Start z datą wsteczną: wcześniejsze dni zaliczamy jako zrobione.
  for (let k = p.start; fillUntil && k < fillUntil; k = addDays(k, 1)) {
    S.days.set(k, fullDay());
    batch.set(doc(daysCol(), k), fullDay());
  }
  S.profile = p;
  batch.commit().catch(saveFailed);
}

function restart() {
  const p = P();
  const days = closedDays();
  const start = finished() && endKey() >= S.today ? addDays(S.today, 1) : S.today;
  S.sheet = null; S.tab = "today"; S.selected = S.today;
  saveProfile({ ...p, start, attempts: [...(p.attempts ?? []), { start: p.start, days }] });
  render(); window.scrollTo(0, 0);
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
  Object.assign(S, { user: u, profile: null, profileLoaded: false, daysLoaded: false, days: new Map(), error: null, ob: null, editing: false });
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
    S.days = new Map(snap.docs.map((d) => [d.id, d.data()]));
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
    <h1>75 dni. Zero wyjątków.</h1>
    <p class="muted">Codziennie ta sama lista. Odhaczasz wszystko albo wracasz do dnia pierwszego.</p>
    <button class="primary" data-action="sign-in" ${S.signInBusy ? "disabled" : ""}>Zaloguj się przez Google</button>
    ${S.signInError ? `<p class="error" role="alert">${esc(S.signInError)}</p>` : ""}
  </main>`;
}

// ---------- ankieta ----------
const OB_STEPS = ["rules", "diet", "start"];
function startOptions() {
  const t = todayKey();
  const o = [{ value: t, label: "Dziś" }, { value: addDays(t, 1), label: "Jutro" }];
  const monday = addDays(weekStart(t), 7);
  if (monday > addDays(t, 1)) o.push({ value: monday, label: "Od poniedziałku" });
  const jan1 = `${Number(t.slice(0, 4)) + 1}-01-01`;
  if (t.slice(5, 7) === "12" && !o.some((x) => x.value === jan1)) o.push({ value: jan1, label: "1 stycznia" });
  return o;
}
const newDraft = (p) => ({ step: p ? 1 : 0, diet: p?.diet ?? "", start: p?.start ?? todayKey() });

function obValid(d, i) {
  if (OB_STEPS[i] === "diet") return !!d.diet.trim();
  if (OB_STEPS[i] === "start") return !!d.start && d.start > addDays(todayKey(), -TOTAL) && d.start <= addDays(todayKey(), 366);
  return true;
}
const chips = (field, options, value) =>
  `<div class="chips" role="radiogroup">${options.map((o) =>
    `<button type="button" role="radio" aria-checked="${o.value === value}" class="${o.value === value ? "selected" : ""}" data-action="ob-set" data-field="${field}" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join("")}</div>`;
const step = (title, lead, fields) =>
  `<section class="ob-step"><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}<div class="ob-fields">${fields}</div></section>`;

function startNote(d) {
  if (!obValid(d, 2)) return "Wybierz datę z ostatnich 74 dni albo przyszłą.";
  const back = d.start < todayKey() && d.start < (S.editing ? P().start : todayKey());
  return `Dzień 75 wypada ${formatDate(addDays(d.start, TOTAL - 1))}.${back ? " Wcześniejsze dni zaliczę jako zrobione." : ""}`;
}

function onboardingView() {
  if (!S.ob) S.ob = newDraft(S.editing ? S.profile : null);
  const d = S.ob;
  const cur = OB_STEPS[d.step];
  let body = "";
  if (cur === "rules") {
    body = step("Codziennie, przez 75 dni", "Opuścisz jeden punkt, zaczynasz od dnia pierwszego.", `
      <section class="card list">${TASKS.map((t) => `<div class="list-row"><div><p class="list-title">${t.title}</p><p class="muted small">${t.text}</p></div></div>`).join("")}</section>
      <p class="muted small">To ostry plan. Przy chorobach serca lub nerek, kontuzji albo w ciąży najpierw porozmawiaj z lekarzem.</p>`);
  }
  if (cur === "diet") {
    body = step("Jaka dieta?", "Zasady ustalasz sam, ale potem ich nie zmieniasz.", `
      ${chips("diet", DIETS.map((x) => ({ value: x, label: x })), d.diet)}
      <label class="field"><span class="field-label">Albo wpisz swoją</span>
        <input data-input="diet" maxlength="80" placeholder="np. bez cukru i pieczywa" value="${esc(d.diet)}"></label>`);
  }
  if (cur === "start") {
    body = step("Kiedy startujesz?", "", `
      ${chips("start", startOptions(), d.start)}
      <label class="field"><span class="field-label">Inna data</span>
        <input type="date" data-input="start" min="${addDays(todayKey(), 1 - TOTAL)}" value="${esc(d.start)}"></label>
      <p class="note muted" id="start-note">${startNote(d)}</p>`);
  }
  const first = S.editing ? 1 : 0;
  const left = d.step > first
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
      <button class="primary" data-action="ob-next" ${obValid(d, d.step) ? "" : "disabled"}>${cur === "start" ? (S.editing ? "Zapisz" : "Zaczynam") : "Dalej"}</button>
    </div>
  </main>`;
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

function noticeView() {
  if (finished()) return `<section class="card notice is-done">
      <h2>75/75. Ukończone!</h2>
      <p>Od ${formatShort(P().start)} do ${formatShort(endKey())}, bez jednego wyjątku.</p>
      <button class="secondary" data-action="open" data-sheet="restart">Zacznij kolejną rundę</button>
    </section>`;
  const b = brokenDay();
  if (!b) return "";
  const missing = TASKS.filter((t) => !dayOf(b).tasks?.[t.id]).map((t) => t.title.toLowerCase());
  return `<section class="card notice is-slip">
      <h2>Dzień ${dayNo(b)} nie jest domknięty</h2>
      <p>${cap(formatShort(b))} brakuje: ${missing.length === TASKS.length ? "całej listy" : missing.join(", ")}.</p>
      <div class="actions">
        ${S.selected === b ? "" : `<button class="secondary" data-action="select" data-day="${b}">Zapomniałem odhaczyć</button>`}
        <button class="danger" data-action="open" data-sheet="restart">Od dnia 1</button>
      </div>
    </section>`;
}

function todayView() {
  const p = P(), sel = S.selected, can = editable(sel);
  const n = dayNo(sel), done = doneCount(sel);
  let hero;
  if (sel < p.start) {
    const left = daysBetween(sel, p.start);
    hero = sel >= S.today
      ? `<div class="hero-count"><strong>${left}</strong><span>${daysWord(left)} do startu</span></div><p class="muted">Dzień 1 to ${formatLong(p.start)}.</p>`
      : `<p class="muted">Ten dzień był przed startem (${formatShort(p.start)}).</p>`;
  } else if (sel > endKey()) hero = `<p class="muted">Wyzwanie kończy się ${formatDate(endKey())}.</p>`;
  else hero = `<div class="hero-count"><strong>${n}</strong><span>dzień z ${TOTAL}</span></div>
      ${can ? `<div><div class="ms-bar"><i style="width:${(done / TASKS.length) * 100}%"></i></div>
      <p class="muted small hero-note">${done === TASKS.length ? "Cała lista zrobiona." : `${done} z ${TASKS.length} zrobione`}</p></div>` : `<p class="muted">Ten dzień jeszcze przed Tobą.</p>`}`;

  return `<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">${relativeLabel(sel, S.today)}</p><h1>${cap(formatLong(sel))}</h1></div>
      ${settingsBtn()}
    </header>
    ${weekStrip()}
    ${noticeView()}
    <section class="card hero ${can && complete(sel) ? "is-done" : ""}">${hero}</section>
    ${can ? `<section class="card list tasks">${TASKS.map((t) => taskRow(t, sel)).join("")}</section>` : ""}
    ${inRange(sel) ? `<section class="card quote-card">
      <p class="eyebrow">${icon("flame", 14)} Na dziś</p>
      <blockquote>${esc(quoteFor(sel))}</blockquote>
      <button class="link small" data-action="next-quote">${icon("refresh", 14)} Inny tekst</button>
    </section>` : ""}
  </div>`;
}

function taskRow(t, k) {
  const day = dayOf(k), on = !!day.tasks?.[t.id];
  const water = day.water ?? 0;
  const text = t.id === "diet" ? `${esc(P().diet)}. Zero cheat meali.` : t.id === "water" ? `${liters(water)} z ${liters(WATER_GOAL)} l` : t.text;
  return `<div class="task ${on ? "on" : ""}">
    <button class="task-main" data-action="toggle-task" data-task="${t.id}" aria-pressed="${on}">
      <span class="tick tick-md ${on ? "done" : ""}">${icon("check", 22)}</span>
      <span class="task-text"><span class="list-title">${t.title}</span><span class="muted small">${text}</span></span>
    </button>
    ${t.id === "water" && !on ? `<div class="water">
      <button data-action="water" data-ml="-250" aria-label="Odejmij 0,25 l" ${water ? "" : "disabled"}>${icon("minus", 18)}</button>
      <button data-action="water" data-ml="250">+0,25 l</button>
      <button data-action="water" data-ml="500">+0,5 l</button>
    </div>` : ""}
  </div>`;
}

function weekStrip() {
  return `<div class="week">
    <button class="icon-btn" data-action="week" data-dir="-1" aria-label="Poprzedni tydzień">${icon("back", 18)}</button>
    <div class="week-days">${weekDays(S.selected).map((k, i) => {
      const some = inRange(k) && doneCount(k) > 0;
      const state = !editable(k) ? "rest" : complete(k) ? "done" : k < S.today ? "missed" : "pending";
      return `<button class="wd ${state} ${k === S.selected ? "selected" : ""} ${k === S.today ? "today" : ""}" data-action="select" data-day="${k}"
          aria-label="${WEEKDAYS_SHORT[i]} ${formatShort(k)}" ${k === S.selected ? 'aria-current="date"' : ""}>
          <span class="wd-name">${WEEKDAYS_SHORT[i]}</span><span class="wd-num">${dayNumber(k)}</span>
          <span class="wd-dots">${some ? `<i class="${complete(k) ? "on" : ""}"></i>` : ""}</span>
        </button>`;
    }).join("")}</div>
    <button class="icon-btn" data-action="week" data-dir="1" aria-label="Następny tydzień">${icon("chevron", 18)}</button>
    ${S.selected !== S.today ? `<button class="link today-link" data-action="select" data-day="${S.today}">Wróć do dziś</button>` : ""}
  </div>`;
}

function historyView() {
  const p = P(), closed = closedDays();
  const keys = Array.from({ length: TOTAL }, (_, i) => addDays(p.start, i));
  const past = keys.filter((k) => k <= S.today);
  const count = (id) => past.filter((k) => dayOf(k).tasks?.[id]).length;
  const workouts = count("workout1") + count("workout2");
  const water = past.reduce((a, k) => a + (dayOf(k).water ?? 0), 0);
  const attempts = p.attempts ?? [];
  return `<div class="page">
    <header class="page-head"><div><p class="eyebrow">Postępy</p><h1>Jak idzie</h1></div>${settingsBtn()}</header>
    <div class="stats">
      <div class="stat stat-hero">
        <span class="stat-label">${icon("flame", 16)} Domknięte dni</span>
        <span class="stat-value">${closed}/${TOTAL}</span>
        <span class="muted small">${closed === TOTAL ? "Ukończone" : `Koniec: ${formatDate(endKey())}`}</span>
      </div>
      <div class="stat"><span class="stat-label">Treningi</span><span class="stat-value">${workouts}</span><span class="muted small">min. ${Math.floor(workouts * 0.75)} godz.</span></div>
      <div class="stat"><span class="stat-label">Woda</span><span class="stat-value">${Math.round(water / 1000)}</span><span class="muted small">litrów</span></div>
      <div class="stat"><span class="stat-label">Książki</span><span class="stat-value">${count("read") * 10}</span><span class="muted small">stron</span></div>
    </div>

    <section class="card">
      <div class="grid75">${keys.map((k, i) => {
        const state = k > S.today ? "future" : complete(k) ? "done" : k === S.today ? (doneCount(k) ? "partial" : "open") : "missed";
        return `<button class="cell ${state} ${k === S.today ? "today" : ""}" data-action="open-day" data-day="${k}" aria-label="Dzień ${i + 1}, ${formatShort(k)}" ${k > S.today ? "disabled" : ""}>${i + 1}</button>`;
      }).join("")}</div>
    </section>

    <div class="section-head"><h2>Kamienie milowe</h2></div>
    <section class="card list milestones">${MILESTONES.map((m) => {
      const ok = closed >= m.day;
      return `<div class="list-row ms-row ${ok ? "ms-done" : ""}">
        <div class="ms-text"><p class="list-title">${ok ? "✓ " : ""}${m.title}</p>
          <div class="ms-bar"><i style="width:${Math.min(100, Math.round((closed / m.day) * 100))}%"></i></div></div>
        <span class="ms-day small">dzień ${m.day}</span></div>`;
    }).join("")}</section>

    ${attempts.length ? `<div class="section-head"><h2>Poprzednie podejścia</h2><span class="muted small">rekord: ${bestRun()} ${daysWord(bestRun())}</span></div>
    <section class="card list">${attempts.map((a, i) => `<div class="list-row"><span class="list-title">Podejście ${i + 1}</span><span class="muted small">od ${formatShort(a.start)} · ${a.days} ${daysWord(a.days)}</span></div>`).reverse().join("")}</section>` : ""}
  </div>`;
}

// ---------- arkusze ----------
function sheetView() {
  if (!S.sheet) return "";
  let title = "", body = "";
  if (S.sheet === "restart") {
    title = finished() ? "Kolejna runda" : "Od dnia pierwszego";
    body = `<div class="form">
      <p>${finished() ? "Ukończone wyzwanie zostanie w historii, a licznik ruszy od nowa." : `To podejście zapisze się z wynikiem ${closedDays()} ${daysWord(closedDays())}, a dziś będzie dniem 1.`}</p>
      <button class="primary" data-action="restart">Zaczynam od nowa</button>
      <button class="secondary" data-action="close">Anuluj</button>
    </div>`;
  }
  if (S.sheet === "settings") {
    title = "Ustawienia";
    const set = loadSettings();
    const dark = isDark(set);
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
      <div class="field"><span>Wyzwanie</span>
        <p class="small">Dieta: ${esc(P().diet)} · start ${formatShort(P().start)}</p>
        <button class="secondary" data-action="edit-profile">Zmień dietę lub start</button>
      </div>
      ${S.confirmReset ? `<div class="confirm">
          <p class="small">Usunąć całe wyzwanie i historię? Tego nie da się cofnąć.</p>
          <div class="row"><button class="danger" data-action="reset-yes">Usuń wszystko</button><button class="secondary" data-action="reset-no">Anuluj</button></div>
        </div>` : `<button class="link danger-link" data-action="reset">Usuń moje dane</button>`}
      <p class="muted small">Zalogowano jako ${esc(S.user.displayName ?? S.user.email)}. <button class="link small" data-action="sign-out">Wyloguj</button></p>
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
  "open-day": (el) => { S.selected = el.dataset.day; S.tab = "today"; render(); window.scrollTo(0, 0); },
  "toggle-task": (el) => {
    const k = S.selected, id = el.dataset.task;
    if (!editable(k)) return;
    const d = dayOf(k), on = !d.tasks?.[id];
    setDay(k, { tasks: { ...d.tasks, [id]: on }, water: id === "water" ? (on ? WATER_GOAL : 0) : d.water ?? 0 });
  },
  water: (el) => {
    const k = S.selected;
    if (!editable(k)) return;
    const d = dayOf(k);
    const water = Math.min(WATER_GOAL, Math.max(0, (d.water ?? 0) + Number(el.dataset.ml)));
    setDay(k, { tasks: { ...d.tasks, water: water >= WATER_GOAL }, water });
  },
  "next-quote": () => { S.quoteShift++; render(); },
  open: (el) => { S.sheet = el.dataset.sheet; S.confirmReset = false; render(); },
  close: () => { S.sheet = null; render(); },
  noop: () => {},
  restart: () => restart(),
  theme: (el) => { updateSettings({ theme: el.dataset.value }); render(); },
  accent: (el) => { updateSettings({ accent: el.dataset.value }); render(); },
  reset: () => { S.confirmReset = true; render(); },
  "reset-no": () => { S.confirmReset = false; render(); },
  "reset-yes": () => {
    S.sheet = null; S.confirmReset = false; S.ob = null;
    deleteAll().catch((e) => { console.error(e); notify("Nie udało się usunąć danych z serwera."); });
  },
  "edit-profile": () => { S.sheet = null; S.editing = true; S.ob = newDraft(S.profile); render(); window.scrollTo(0, 0); },

  // ankieta
  "ob-set": (el) => { S.ob[el.dataset.field] = el.dataset.value; render(true); },
  "ob-back": () => { S.ob.step--; render(); },
  "ob-cancel": () => { S.editing = false; S.ob = null; render(); },
  "ob-next": () => {
    const d = S.ob;
    if (!obValid(d, d.step)) return;
    if (d.step < OB_STEPS.length - 1) { d.step++; render(); window.scrollTo(0, 0); return; }
    const old = S.profile;
    const until = old && old.start < S.today ? old.start : S.today;
    S.editing = false; S.ob = null; S.tab = "today"; S.selected = S.today;
    saveProfile({ diet: d.diet.trim(), start: d.start, attempts: old?.attempts ?? [], createdAt: old?.createdAt ?? new Date().toISOString() }, until);
    render(); window.scrollTo(0, 0);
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
  root.querySelectorAll(`[data-field="${f}"]`).forEach((b) => {
    const on = b.dataset.value === e.target.value.trim();
    b.classList.toggle("selected", on); b.setAttribute("aria-checked", String(on));
  });
  const note = document.getElementById("start-note");
  if (note) note.textContent = startNote(S.ob);
  root.querySelector('[data-action="ob-next"]').disabled = !obValid(S.ob, S.ob.step);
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
