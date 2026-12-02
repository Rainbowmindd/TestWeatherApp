# Roadmapa audytu bezpieczeństwa – WeatherAppTest („Whatstheweather?”)

Plan pracy dla 2 osób (Osoba A, Osoba B). Wzorowany na przykładowym raporcie „Mydło i Powidło”, z rozszerzeniami.

## 0. Co audytujemy (mapa aplikacji – wynik wstępnego przeglądu kodu)

| Warstwa | Technologia | Kluczowe pliki |
|---|---|---|
| Backend REST | Spring Boot 3.5.3, Java 17, Spring Security, Spring Session | `backend/src/main/java/weather/forecast/app/**` |
| Baza | MongoDB 7 (users, search_logs, spring_session) | `backend/docker-compose.yml`, `application.properties` |
| Frontend | Next.js 15.3.4, React 19, proxy auth w route handlers | `frontend/src/app/**` |
| Zewnętrzne API | Open-Meteo (pogoda), Nominatim/OSM (reverse geocoding) | `backend/.../api/*` |
| CI/CD, deploy | GitHub Actions, Docker, Render | `.github/workflows/ci.yml`, `Dockerfile`, `render.yaml` |

Endpointy:

| Endpoint | Dostęp | Uwagi |
|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | publiczne | sesja w ciasteczku, CSRF wyłączony |
| `GET /v1/weather/today?lat&lon`, `GET /v1/weather/weekly-summary?lat&lon` | publiczne | zalogowanym zapisuje historię lokalizacji |
| `GET /v1/admin/stats?top=N` | ROLE_ADMIN | agregacja wyszukiwań |
| Next: `/api/auth/login|register|logout` | publiczne | przepisuje `Set-Cookie` z backendu |

## 1. Lista hipotez do sprawdzenia (kandydaci na znaleziska)

To są **hipotezy z przeglądu kodu** – każdą trzeba potwierdzić żądaniem + zrzutem ekranu, zanim trafi do raportu. Wagę ustalacie sami po teście.

