// Rodzaje palenia, teksty motywacyjne i kamienie milowe.

export const TYPES = [
  {
    id: "papierosy",
    title: "Zwykłe papierosy",
    text: "Tradycyjne papierosy lub skręty.",
    amountQ: "Ile papierosów dziennie?",
    amountHint: "Średnio. Paczka to zwykle 20 sztuk.",
    unit: "szt.",
    forms: ["papieros", "papierosy", "papierosów"],
    perWeek: false,
    chips: [5, 10, 15, 20, 30],
    smoke: true,
  },
  {
    id: "iqos",
    title: "IQOS / glo",
    text: "Podgrzewacze tytoniu i wkłady.",
    amountQ: "Ile wkładów dziennie?",
    amountHint: "Średnio. Paczka to zwykle 20 wkładów.",
    unit: "szt.",
    forms: ["wkład", "wkłady", "wkładów"],
    perWeek: false,
    chips: [5, 10, 15, 20, 30],
    smoke: true,
  },
  {
    id: "epapieros",
    title: "E-papieros",
    text: "Liquidy, pody, jednorazówki.",
    amountQ: "Ile ml liquidu tygodniowo?",
    amountHint: "Jednorazówka albo pod to zwykle ok. 2 ml.",
    unit: "ml",
    forms: ["ml", "ml", "ml"],
    perWeek: true,
    chips: [5, 10, 20, 30, 50],
    smoke: false,
  },
  {
    id: "snus",
    title: "Snusy / saszetki",
    text: "Snus i saszetki nikotynowe.",
    amountQ: "Ile saszetek dziennie?",
    amountHint: "Średnio. Puszka to zwykle ok. 20 saszetek.",
    unit: "szt.",
    forms: ["saszetka", "saszetki", "saszetek"],
    perWeek: false,
    chips: [3, 5, 10, 15, 20],
    smoke: false,
  },
];

export const PERIODS = [
  { id: "day", label: "dziennie", days: 1 },
  { id: "week", label: "tygodniowo", days: 7 },
  { id: "month", label: "miesięcznie", days: 30.44 },
];

export const typeOf = (id) => TYPES.find((t) => t.id === id) ?? TYPES[0];

/** Polska odmiana: 1 papieros, 2 papierosy, 5 papierosów. */
export function plural(n, [one, few, many]) {
  const a = Math.abs(Math.round(n));
  if (a === 1) return one;
  const d = a % 10, t = a % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}
export const daysWord = (n) => plural(n, ["dzień", "dni", "dni"]);

// Teksty na każdy dzień. {money}, {count}, {days} uzupełnia aplikacja.
export const QUOTES = [
  "Głód nikotynowy trwa zwykle kilka minut. Przeczekaj go — za chwilę będzie po wszystkim.",
  "Każdy dzień bez palenia jest dowodem, że dasz radę także jutro.",
  "Nie musisz rzucać na zawsze dzisiaj. Wystarczy, że dziś nie zapalisz.",
  "Masz już {money} w kieszeni zamiast w dymie.",
  "Twoje płuca pracują dziś trochę lżej niż wczoraj.",
  "Ochota minie, czy zapalisz, czy nie. Różnica jest tylko w tym, kto wygra.",
  "Jeden papieros „tylko na chwilę” to najkrótsza droga z powrotem do paczki.",
  "Nikotyna obiecuje ulgę, którą sama wywołuje. Nie daj się nabrać.",
  "Już {days} {daysWord}. Nie zaczynaj liczenia od zera.",
  "Najtrudniejsze są pierwsze dni. Każdy następny jest łatwiejszy.",
  "Weź głęboki oddech. Poczuj, że możesz go wziąć bez kaszlu.",
  "Rzucasz nie dlatego, że musisz, tylko dlatego, że chcesz żyć lepiej.",
  "Nie zapaliłeś już {count}. To naprawdę dużo.",
  "Stres nie znika po papierosie. Znika tylko głód, który papieros sam stworzył.",
  "Za każdym razem, gdy mówisz „nie”, nawyk słabnie.",
  "Wypij szklankę wody, przejdź się, zajmij ręce. Za 5 minut będzie lżej.",
  "Jesteś silniejszy niż jedna zachcianka.",
  "Twoje ciało już zaczęło się naprawiać. Nie przerywaj mu.",
  "Pomyśl, na co wydasz {money}. Zasłużyłeś.",
  "Nie wracaj do punktu, z którego tak bardzo chciałeś uciec.",
  "Każda wygrana z ochotą to trening. Dziś znowu ćwiczysz.",
  "Palenie niczego nie rozwiązuje. Ty rozwiązujesz — właśnie teraz.",
  "Zapach, smak, oddech — wszystko wraca. Daj temu czas.",
  "Gorszy moment to nie powód, żeby zapalić. To powód, żeby o siebie zadbać.",
  "Wolność to nie musieć wychodzić na papierosa.",
  "Dziś jest dobry dzień, żeby dalej nie palić.",
  "Myśl o tym, kim się stajesz, a nie o tym, z czego rezygnujesz.",
  "Nie liczy się perfekcja, tylko to, że wracasz na właściwą drogę.",
  "Ochota to tylko myśl. Nie musisz jej słuchać.",
  "Każdy kolejny dzień to więcej zdrowia i więcej pieniędzy.",
  "Rano wstajesz z czystszymi płucami niż wtedy, gdy paliłeś. To się liczy.",
  "Dumny z siebie? Powinieneś być.",
];

