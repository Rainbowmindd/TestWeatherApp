# Roadmapa audytu – Osoba B

**Obszar:** konfiguracja, obsługa błędów, walidacja parametrów, zewnętrzne API, infrastruktura (Docker, Mongo), zależności, CI.
**Hipotezy:** WA-08, WA-09, WA-10, WA-11, WA-12, WA-13, WA-14, WA-15, WA-18 (9 sztuk).
**Retestujesz:** poprawki Osoby A (WA-01 do WA-07, WA-16, WA-17).

Pełny kontekst i tabela wszystkich hipotez: [AUDIT_ROADMAP.md](AUDIT_ROADMAP.md).

Zasada dla każdego testu: żądanie w Burp lub curl, zrzut ekranu, wpis w issue. Hipoteza, której nie udało się potwierdzić, też trafia do raportu jako „sprawdzono, brak podatności”. Testujesz tylko `localhost`. Nie obciążasz Open-Meteo ani Nominatim.

---

## Etap 1. Przygotowanie (~1 dzień)

- [ ] Uruchom środowisko lokalnie i zapisz kroki do rozdziału 3.2 raportu:
  ```bash
  cd backend && ADMIN_PASSWORD=<własne> docker compose up -d --build
  cd frontend && npm ci && NEXT_PUBLIC_API_URL=http://localhost:8080/v1/weather NEXT_PUBLIC_SPRING_URL=http://localhost:8080 npm run dev
  ```
- [ ] Skonfiguruj Burp Suite (lub ZAP) jako proxy dla przeglądarki i sprawdź, że widać ruch do `:3000` i `:8080`.
- [ ] Utwórz tablicę zadań (GitHub Issues/Projects): jedno issue na każdą hipotezę WA-01 … WA-18, przypisane do właściwej osoby, z etykietą kategorii OWASP.

## Etap 2. Rozpoznanie i model zagrożeń (~2 dni)

- [ ] Mapa infrastruktury: kontenery, porty (`8080`, `27017`, `3000`), zmienne środowiskowe, obrazy bazowe, deploy na Render, workflow CI.
- [ ] STRIDE dla każdego elementu diagramu DFD Osoby A (Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation of privilege). Tabela: element → zagrożenie → hipoteza WA-xx.
- [ ] Przegląd kodu:
  - `backend/.../common/*` (GlobalExceptionHandler, CorsConfig, AppConfig)
  - `backend/.../api/*` (GeocodingApiClient, WeatherApiClient)
  - `backend/.../weather/*`, `backend/.../admin/*`
  - `application.properties`, `backend/Dockerfile`, `docker-compose.yml`
  - `frontend/next.config.ts`, `frontend/Dockerfile`, `render.yaml`, `.github/workflows/ci.yml`

## Etap 3. Testy ręczne (~4 dni)

| ID | Co sprawdzić | Jak | Dowód |
|---|---|---|---|
| WA-08 | Ujawnianie treści wyjątków | Wywołaj błąd: złe hasło przy logowaniu (500 zamiast 401?), brakujący parametr, `lat=abc`. Sprawdź, czy treść błędu zdradza klasy, biblioteki lub URL-e wewnętrzne. | odpowiedź z treścią wyjątku |
| WA-09 | Brak walidacji parametrów | `lat/lon` spoza zakresu (np. 999), `NaN`, `Infinity`. `top` ujemny, zero i bardzo duży na `/v1/admin/stats` (sesja admina). | odpowiedzi 500 lub dane bez sensu |
| WA-10 | Nadużycie Nominatim | Analiza kodu: każde zapytanie zalogowanego = 1 wywołanie Nominatim, bez cache i limitu. Pokaż to 2–3 żądaniami i logiem. **Nie** rób testu obciążeniowego, to cudza usługa. Opisz politykę Nominatim (1 req/s) i skutek: blokada IP serwera. | log wywołań, fragment kodu |
| WA-11 | Sprzeczny CORS | Żądania z nagłówkiem `Origin: https://evil.example`, `Origin: http://localhost:3000` i domeną Render na `/v1/weather/today` i `/auth/me`. Porównaj nagłówki `Access-Control-Allow-*`. | nagłówki odpowiedzi |
| WA-12 | Ciasteczko i wylogowanie | Atrybuty ciasteczka `SESSION` (`Secure`, `HttpOnly`, `SameSite`). Po wylogowaniu przez UI wyślij stare ciasteczko na `/auth/me`: czy sesja naprawdę jest unieważniona? Logout czyści `JSESSIONID`, a nie `SESSION`. | zrzut DevTools, odpowiedź `/auth/me` |
| WA-13 | Nagłówki bezpieczeństwa | `curl -I` na front i backend. Sprawdź CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`. | lista nagłówków |
| WA-14 | Mongo i Docker | Połącz się `mongosh mongodb://localhost:27017` bez hasła i wylistuj kolekcje (tylko odczyt). Sprawdź, czy kontener backendu działa jako root (`docker compose exec app id`), oraz obraz JDK vs JRE i wersję Javy w Dockerfile vs CI. | wynik `show collections`, `id` |
| WA-15 | Zależności | `npm audit` we froncie (szczególnie `next@15.3.4`), OWASP Dependency-Check dla `pom.xml`. Dla każdego CVE ustal, czy podatna funkcja jest używana; od tego zależy waga. Sprawdź, że akcje w `ci.yml` są przypięte tagiem, nie SHA. | wynik skanera z oceną kontekstu |
| WA-18 | Sekrety w historii gita | `gitleaks detect` na całym repo, z historią. Sprawdź skompilowany plik `.class` śledzony w repo. | wynik gitleaks |