| ID | Hipoteza | Gdzie | Top 10:2025 | Wstępna waga | Osoba |
|---|---|---|---|---|---|
| WA-01 | Domyślne hasło admina `admin123` w kodzie i properties; w `docker-compose` pusta zmienna `ADMIN_PASSWORD` może dać **puste hasło** admina | `DataSeeder.java:24`, `application.properties`, `docker-compose.yml` | A07 / A02 | Krytyczna | A |
| WA-02 | Session fixation – logowanie ręcznie ustawia `SecurityContext` w kontrolerze, z pominięciem zmiany ID sesji przez Spring Security | `AuthController.java` (`login`, `register`) | A07 | Wysoka | A |
| WA-03 | Brak limitu prób logowania / rejestracji (brute force, masowe zakładanie kont) | `AuthController.java` | A07 | Średnia | A |
| WA-04 | Enumeracja użytkowników – rejestracja mówi „nazwa zajęta” / „email zarejestrowany” | `AuthController.java:35-38` | A07 | Niska | A |
| WA-05 | Brak walidacji danych rejestracji (puste hasło, 1 znak, zły email, bardzo długie pola) – brak `@Valid` | `RegisterRequest.java` | A07 / A06 | Średnia | A |
| WA-06 | CSRF wyłączony przy sesji w ciasteczku (sprawdzić atrybut `SameSite` ciasteczka `SESSION` i czy da się wylogować/wywołać akcję z obcej strony) | `SecurityConfig.java:33` | A01 | Średnia/Niska | A |
| WA-07 | Kontrola dostępu admina: rola trzymana w `localStorage`, ochrona stron tylko po stronie klienta (`withAuth`) – sprawdzić, że backend zwraca 403 dla USER i 401 bez sesji; test na 2 kontach | `AuthContext.tsx`, `withAuth.tsx`, `SecurityConfig.java` | A01 | Do ustalenia (może być „brak podatności – kontrola OK”) | A |
| WA-08 | Ujawnianie szczegółów wyjątków: handler zwraca `"Internal server error: " + ex.getMessage()`, kontroler pogody przekazuje `e.getMessage()`; błędne logowanie → 500 zamiast 401 | `GlobalExceptionHandler.java`, `WeatherController.java` | **A10 Mishandling of Exceptional Conditions** | Niska | B |
| WA-09 | Brak walidacji parametrów: `lat/lon` spoza zakresu, `NaN`, `top` ujemny/ogromny → 500 lub obciążenie | `WeatherController.java`, `AdminController.java` | A10 / A06 | Niska | B |
| WA-10 | Nadużycie zewnętrznych API – każde żądanie zalogowanego woła Nominatim (limit 1 req/s), brak cache i rate limitu → ban IP serwera = niedostępność | `GeocodingApiClient.java`, `WeatherController.java` | A06 | Średnia | B |
| WA-11 | Dwie sprzeczne konfiguracje CORS (Security: tylko localhost; WebMvc: + domena Render) | `SecurityConfig.java`, `CorsConfig.java` | A02 | Niska | B |
| WA-12 | Ciasteczko sesji bez `Secure`; logout czyści `JSESSIONID`, a Spring Session używa `SESSION` → czy sesja w przeglądarce naprawdę znika | `application.properties`, `api/auth/logout/route.ts` | A02 / A07 | Niska | B |
| WA-13 | Brak nagłówków bezpieczeństwa we froncie (CSP, HSTS, X-Frame-Options) – pusty `next.config.ts` | `next.config.ts` | A02 | Niska | B |
| WA-14 | MongoDB wystawiony na `27017` bez uwierzytelniania; kontener backendu jako root, pełny JDK, Java 24 vs 17 w CI | `docker-compose.yml`, `backend/Dockerfile` | A02 | Średnia | B |
| WA-15 | Zależności ze znanymi CVE (szczególnie Next.js 15.3.4 – sprawdzić `npm audit`), brak skanowania w CI, akcje GitHub przypięte tagiem, nie SHA | `package.json`, `pom.xml`, `ci.yml` | A03 | Do ustalenia | B |
| WA-16 | Dane osobowe: historia dokładnych współrzędnych GPS użytkownika bez retencji; `console.log` lokalizacji w przeglądarce | `SearchLog.java`, `weather/page.tsx` | A04 / RODO | Średnia | A |
| WA-17 | Brak logowania zdarzeń bezpieczeństwa (nieudane logowania, odmowy 403) | cały backend | A09 | Informacyjna | A |
| WA-18 | Sekrety w historii gita (sprawdzić `gitleaks`), skompilowany `.class` w repo | repo | A08 / A02 | Informacyjna | B |

Podział: **A = 9 hipotez** (uwierzytelnianie, sesja, dostęp, dane osobowe), **B = 9 hipotez** (konfiguracja, błędy, infrastruktura, zależności, API zewnętrzne).

## 2. Co dodać ponad przykładowy raport (rozszerzenia = lepsza ocena)

1. **Model zagrożeń (threat model)** – diagram przepływu danych (przeglądarka → Next proxy → Spring → Mongo / Open-Meteo / Nominatim) z granicami zaufania + krótka analiza STRIDE. Przykład tego nie ma, a pokazuje, *skąd* wzięły się hipotezy.
2. **Kategoria A10:2025** (obsługa wyjątków) – nowa w 2025, w przykładzie nie występuje, u nas jest realna (WA-08, WA-09).
3. **Testy automatyczne obok ręcznych**: OWASP ZAP baseline scan, Semgrep/SpotBugs (SAST), OWASP Dependency-Check + `npm audit` (SCA), Trivy (obrazy Docker), gitleaks (sekrety). Z porównaniem: co znalazł skaner, a czego nie (logika – WA-02, WA-10).
4. **Poprawki i retest** – przykład kończy się na rekomendacji. My naprawiamy znaleziska (osobne PR-y) i dokładamy rozdział „Weryfikacja poprawek” ze statusem: naprawione / częściowo / zaakceptowane ryzyko.
5. **Testy regresji bezpieczeństwa** – kilka testów integracyjnych (MockMvc): USER dostaje 403 na `/v1/admin/stats`, brak sesji → 401, zmiana ID sesji po logowaniu, walidacja `lat/lon`. Obecnie projekt nie ma żadnych testów.
6. **Security w CI** – job w `ci.yml` uruchamiający `npm audit`, Dependency-Check i Semgrep na każdym PR.
7. **RODO** – lokalizacja GPS powiązana z kontem to dane osobowe: retencja, minimalizacja (zaokrąglanie współrzędnych), informacja dla użytkownika.
8. **Macierz ryzyka** (skutek × prawdopodobieństwo) w podsumowaniu – uzasadnia wagi słowne.
9. **Mapowanie na OWASP ASVS** (opcjonalnie, tylko poziom 1, tylko dla rozdziałów V2 Authentication i V3 Session) – pokazuje znajomość standardu bez pisania 300 stron.