// Teksty na konkretne dni serii.
export const STREAK_QUOTES = {
  0: "Dzień zero. Najtrudniej jest zacząć — właśnie zaczynasz.",
  1: "Pierwszy dzień za Tobą. To najważniejszy krok.",
  2: "Dwa dni. Nikotyna szybko opuszcza organizm — trzymaj się.",
  3: "Trzy dni. Często to szczyt głodu nikotynowego. Od teraz zwykle robi się łatwiej.",
  7: "Cały tydzień bez palenia! To już nie przypadek, tylko decyzja.",
  14: "Dwa tygodnie. Nawyk się sypie, a Ty stoisz mocno.",
  21: "Trzy tygodnie. Nowy rytm dnia zaczyna być Twoim rytmem.",
  30: "Miesiąc bez palenia. Ogromne brawa.",
  60: "Dwa miesiące. Wiele osób nigdy tu nie dochodzi. Ty doszedłeś.",
  90: "90 dni. Kwartał wolności od nikotyny.",
  100: "100 dni! Trzycyfrowy wynik.",
  180: "Pół roku bez palenia. To już styl życia.",
  365: "Rok bez palenia. Wielki szacunek.",
};

// Kamienie milowe zdrowia (liczone od początku obecnej serii).
const MILESTONES_SMOKE = [
  { day: 1, title: "Mniej tlenku węgla", text: "Poziom tlenku węgla we krwi wraca do normy, a krew lepiej przenosi tlen." },
  { day: 3, title: "Bez nikotyny", text: "Nikotyna zwykle opuszcza już organizm. Głód bywa teraz najsilniejszy, potem słabnie." },
  { day: 14, title: "Smak i węch", text: "Smak i węch są wyraźniejsze, oddychanie przychodzi łatwiej." },
  { day: 30, title: "Lżejszy oddech", text: "Mniej kaszlu i zadyszki, głód pojawia się rzadziej." },
  { day: 90, title: "Lepsze krążenie", text: "Krążenie i wydolność płuc wyraźnie się poprawiają." },
  { day: 365, title: "Zdrowsze serce", text: "Ryzyko choroby wieńcowej jest mniej więcej o połowę niższe niż u osoby palącej." },
];
const MILESTONES_NICOTINE = [
  { day: 1, title: "Pierwsza doba", text: "Poziom nikotyny we krwi gwałtownie spada." },
  { day: 3, title: "Bez nikotyny", text: "Nikotyna zwykle opuszcza już organizm. Głód bywa teraz najsilniejszy, potem słabnie." },
  { day: 14, title: "Spokojniejszy dzień", text: "Najsilniejsze objawy odstawienia zwykle mijają, sen i koncentracja się poprawiają." },
  { day: 30, title: "Rzadszy głód", text: "Ochota pojawia się rzadziej i trwa krócej." },
  { day: 90, title: "Nowe nawyki", text: "Receptory nikotynowe w mózgu w dużej mierze wracają do stanu sprzed nałogu." },
  { day: 365, title: "Rok wolności", text: "Nikotyna nie rządzi już Twoim dniem." },
];
export const milestonesFor = (type) => (typeOf(type).smoke ? MILESTONES_SMOKE : MILESTONES_NICOTINE);

export const SOS_TIPS = [
  "Wypij szklankę zimnej wody, powoli.",
  "Zrób 10 głębokich oddechów: 4 sekundy wdech, 6 sekund wydech.",
  "Wyjdź na krótki spacer albo zmień pomieszczenie.",
  "Zajmij ręce i usta: guma, owoc, orzechy.",
  "Napisz do kogoś albo zadzwoń.",
  "Przypomnij sobie, dlaczego rzucasz.",
];
