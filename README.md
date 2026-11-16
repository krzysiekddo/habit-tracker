# Smoke Free

Aplikacja pomagająca rzucić palenie — w tym samym stylu co Runs i Lock In.

**Adres:** https://krzysiekddo.github.io/habit-tracker/

- Na start krótka ankieta: co palisz (papierosy, IQOS/glo, e-papieros, snus), ile i ile wydawałeś.
- Codziennie odhaczasz dzień bez palenia; seria, zaoszczędzone pieniądze i „odpuszczone” papierosy liczą się same.
- Teksty motywacyjne na każdy dzień, przycisk „Mam ochotę zapalić” z 3-minutowym odliczaniem i wskazówkami.
- Postępy: kalendarz 8 tygodni, statystyki i kamienie milowe zdrowia.

Czysty HTML/CSS/JS (bez budowania), hostowane na GitHub Pages; dane w Firebase (logowanie Google,
Firestore: `users/{uid}/smoke/profile` i `users/{uid}/smokeDays/{data}`), reguły w `firestore.rules`.