## 3. Roadmapa krok po kroku

### Etap 1 – Przygotowanie (razem, ~1 dzień)

| Krok | Osoba A | Osoba B |
|---|---|---|
| 1.1 | Dokument zakresu i zasad (rozdz. 2 raportu): co testujemy, wyłączenia (np. produkcja Render, Open-Meteo/Nominatim jako usługi zewnętrzne – testujemy tylko to, jak my z nich korzystamy) | Uruchomienie środowiska lokalnego (docker compose + `npm run dev`), opis kroków w rozdz. 3.2 |
| 1.2 | Utworzenie kont testowych: `user_a`, `user_b` (USER), admin z własnym hasłem | Konfiguracja Burp Suite / ZAP jako proxy, sprawdzenie, że ruch przechodzi |
| 1.3 | Szablon znaleziska (6 pól jak w przykładzie) w repo | Tablica zadań (GitHub Issues/Projects) – jedno issue na hipotezę, przypisane do osoby |

### Etap 2 – Rozpoznanie i model zagrożeń (~2 dni)

| Krok | Osoba A | Osoba B |
|---|---|---|
| 2.1 | Mapa funkcji i ról: rejestracja, logowanie, sesja, panel admina, historia wyszukiwań | Mapa infrastruktury: kontenery, porty, zmienne środowiskowe, CI, deploy |
| 2.2 | Diagram przepływu danych (DFD) + granice zaufania | STRIDE dla każdego elementu DFD |
| 2.3 | Przegląd kodu: `security/*`, `user/*`, `historical/*`, `AuthContext`, `withAuth` | Przegląd kodu: `common/*`, `api/*`, `weather/*`, `admin/*`, `next.config`, Dockerfile, `ci.yml` |

### Etap 3 – Testy ręczne (~4 dni)

| Osoba A | Osoba B |
|---|---|
| WA-01 domyślne/puste hasło admina | WA-08 ujawnianie wyjątków |
| WA-02 session fixation (porównać ID sesji przed/po logowaniu) | WA-09 walidacja `lat/lon/top` |
| WA-03 limit prób logowania (test mechanizmu obrony, kilkanaście prób, nie słownik haseł) | WA-10 nadużycie Nominatim (bez obciążania – analiza kodu + 2–3 żądania) |
| WA-04 enumeracja kont | WA-11 CORS (żądanie z nagłówkiem `Origin` obcej domeny) |
| WA-05 walidacja rejestracji | WA-12 flagi ciasteczka i skuteczność wylogowania |
| WA-06 CSRF / SameSite | WA-13 nagłówki bezpieczeństwa |
| WA-07 kontrola dostępu na 2 kontach + manipulacja `localStorage` | WA-14 Mongo / Docker |
| WA-16 dane lokalizacji / RODO | WA-15 zależności |
| WA-17 logowanie zdarzeń | WA-18 sekrety w historii gita |

Każdy test = żądanie w Burp/curl + zrzut ekranu + zapis w issue. Hipoteza niepotwierdzona też trafia do raportu jako „sprawdzono – brak podatności” (to pokazuje rzetelność).

### Etap 4 – Testy automatyczne (~1 dzień)