## Etap 4. Testy automatyczne (~1 dzień)

- [ ] `npm audit` (frontend) i OWASP Dependency-Check (backend), wyniki w załączniku.
- [ ] Trivy na obu obrazach Docker (`trivy image …`).
- [ ] gitleaks (zrobione w WA-18).
- [ ] Tabela porównawcza (rozdz. 8 raportu): co znalazł skaner (Twoje wyniki plus ZAP i Semgrep od Osoby A), co znaleźliśmy ręcznie, czego skaner nie wykrył i dlaczego (np. session fixation, nadużycie Nominatim).

## Etap 5. Poprawki (~3 dni)

Każda poprawka na osobnej gałęzi (`audit/WA-xx-nazwa`) i w osobnym PR. Review i retest robi Osoba A.

- [ ] **WA-08:** `GlobalExceptionHandler` zwraca ogólny komunikat i loguje szczegóły po stronie serwera. Obsłużyć `BadCredentialsException` → 401. Usunąć `e.getMessage()` z `WeatherController`.
- [ ] **WA-09:** `@Validated` na kontrolerach, `@DecimalMin/@DecimalMax` dla `lat` (−90…90) i `lon` (−180…180), `top` w zakresie np. 1…50.
- [ ] **WA-10:** cache nazw miast (np. `@Cacheable` po zaokrąglonych współrzędnych) i limit żądań do endpointów pogody.
- [ ] **WA-11:** jedna konfiguracja CORS w `SecurityConfig`, lista domen z właściwości aplikacji. Usunąć `CorsConfig`.
- [ ] **WA-12:** `Secure` i `SameSite` dla ciasteczka sesji. Logout czyści właściwe ciasteczko (`SESSION`).
- [ ] **WA-13:** nagłówki w `next.config.ts` przez `headers()`: CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`.
- [ ] **WA-14:** Mongo z użytkownikiem i hasłem, port nie wystawiony na zewnątrz. Dockerfile backendu multi-stage, obraz JRE, użytkownik non-root, ta sama wersja Javy co w CI.
- [ ] **WA-15:** aktualizacja podatnych zależności. Nowy job `security` w `ci.yml` (`npm audit --audit-level=high`, Dependency-Check, Semgrep). Akcje przypięte do SHA.
- [ ] **WA-18:** usunąć `.class` z repo; jeśli gitleaks coś znajdzie – rotacja sekretu i opis w raporcie.
- [ ] Testy MockMvc: niepoprawne `lat/lon/top` → 400, błąd wewnętrzny nie ujawnia treści wyjątku, złe hasło → 401.

## Etap 5b. Retest poprawek Osoby A

- [ ] Code review każdego PR-a Osoby A.
- [ ] Powtórz scenariusz każdego jej znaleziska na poprawionej wersji. Dla każdego zapisz status: naprawione / częściowo / ryzyko zaakceptowane, ze zrzutem ekranu.

## Etap 6. Raport (~2 dni)

- [ ] Rozdz. 3: przebieg audytu, uruchomienie środowiska, czego nie udało się sprawdzić.
- [ ] Rozdz. 4: narzędzia.
- [ ] Rozdz. 5: tabela STRIDE (diagram DFD robi Osoba A).
- [ ] Rozdz. 6: tabela wszystkich znalezisk, posortowana od najgroźniejszego. Liczby muszą się zgadzać z podsumowaniem Osoby A.
- [ ] Rozdz. 7: opisy Twoich 9 znalezisk w formacie z szablonu.
- [ ] Rozdz. 8: wyniki skanerów vs testy ręczne.
- [ ] Rozdz. 9: retest poprawek Osoby A.
- [ ] Załączniki: dokładne żądania i pełne wyniki skanerów.
- [ ] Korekta rozdziałów Osoby A (1, 2, 5-DFD).

## Dowody Twojej pracy

- Commity z własnego konta, gałęzie `audit/WA-08-…` itd.
- Issues WA-08 … WA-15, WA-18 przypisane do Ciebie, ze zrzutami.
- Wpisy w dzienniku prac (data, zadanie, czas, link).
- Pole „Autor” przy Twoich rozdziałach i znaleziskach.
