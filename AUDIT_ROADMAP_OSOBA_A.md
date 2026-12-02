# Roadmapa audytu – Osoba A

**Obszar:** uwierzytelnianie, sesja, kontrola dostępu, dane osobowe, logowanie zdarzeń.
**Hipotezy:** WA-01, WA-02, WA-03, WA-04, WA-05, WA-06, WA-07, WA-16, WA-17 (9 sztuk).
**Retestujesz:** poprawki Osoby B (WA-08 do WA-15, WA-18).

Pełny kontekst i tabela wszystkich hipotez: [AUDIT_ROADMAP.md](AUDIT_ROADMAP.md).

Zasada dla każdego testu: żądanie w Burp lub curl, zrzut ekranu, wpis w issue. Hipoteza, której nie udało się potwierdzić, też trafia do raportu jako „sprawdzono, brak podatności”. Testujesz tylko `localhost`.

---

## Etap 1. Przygotowanie (~1 dzień)

- [ ] Napisz rozdział „Zakres, zasady i wyłączenia” (rozdz. 2 raportu):
  - przedmiot: backend Spring (`:8080`), frontend Next (`:3000`), MongoDB lokalnie;
  - wyłączenia: produkcja na Render, usługi Open-Meteo i Nominatim (testujemy tylko nasz sposób korzystania z nich);
  - techniki zakazane: DoS, łamanie haseł słownikiem, testy na cudzych usługach.
- [ ] Gdy Osoba B uruchomi środowisko, załóż konta testowe: `user_a`, `user_b` (rola USER) oraz admina z własnym hasłem ustawionym przez `ADMIN_PASSWORD`. Hasła zapisz poza repo.
- [ ] Przygotuj w repo szablon znaleziska `audit/TEMPLATE.md` z 6 polami: tytuł, waga i kategoria; lokalizacja; opis z kodem; scenariusz; skutek; rekomendacja.

## Etap 2. Rozpoznanie i model zagrożeń (~2 dni)

- [ ] Mapa funkcji i ról: rejestracja, logowanie, `/auth/me`, wylogowanie, panel admina, zapis historii wyszukiwań. Dla każdej funkcji: kto ma dostęp i jakie dane przyjmuje.
- [ ] Narysuj diagram przepływu danych (DFD): przeglądarka → proxy Next (`/api/auth/*`) → Spring → MongoDB, Spring → Open-Meteo i Nominatim. Zaznacz granice zaufania. STRIDE do tego diagramu robi Osoba B.
- [ ] Przegląd kodu:
  - `backend/.../security/*` (SecurityConfig, AuthController, MeController, MongoUserDetailsService)
  - `backend/.../user/*`, `backend/.../historical/*`, `common/DataSeeder.java`
  - `frontend/src/app/context/AuthContext.tsx`, `components/withAuth.tsx`, `api/auth/*/route.ts`

## Etap 3. Testy ręczne (~4 dni)

| ID | Co sprawdzić | Jak | Dowód |
|---|---|---|---|
| WA-01 | Domyślne lub puste hasło admina | Uruchom bez `ADMIN_PASSWORD` i zaloguj się jako `admin` hasłem z `application.properties`. Potem `docker compose up` z pustą zmienną i spróbuj pustego hasła. Przed każdym wariantem wyczyść bazę. | odpowiedź 200 z `"role":"ADMIN"` |
| WA-02 | Session fixation | Zapisz wartość ciasteczka `SESSION` przed logowaniem i po nim. Jeśli się nie zmienia, wpisz znane ID w drugiej przeglądarce i sprawdź `/auth/me`. | dwa zrzuty z tym samym ID |
| WA-03 | Brak limitu prób logowania | Kilkanaście błędnych prób na `user_a` w Intruderze lub pętli curl. Sprawdź, czy pojawia się blokada lub opóźnienie. Tylko test mechanizmu obrony, bez słownika haseł. | lista odpowiedzi bez blokady |
| WA-04 | Enumeracja kont | Rejestracja z istniejącą nazwą, potem z istniejącym emailem. Porównaj komunikaty. Sprawdź też różnice przy logowaniu. | dwa różne komunikaty |
| WA-05 | Brak walidacji rejestracji | Puste hasło, hasło jednoznakowe, niepoprawny email, nazwa ze znakami specjalnymi, bardzo długie pole, brak pola w JSON. | konto utworzone z hasłem `""` |
| WA-06 | CSRF i SameSite | Sprawdź atrybuty ciasteczka `SESSION` w DevTools. Przygotuj lokalną stronę na innym porcie, która wysyła POST na `/auth/logout`, i sprawdź, czy sesja zostaje unieważniona. | atrybuty ciasteczka, wynik testu |
| WA-07 | Kontrola dostępu | `GET /v1/admin/stats` z sesją `user_a` (oczekiwane 403) i bez sesji (oczekiwane 401). W `localStorage` zmień `weather_user.role` na `ADMIN` i sprawdź, co widać w UI i co zwraca API. | kody odpowiedzi |
| WA-16 | Dane lokalizacji (RODO) | Wyszukaj pogodę jako `user_a`, potem w Mongo obejrzyj `search_logs`: dokładność współrzędnych, powiązanie z kontem, brak retencji. Sprawdź `console.log` w `weather/page.tsx`. | rekord z bazy (zamaskowany) |
| WA-17 | Brak logowania zdarzeń | Po nieudanych logowaniach i odpowiedziach 403 sprawdź logi backendu (`docker compose logs app`). | logi bez wpisów |