| Osoba A | Osoba B |
|---|---|
| OWASP ZAP baseline + ręczna weryfikacja alertów (odrzucenie fałszywych alarmów) | `npm audit`, OWASP Dependency-Check, Trivy, gitleaks |
| Semgrep (reguły Java + TypeScript) | Porównanie: skaner vs testy ręczne (tabela) |

### Etap 5 – Poprawki i retest (~3 dni)

Zasada **krzyżowa**: każdy naprawia swoje znaleziska, a **retest robi druga osoba** (i robi code review PR-a). To najlepszy dowód równej pracy.

| Osoba A naprawia | Osoba B naprawia |
|---|---|
| Wymuszenie `ADMIN_PASSWORD` (start bez niego = błąd) | Bezpieczny `GlobalExceptionHandler` (ogólny komunikat, log po stronie serwera, 401 dla złych danych) |
| Zmiana ID sesji przy logowaniu (`SessionAuthenticationStrategy` / `request.changeSessionId()`) | `@Validated` + `@DecimalMin/@DecimalMax` dla `lat/lon`, limit `top` |
| Rate limiting logowania (np. Bucket4j) | Cache odpowiedzi Nominatim + limit żądań |
| `@Valid` + reguły hasła/emaila w `RegisterRequest` | Jedna konfiguracja CORS, flagi `Secure`/`SameSite` ciasteczka, poprawny logout |
| Ogólny komunikat przy rejestracji | Nagłówki w `next.config.ts` (`headers()`) |
| Zaokrąglanie współrzędnych + retencja logów, usunięcie `console.log` | Mongo z uwierzytelnianiem, bez publicznego portu; Dockerfile multi-stage, JRE, non-root |
| Logowanie zdarzeń bezpieczeństwa | Aktualizacja zależności + job security w CI |
| Testy MockMvc: dostęp admina, sesja, walidacja rejestracji | Testy MockMvc: walidacja parametrów, obsługa błędów |
| **Retest poprawek Osoby B** | **Retest poprawek Osoby A** |

### Etap 6 – Raport (~2 dni)

| Rozdział raportu | Osoba |
|---|---|
| 1. Podsumowanie dla zarządu + macierz ryzyka | A |
| 2. Zakres, zasady, wyłączenia | A |
| 3. Przebieg audytu, środowisko, czego nie sprawdzono | B |
| 4. Narzędzia | B |
| 5. Model zagrożeń (DFD + STRIDE) – **nowy** | A (DFD) + B (STRIDE) |
| 6. Tabela znalezisk | B |
| 7. Znaleziska – każdy opisuje swoje | A i B |
| 8. Wyniki skanerów vs testy ręczne – **nowy** | B |
| 9. Weryfikacja poprawek (retest) – **nowy** | każdy opisuje retest cudzych |
| 10. Załączniki (żądania, payloady – osobno, zaszyfrowane) | każdy swoje |
| Korekta całości | krzyżowo |

## 4. Jak udokumentować równy podział pracy

- **Git**: każdy commituje ze swojego konta, osobne gałęzie (`audit/WA-02-session-fixation`), PR-y z review drugiej osoby. Historia commitów sama pokazuje udział.
- **Issues**: jedno issue na hipotezę, przypisane do osoby, z zrzutami ekranu i linkiem do PR-a.
- **Dziennik prac** (tabela w raporcie lub osobny plik):

| Data | Osoba | Zadanie | Czas | Link |
|---|---|---|---|---|
| … | A | WA-02 test session fixation | 2 h | issue #… |

- **Strona tytułowa raportu**: przy każdym znalezisku i rozdziale pole „Autor”.

## 5. Zasady bezpieczeństwa testów

- Testujemy wyłącznie lokalną instancję (`localhost`). Wdrożenie na Render tylko za zgodą właściciela i bez testów obciążeniowych.
- Nie testujemy Open-Meteo ani Nominatim – to cudze usługi. Sprawdzamy tylko nasz sposób korzystania z nich (kod + pojedyncze żądania).
- Brute force = test mechanizmu blokady (kilkanaście prób), nie łamanie haseł.
- Pełne payloady tylko w załącznikach, raport traktowany jako poufny.
