// Zasady 75 Hard, teksty i kamienie milowe.
export const TOTAL = 75;
export const WATER_GOAL = 3800; // ml, czyli galon

export const TASKS = [
  { id: "diet", title: "Dieta", text: "Trzymasz się swojego planu. Zero cheat meali." },
  { id: "alcohol", title: "Zero alkoholu", text: "Ani kropli przez 75 dni." },
  { id: "workout1", title: "Trening 1", text: "Co najmniej 45 minut." },
  { id: "workout2", title: "Trening 2 na zewnątrz", text: "Kolejne 45 minut, bez względu na pogodę." },
  { id: "water", title: "Woda 3,8 l", text: "Rozłóż ją na cały dzień." },
  { id: "read", title: "10 stron książki", text: "Rozwój albo literatura faktu. Audiobook się nie liczy." },
  { id: "photo", title: "Zdjęcie sylwetki", text: "Jedno dziennie. Zostaje w Twoim telefonie." },
];

export const DIETS = ["Czysta micha", "Bez cukru", "Bez fast foodów", "Dużo białka"];

export const daysWord = (n) => (n === 1 ? "dzień" : "dni");

export const QUOTES = [
  "Nie negocjuj ze sobą. Lista jest krótka, zrób ją.",
  "Motywacja przychodzi i odchodzi. Lista zostaje.",
  "Pogoda nie jest na liście. Trening na zewnątrz jest.",
  "Zacznij od najtrudniejszego punktu. Reszta pójdzie z górki.",
  "Dziesięć stron to kwadrans. Masz kwadrans.",
  "Nikt nie sprawdza. I właśnie o to chodzi.",
  "Nie musi Ci się chcieć. Musi być zrobione.",
  "Dziś liczy się tylko dzisiejszy dzień, nie cała siedemdziesiątka piątka.",
  "Pierwsza butelka wody przed południem ratuje cały wieczór.",
  "Zrób zdjęcie rano, zanim o nim zapomnisz.",
  "Dyscyplina to dotrzymywanie słowa danego sobie.",
  "Zły dzień z odhaczoną listą to dalej wygrany dzień.",
  "Spacer też jest treningiem. Czterdzieści pięć minut i wracasz.",
  "Wymówka brzmi rozsądnie tylko do wieczora.",
  "Małe rzeczy, codziennie, bez wyjątków.",
  "Zaplanuj jutro dziś wieczorem. Rano tylko wykonujesz.",
];
export const DAY_QUOTES = {
  1: "Dzień pierwszy. Zrób listę i idź spać z czystą głową.",
  7: "Domykasz tydzień. Teraz to już rytm, nie zryw.",
  25: "Jedna trzecia drogi. Nie zwalniaj.",
  38: "Połowa. Od teraz masz bliżej do końca niż do początku.",
  50: "Pięćdziesiątka. Zostało mniej, niż myślisz.",
  74: "Jutro finał. Dziś nadal cała lista.",
  75: "Ostatni dzień. Domknij go tak samo jak pierwszy.",
};

export const MILESTONES = [
  { day: 7, title: "Pierwszy tydzień" },
  { day: 25, title: "Jedna trzecia" },
  { day: 38, title: "Połowa" },
  { day: 50, title: "Dwie trzecie" },
  { day: 75, title: "75 Hard" },
];
