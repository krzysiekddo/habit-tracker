// Poprzednia wersja aplikacji (Habits) instalowała service workera.
// Ten plik go wyłącza i czyści jego pamięć, żeby zawsze ładowała się aktualna aplikacja.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
      for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
    })(),
  );
});