Uwaga do WA-07: jeśli backend poprawnie zwraca 403, to nie jest podatność. Opisz to jako kontrolę, która działa, i zaznacz, że ochrona w `withAuth` jest wyłącznie kosmetyczna.

## Etap 4. Testy automatyczne (~1 dzień)

- [ ] OWASP ZAP baseline na `http://localhost:3000` i `http://localhost:8080`. Przejrzyj alerty, odrzuć fałszywe alarmy, każdą decyzję uzasadnij.
- [ ] Semgrep z regułami dla Javy i TypeScript (`semgrep --config auto backend frontend`). Wyniki przekaż Osobie B do tabeli porównawczej.

## Etap 5. Poprawki (~3 dni)

Każda poprawka na osobnej gałęzi (`audit/WA-xx-nazwa`) i w osobnym PR. Review i retest robi Osoba B.

- [ ] **WA-01:** usunąć domyślne `admin123`. Aplikacja nie startuje bez `ADMIN_PASSWORD` albo z pustym. `docker-compose` wymaga zmiennej (`${ADMIN_PASSWORD:?wymagane}`).
- [ ] **WA-02:** zmiana ID sesji po uwierzytelnieniu (`request.changeSessionId()` albo `SessionAuthenticationStrategy`) w `login` i `register`.
- [ ] **WA-03:** limit prób logowania i rejestracji (np. Bucket4j), odpowiedź 429.
- [ ] **WA-04:** jeden ogólny komunikat przy rejestracji.
- [ ] **WA-05:** `@Valid` w kontrolerze. W `RegisterRequest`: `@NotBlank`, `@Email`, `@Size`, minimalna długość hasła.
- [ ] **WA-06:** jawnie ustawić `SameSite=Lax` (lub `Strict`) dla ciasteczka sesji albo włączyć CSRF z tokenem. Wybór uzasadnić w raporcie.
- [ ] **WA-07:** (jeśli backend jest OK) przy starcie aplikacji odświeżać dane użytkownika z `/auth/me` zamiast ufać `localStorage`.
- [ ] **WA-16:** zaokrąglać współrzędne (np. do 2 miejsc), indeks TTL na `searchedAt` (retencja), usunąć `console.log` lokalizacji.
- [ ] **WA-17:** logować nieudane logowania i odmowy dostępu (bez haseł w logach).
- [ ] Testy MockMvc: USER → 403 na `/v1/admin/stats`, brak sesji → 401, ID sesji zmienia się po logowaniu, rejestracja z niepoprawnymi danymi → 400.

## Etap 5b. Retest poprawek Osoby B

- [ ] Code review każdego PR-a Osoby B.
- [ ] Powtórz scenariusz każdego jej znaleziska na poprawionej wersji. Dla każdego zapisz status: naprawione / częściowo / ryzyko zaakceptowane, ze zrzutem ekranu.

## Etap 6. Raport (~2 dni)

- [ ] Rozdz. 1: podsumowanie dla zarządu i macierz ryzyka (skutek × prawdopodobieństwo).
- [ ] Rozdz. 2: zakres, zasady, wyłączenia.
- [ ] Rozdz. 5: diagram DFD (STRIDE dopisuje Osoba B).
- [ ] Rozdz. 7: opisy Twoich 9 znalezisk w formacie z szablonu.
- [ ] Rozdz. 9: retest poprawek Osoby B.
- [ ] Załączniki: dokładne żądania dla Twoich znalezisk.
- [ ] Korekta rozdziałów Osoby B (3, 4, 6, 8).

## Dowody Twojej pracy

- Commity z własnego konta, gałęzie `audit/WA-01-…` itd.
- Issues WA-01 … WA-07, WA-16, WA-17 przypisane do Ciebie, ze zrzutami.
- Wpisy w dzienniku prac (data, zadanie, czas, link).
- Pole „Autor” przy Twoich rozdziałach i znaleziskach.
