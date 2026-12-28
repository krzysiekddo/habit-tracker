# 75 Hard

Aplikacja do wyzwania 75 Hard, w tym samym stylu co Runs i Lock In.

**Adres:** https://krzysiekddo.github.io/habit-tracker/

- Codzienna lista: dieta, zero alkoholu, dwa treningi po 45 minut (jeden na zewnątrz), 3,8 l wody, 10 stron, zdjęcie.
- Niedomknięty dzień: można go uzupełnić (jeśli to tylko zapomniane odhaczenie) albo zacząć od dnia 1.
- Postępy: siatka 75 dni, sumy, kamienie milowe i poprzednie podejścia.

Czysty HTML/CSS/JS (bez budowania), hostowane na GitHub Pages; dane w Firebase (logowanie Google,
Firestore: `users/{uid}/hard75/profile` i `users/{uid}/hard75Days/{data}`), reguły w `firestore.rules`.
