# Raport z audytu bezpieczeństwa – WeatherAppTest („Whatstheweather?”)

| | |
|---|---|
| Przedmiot audytu | Aplikacja webowa: Next.js, Spring Boot, MongoDB |
| Zakres | Hipotezy Osoby B: WA-08–WA-15 oraz WA-18 |
| Klasyfikacja | OWASP Top 10:2025 |
| Wersja raportu | 1.1 |
| Data przeglądu | 02.12.2026 (przegląd statyczny i późniejsza weryfikacja lokalna) |
| Autor | Osoba B |
| Poufność | Poufne. W raporcie celowo zredagowano wartość hasła widoczną w repozytorium. |

> **Uwaga o zakresie dowodów.** Po statycznym przeglądzie uruchomiono frontend i backend lokalnie oraz wykonano testy HTTP ograniczone do localhost. MongoDB działało w odizolowanym kontenerze bez wolumenu i z portem przypiętym wyłącznie do `127.0.0.1`. Adresy Open-Meteo i Nominatim nadpisano lokalnym stubem; nie wysłano żądań do tych usług ani do wdrożenia produkcyjnego. Wyniki testów poniżej odzwierciedlają weryfikację wykonaną 02.12.2026, a nie testy przeprowadzone przed pierwszą wersją raportu.

## 1. Podsumowanie

Przegląd objął dziewięć hipotez przypisanych Osobie B. Potwierdzono siedem znalezisk lub istotnych luk hardeningowych:

1. Zależność Next.js w wersji `15.3.4` mieści się w zakresach wielu aktualnych advisories; `npm audit` oznaczył ją jako krytyczną. Aplikacja korzysta z App Routera. (WA-15)
2. Docker Compose publikuje MongoDB na porcie hosta `27017`, bez konfiguracji uwierzytelniania. Każdy, kto może połączyć się z tym portem, może próbować uzyskać dostęp do bazy. (WA-14)
3. Hasło administratora znajduje się w śledzonym pliku `backend/.env` i w konfiguracji źródłowej; wartość została pominięta w raporcie. To częściowo pokrywa się z hipotezą WA-01 Osoby A. (WA-18)
4. Błędne logowanie zwraca HTTP 500 z komunikatem `Bad credentials`; przy błędach Mongo odpowiedź ujawnia także szczegóły wyjątku. (WA-08)
5. Parametry `top=0` i `top=-1` powodują HTTP 500 zamiast kontrolowanego błędu 4xx; wartości spoza zakresu geograficznego są przyjmowane i zawijane do innego zakresu. (WA-09)
6. Każde żądanie pogody zalogowanego użytkownika wywołało lokalny stub geocodingu; testy potwierdziły brak cache/limitu w tym przepływie, bez kontaktu z Nominatim. (WA-10)
7. Odpowiedź lokalnego frontendu nie zawierała CSP, X-Frame-Options, X-Content-Type-Options ani Referrer-Policy. (WA-13)

`npm audit` zgłosił 16 podatnych wpisów pakietów: 3 krytyczne, 10 wysokich, 2 umiarkowane i 1 niskie. Audyt produkcyjnego drzewa (`--omit=dev`) zgłosił 5 wpisów: 1 krytyczny i 4 wysokie. Te liczby to podsumowanie pakietów wg npm, a nie liczba unikalnych CVE. Nie wszystkie advisory dla zależności pośrednich zostały osobno ocenione pod kątem osiągalności.

WA-11 potwierdziło niespójność CORS, która blokuje skonfigurowaną domenę Render; nie daje ona obcej domenie dostępu. WA-12 potwierdziło, że przeglądarka zachowuje stare ciasteczko `SESSION`, ale backend unieważnia sesję i odrzuca jego ponowne użycie. Nie potwierdzono więc obejścia uwierzytelniania. W WA-13 oceniono wyłącznie lokalne odpowiedzi HTTP; nie można przenosić wyniku na produkcyjny reverse proxy/TLS. Dodatkowe obserwacje konfiguracyjne przy WA-14 nie są wliczane jako osobne znaleziska.

| Waga | Liczba potwierdzonych znalezisk |
|---|---:|
| Krytyczna | 1 |
| Wysoka | 2 |
| Średnia | 2 |
| Niska | 2 |

WA-18 dotyczy poświadczenia administratora i pokrywa się przyczynowo z WA-01 Osoby A. W raporcie Osoby B jest udokumentowane jako dowód przechowywania sekretu w repozytorium, ale w raporcie zbiorczym nie należy liczyć tego samego problemu dwukrotnie.

## 2. Zakres, zasady i wyłączenia

### 2.1. Przedmiot audytu

Przejrzano lokalne repozytorium testowe, w szczególności:

- backend: obsługa wyjątków, kontroler pogody, geocoding, walidacja parametrów, CORS, konfiguracja MongoDB i Docker;
- frontend: konfiguracja Next.js, endpoint wylogowania i zależności npm;
- pliki konfiguracyjne i śledzone pliki repozytorium dotyczące sekretów oraz CI.

Audyt obejmował WA-08, WA-09, WA-10, WA-11, WA-12, WA-13, WA-14, WA-15 i WA-18 z `AUDIT_ROADMAP_OSOBA_B.md`.

### 2.2. Rodzaj audytu i dostęp

Był to statyczny przegląd kodu i konfiguracji, SCA frontendu oraz ograniczone testy runtime lokalnych instancji. Nie testowano wdrożenia Render ani żadnego środowiska produkcyjnego.

### 2.3. Zasady bezpieczeństwa testów

- Nie wykonywano żądań do Nominatim ani Open-Meteo.
- Nie uruchamiano komend enumerujących dane MongoDB.
- Nie uruchamiano testów obciążeniowych, brute force ani skanerów przeciwko działającej aplikacji.
- Wartość poświadczenia administratora z `backend/.env` nie jest publikowana.
- Nie wprowadzano zmian w kodzie, testach ani konfiguracji aplikacji.

### 2.4. Ograniczenia

- Nie potwierdzono dostępności MongoDB z innych hostów ani zachowania reverse proxy na produkcji.
- Nie wykonano testów Burp Suite/ZAP ani testów TLS; wykonano zrzuty ekranu lokalnej strony i odpowiedzi, dołączone do tej rozmowy.
- `gitleaks`, Trivy i OWASP Dependency-Check nie były dostępne w środowisku; pełnego skanu historii sekretów, obrazów kontenerów ani zależności Java nie wykonano.
- `npm audit` korzysta z dynamicznego źródła advisory. Wynik należy rozumieć jako stan z dnia audytu i może się zmieniać.

## 3. Przebieg audytu

### 3.1. Klasyfikacja i ocena wagi

Kategorie sprawdzono względem oficjalnego [OWASP Top 10:2025](https://owasp.org/Top10/2025/). Lista kategorii użyta w raporcie:

| Kategoria | Oficjalna nazwa |
|---|---|
| A01:2025 | Broken Access Control |
| A02:2025 | Security Misconfiguration |
| A03:2025 | Software Supply Chain Failures |
| A04:2025 | Cryptographic Failures |
| A05:2025 | Injection |
| A06:2025 | Insecure Design |
| A07:2025 | Authentication Failures |
| A08:2025 | Software or Data Integrity Failures |
| A09:2025 | Security Logging and Alerting Failures |
| A10:2025 | Mishandling of Exceptional Conditions |

Waga jest oceną audytora w kontekście aplikacji. Dla alertów SCA podano również poziom nadany przez npm. Poziom ze skanera nie zastępuje analizy osiągalności i warunków wykorzystania.

### 3.2. Kroki wykonane

1. Odczytano pełną roadmapę i wycinek Osoby B, aby ustalić przypisane hipotezy oraz granice testowania.
2. Zweryfikowano źródłowe przepływy WA-08–WA-14, w tym obsługę wyjątków, budowę zapytań do geocodingu, walidację, konfiguracje CORS, wylogowanie i publikację portu MongoDB.
3. Sprawdzono pliki śledzone przez Git pod kątem `backend/.env`, plików `.class` i workflow CI. Wartość poświadczenia została zredagowana; sprawdzono jedynie nazwę zmiennej i fakt śledzenia pliku.
4. W katalogu `frontend` uruchomiono `npm.cmd audit --json` oraz `npm.cmd audit --omit=dev --json`. Oba polecenia zakończyły się kodem 1, ponieważ wykryły advisory; ich podsumowania i pakiety zostały odczytane.
5. Porównano użyte nazwy i przypisania OWASP z oficjalną listą Top 10:2025 oraz opisami odpowiednich kategorii.
6. Zbudowano backend poleceniem `backend/mvnw.cmd -q -DskipTests package` i uruchomiono frontend Next dev na localhost. Testowy backend działał z Java 17 i łączył się z MongoDB 7 uruchomionym w kontenerze tymczasowym; port Mongo był przypięty do `127.0.0.1`.
7. Nadpisano URL-e pogodowe i geocodingu lokalnym stubem na `127.0.0.1:18080`. Zweryfikowano liczbę wywołań stubu dla dwóch żądań z sesją i jednego bez sesji; nie wykonano połączeń do Open-Meteo ani Nominatim.
8. Wysłano lokalne żądania do logowania, panelu statystyk, endpointu pogody (tylko wartości błędne lub obsługiwane przez stub), preflight CORS oraz rejestracji/wylogowania konta tymczasowego. Zapisano statusy i zredagowano identyfikatory ciasteczek.
9. Sprawdzono odpowiedź frontendowego `GET /login` i wykonano zrzuty ekranu lokalnej strony oraz podsumowania odpowiedzi HTTP.

### 3.3. Czego nie udało się sprawdzić

- Czy port MongoDB z konfiguracji Compose jest osiągalny z innych hostów w sieci.
- Czy produkcyjny frontend/reverse proxy dodaje nagłówki lub przekazuje TLS w sposób zgodny z konfiguracją lokalną.
- Czy limity upstream Nominatim zostałyby faktycznie przekroczone lub skutkowały blokadą; użyto wyłącznie stubu lokalnego.
- Wynik skanowania Maven/Java Dependency-Check, Trivy, gitleaks oraz ZAP.

## 4. Narzędzia

| Narzędzie | Zastosowanie |
|---|---|
| Przegląd kodu i konfiguracji | Ustalenie przepływów i dowodów w źródłach |
| Git (`git ls-files`, `git log`) | Weryfikacja śledzonych plików, `.env`, `.class` i workflow |
| `npm.cmd audit --json` | SCA pełnego drzewa zależności frontend |
| `npm.cmd audit --omit=dev --json` | SCA produkcyjnego drzewa zależności frontend |
| Oficjalna dokumentacja OWASP Top 10:2025 | Weryfikacja nazw i mapowania kategorii |
| Docker + MongoDB 7 | Izolowana lokalna baza bez uwierzytelniania; tylko port loopback |
| Mock HTTP server Node.js | Odpowiedzi zastępcze dla Open-Meteo i Nominatim, wyłącznie localhost |
| Next.js dev + Spring Boot uruchomione lokalnie | Testy odpowiedzi HTTP i zachowania sesji |

Nie użyto Burp Suite, ZAP, Trivy, gitleaks ani OWASP Dependency-Check.

## 5. Tabela potwierdzonych znalezisk

| ID | Znalezisko | Waga | Kategoria OWASP Top 10:2025 |
|---|---|---|---|
| WA-15 | Podatne wersje zależności frontend, w tym Next.js | Krytyczna | A03 Software Supply Chain Failures |
| WA-14 | MongoDB publikowane na porcie hosta bez uwierzytelniania | Wysoka | A02 Security Misconfiguration |
| WA-18 | Poświadczenie administratora w śledzonym pliku repozytorium | Wysoka | A07 Authentication Failures; wtórnie A02 Security Misconfiguration |
| WA-08 | Treść wyjątku może być zwracana klientowi | Średnia | A10 Mishandling of Exceptional Conditions |
| WA-10 | Brak ograniczeń wywołań reverse geocoding dla zalogowanych użytkowników | Średnia | A06 Insecure Design |
| WA-09 | Brak ograniczeń zakresu parametrów; `top=0`/ujemny zwraca szczegółowy 500 | Niska | A10 Mishandling of Exceptional Conditions; wtórnie A06 Insecure Design |
| WA-13 | Brak podstawowych nagłówków bezpieczeństwa w lokalnej odpowiedzi frontendu | Niska | A02 Security Misconfiguration |

## 6. Jak czytać wyniki

WA-08, WA-09, WA-10, WA-14, WA-15, WA-18 i lokalny wynik WA-13 mają bezpośrednie dowody. Testy WA-10 używały stubu, a nie prawdziwych usług zewnętrznych. MongoDB testowano tylko na loopback.

WA-11 i WA-12 są osobno opisane jako ustalenia testów, które nie wykazały nieautoryzowanego dostępu. Wyniki nie uzasadniają raportowania ich jako obejścia CORS lub obejścia wylogowania.

## 7. Wyniki audytu

### WA-15. Podatne wersje zależności frontend (waga krytyczna)

- **Waga:** krytyczna według podsumowania npm dla `next`; ocena ryzyka dla środowiska pozostaje zależna od warunków wdrożenia.
- **Kategoria:** A03 Software Supply Chain Failures. Mapowanie prawidłowe: kategoria obejmuje podatne komponenty zewnętrzne.
- **Lokalizacja:** `frontend/package.json:15, 29`; `frontend/package-lock.json:4858-4861` (Next.js `15.3.4`).
- **Konfiguracja zależności:**
  ```json
  {
    "next": "15.3.4",
    "eslint-config-next": "15.3.4"
  }
  ```
- **Dowód:** `npm audit` zgłosił 16 wpisów podatnych pakietów w pełnym drzewie (3 krytyczne, 10 wysokich, 2 umiarkowane, 1 niski). W drzewie produkcyjnym zgłosił 5 (1 krytyczny, 4 wysokie). Pakiet `next` jest bezpośrednią zależnością produkcyjną oznaczoną jako krytyczna. Audyt wymienia m.in. advisory dotyczące RCE w React Flight Protocol (`GHSA-9qr9-h5gf-34mp`; zakres obejmuje wersje Next `>=15.3.0-canary.0 <15.3.6`). Zablokowana wersja `15.3.4` mieści się w tym zakresie. Projekt używa struktury App Router (`frontend/src/app`).
- **Wyciąg z wyniku SCA:**
  ```text
  Full tree: 16 affected package entries (critical 3, high 10, moderate 2, low 1)
  Production tree: 5 affected package entries (critical 1, high 4)
  next: critical; locked version 15.3.4; npm suggested fix 15.5.29
  ```
- **Scenariusz / wpływ:** publicznie dostępny serwer Next.js uruchamia framework z wersją mieszczącą się w zakresie co najmniej jednego krytycznego advisory. Możliwość wykorzystania konkretnego advisory zależy od warunków danego wdrożenia i nie była testowana. Pozostałe advisory dla zależności pośrednich wymagają osobnej oceny użycia i osiągalności.
- **Rekomendacja:** zaktualizować do wspieranej, poprawionej wersji Next i zależności, następnie zweryfikować kompatybilność oraz powtórzyć SCA. `npm audit` wskazał wersję naprawczą Next `15.5.29`; nie wdrożono jej ani nie sprawdzono kompatybilności.
- **Dowód runtime:** brak; nie wykonano testu eksploatacyjnego.

### WA-14. MongoDB publikowane bez uwierzytelniania (waga wysoka)

- **Waga:** wysoka, zależna od osiągalności portu z sieci.
- **Kategoria:** A02 Security Misconfiguration. Mapowanie prawidłowe: domyślna/niebezpieczna konfiguracja usługi i niepotrzebnie publikowany port.
- **Lokalizacja:** `backend/docker-compose.yml:7, 13-19`; `backend/src/main/resources/application.properties:5`.
- **Fragment konfiguracji:**
  ```yaml
  mongo:
    image: mongo:7
    command: ["--quiet"]
    ports:
      - "27017:27017"
  ```
  URI MongoDB używane przez backend nie zawiera danych uwierzytelniających.
- **Dowód:** Compose mapuje port `27017:27017`, uruchamia obraz `mongo:7` bez opcji `--auth` i przekazuje URI bez nazwy użytkownika ani hasła. Domyślne mapowanie portu Docker publikuje go na interfejsach hosta, o ile nie ograniczono go osobno. Nie sprawdzono jednak reguł zapory ani osiągalności z innego komputera.
- **Test lokalny:** uruchomiono osobny kontener MongoDB 7 zgodny z konfiguracją aplikacji, bez poświadczeń i bez wolumenu; weryfikacyjny klient połączył się przez `127.0.0.1` bez uwierzytelniania, a `authenticatedUsers` było puste. Kontener testowy był przypięty do loopback, więc test nie dowodził publicznej osiągalności.
- **Wynik weryfikacji:**
  ```text
  Mongo local connection: successful without credentials
  authenticatedUsers=[]
  ```
- **Scenariusz / wpływ:** host, który może połączyć się z opublikowanym portem, może próbować uzyskać nieautoryzowany dostęp do kolekcji aplikacji, w tym danych użytkowników, historii i sesji. Nie łączono się z bazą i nie wyświetlano danych.
- **Rekomendacja:** ograniczyć dostęp sieciowy do MongoDB, nie publikować portu na hoście bez potrzeby oraz wymagać uwierzytelniania.
- **Dodatkowe obserwacje, niewliczone jako osobne podatności:** `backend/Dockerfile:1` używa obrazu JDK 24, podczas gdy `backend/pom.xml` deklaruje Java 17; Dockerfile nie ustawia użytkownika non-root. Nie potwierdzono efektywnego użytkownika uruchomieniowego ani wpływu tych rozbieżności na działającą usługę.

### WA-18. Poświadczenie administratora w repozytorium (waga wysoka)

- **Waga:** wysoka w środowisku, które używa poświadczenia z repozytorium; użycia tego poświadczenia w produkcji nie sprawdzano.
- **Kategoria:** A07 Authentication Failures, ponieważ OWASP wymienia domyślne i zakodowane hasła; wtórnie A02 Security Misconfiguration. **A08 Software or Data Integrity Failures nie jest właściwym mapowaniem**: samo śledzenie hasła nie dowodzi naruszenia integralności kodu lub artefaktów.
- **Lokalizacja:** `backend/.env:1` (wartość zredagowana); `backend/src/main/resources/application.properties:12`; `backend/src/main/java/weather/forecast/app/common/DataSeeder.java:22-34`.
- **Zredagowany wyciąg z konfiguracji:**
  ```dotenv
  # backend/.env — wartość celowo ukryta
  ADMIN_PASSWORD=[REDACTED]
  ```
  Seeder pobiera tę zmienną przez `app.admin.password` i ustawia ją dla konta `admin`; szczegóły hasła nie są kopiowane.
- **Dowód:** `backend/.env` jest śledzony przez Git i występuje w historii. Zawiera wartość zmiennej `ADMIN_PASSWORD`; ta sama konfiguracja zasila hasło konta `admin` tworzonego przez seeder, a aplikacja ma również wartość domyślną w `application.properties`. Wartość hasła nie została skopiowana do raportu. `gitleaks` nie był dostępny, więc pełnego skanu historii innych sekretów nie wykonano.
- **Test lokalny i wpływ:** logowanie konta `admin` na odizolowanej instancji zwróciło `200`, używając wartości z lokalnego `backend/.env`; sama wartość nie została ujawniona w raporcie ani logach. Nie testowano poświadczenia na wdrożeniu Render ani w innym środowisku.
- **Rekomendacja:** unieważnić/zmienić ujawnione poświadczenie, przenieść sekrety poza Git i sprawdzić historię repozytorium lokalnym skanerem sekretów. Usunięcie pliku z bieżącej wersji nie usuwa go z historii.
- **Uwaga o podziale pracy:** ten sam domyślny sekret wiąże się z WA-01 Osoby A. W zestawieniu wspólnym należy połączyć dowody i nie liczyć tej samej przyczyny dwukrotnie.

### WA-08. Zwracanie treści wyjątków klientowi (waga średnia)

- **Waga:** średnia. Treść zależy od wyjątku i może ujawniać szczegóły implementacji albo błędy dalszych usług; nie wykazano ujawnienia konkretnych danych w odpowiedzi runtime.
- **Kategoria:** A10 Mishandling of Exceptional Conditions. Mapowanie prawidłowe; oficjalna kategoria obejmuje nieprawidłową obsługę błędów i wrażliwe komunikaty błędów (m.in. CWE-209). Nie klasyfikowano tego jako A02, ponieważ głównym mechanizmem jest obsługa wyjątków.
- **Lokalizacja:** `backend/src/main/java/weather/forecast/app/common/GlobalExceptionHandler.java:14-18, 32-35`; `backend/src/main/java/weather/forecast/app/weather/WeatherController.java:41-42, 57-58`.
- **Podatny fragment:**
  ```java
  @ExceptionHandler(Exception.class)
  public ResponseEntity<String> handleOtherErrors(Exception ex) {
      return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
              .body("Internal server error: " + ex.getMessage());
  }
  ```
- **Dowód:** handler `ResponseStatusException` zwraca `ex.getReason()`, handler ogólny zwraca `"Internal server error: " + ex.getMessage()`, a kontroler pogody opakowuje przechwycony wyjątek, przekazując `e.getMessage()` jako reason.
- **Test lokalny:** błędne poświadczenie testowe na `POST /auth/login` zwróciło `500` i `Internal server error: Bad credentials`. Test `top=0` z WA-09 zwrócił `500` z komunikatem MongoDB, kodem błędu i adresem lokalnego serwera. Nie użyto prawdziwych haseł użytkowników ani usług zewnętrznych.
- **Zapis odpowiedzi:**
  ```http
  POST /auth/login
  HTTP/1.1 500
  Internal server error: Bad credentials
  ```
- **Zrzut ekranu:** [odpowiedź bad-login i lokalnego żądania pogody](./audit-evidence/WA08-http-responses.png). Żądanie pogody w zrzucie wykonano z frontendu localhost; testy z ustawionymi nagłówkami `Origin` opisano niżej.
- **Scenariusz / wpływ:** błędne logowanie jest klasyfikowane jako błąd serwera zamiast kontrolowanej odpowiedzi uwierzytelniania; inne wyjątki mogą ujawniać szczegóły implementacji i upstreamu.
- **Rekomendacja:** zwracać klientowi ogólny komunikat, a szczegóły wyjątku rejestrować po stronie serwera bez ujawniania sekretów.

### WA-10. Nielimitowane wywołania reverse geocoding (waga średnia)

- **Waga:** średnia. Możliwy skutek to wykorzystanie limitu zewnętrznego API lub ograniczenie dostępności integracji; faktycznej blokady ani naruszenia limitu nie testowano.
- **Kategoria:** A06 Insecure Design. Mapowanie prawidłowe: brak limitowania zachowania, które może nieproporcjonalnie zużywać ograniczony zasób zewnętrzny, jest problemem projektu/odporności.
- **Lokalizacja:** `backend/src/main/java/weather/forecast/app/weather/WeatherController.java:35-36, 52-53`; `backend/src/main/java/weather/forecast/app/api/GeocodingApiClient.java:23-38`.
- **Podatny przepływ:**
  ```java
  if (authentication != null && authentication.getPrincipal() instanceof User user) {
      searchLogFacade.log(user, geographyApiFacade.getCityName(lat, lon), lat, lon);
  }
  ```
- **Dowód:** obie ścieżki pogody wywołują `geographyApiFacade.getCityName()` dla zalogowanego użytkownika. Klient buduje żądanie HTTP do skonfigurowanego endpointu geocodingu. W przejrzanym przepływie nie znaleziono cache ani limitu wywołań.
- **Test lokalny z mockiem:** po nadpisaniu obu URL-i API na stub localhost dwa uwierzytelnione żądania pogody dały po jednym wywołaniu `/forecast` i `/reverse`; jedno nieuwierzytelnione żądanie dało wywołanie `/forecast`, bez `/reverse`. Potwierdza to ścieżkę wywołań, nie zachowanie ani decyzje limitujące Nominatim.
- **Licznik lokalnego stubu:**
  ```text
  authenticated request 1: /forecast, /reverse
  authenticated request 2: /forecast, /reverse
  unauthenticated request: /forecast
  ```
- **Scenariusz / wpływ:** powtarzane żądania pogody z sesją użytkownika mogą powodować powtarzane wywołania z backendu do Nominatim. Mogłoby to wyczerpać dozwolony budżet żądań lub doprowadzić do ograniczenia ruchu z adresu serwera. Nie wysłano żadnych żądań do Nominatim.
- **Rekomendacja:** cache’ować wynik geocodingu oraz ograniczyć częstotliwość żądań, z uwzględnieniem zasad używania Nominatim.
- **Bezpieczna weryfikacja:** test jednostkowy z mockiem `GeographyApiFacade`/`RestTemplate`, sprawdzający liczbę wywołań dla symulowanych żądań; bez ruchu do usługi zewnętrznej.

### WA-09. Brak ograniczeń parametrów `lat`, `lon` i `top` (waga niska)

- **Kategoria:** A10 Mishandling of Exceptional Conditions (główna), wtórnie A06 Insecure Design. A10 jest właściwa dla błędów wejściowych, które kończą się niekontrolowanym 500; brak domenowych ograniczeń może również wskazywać na wadliwy projekt walidacji.
- **Lokalizacja:** `backend/src/main/java/weather/forecast/app/weather/dto/CoordinatesDto.java:10-12`; `backend/src/main/java/weather/forecast/app/admin/AdminController.java:17-19`; `backend/src/main/java/weather/forecast/app/admin/AdminService.java:27-32`.
- **Fragmenty kodu:**
  ```java
  this.lat = ((lat + 90) % 180 + 180) % 180 - 90;
  this.lon = ((lon + 180) % 360 + 360) % 360 - 180;
  ```
  ```java
  public ResponseEntity<?> getStats(@RequestParam(defaultValue = "10") int top) {
      return ResponseEntity.ok(adminService.getStats(top));
  }
  ```
- **Dowód i test lokalny:** `lat=999&lon=999`, `lat=91&lon=181` oraz `lat=NaN&lon=Infinity` zwróciły `200` przez lokalny stub; kod zawija współrzędne modulo, a nie odrzuca ich. Na adminowym `/v1/admin/stats`, `top=0` i `top=-1` zwróciły `500`; `top=1000000` zwrócił `200`, a `top=abc` zwrócił `400`. Brakujący `lon` i tekstowe `lat` zwróciły `400`. Żądania pogody używały wyłącznie lokalnego stubu.
- **Wyciąg odpowiedzi:**
  ```text
  GET /v1/admin/stats?top=0  -> 500 (the limit must be positive)
  GET /v1/admin/stats?top=-1 -> 500 (invalid negative limit)
  GET /v1/admin/stats?top=1000000 -> 200
  GET /v1/admin/stats?top=abc -> 400
  GET /v1/weather/today?lat=999&lon=999 -> 200 (local stub)
  ```
- **Skutek i ograniczenia:** ujemne/zerowe `top` wywołuje wyjątek MongoDB, którego szczegóły trafiają do odpowiedzi (szczegół błędu opisano w WA-08). Endpoint statystyk jest ograniczony do administratora, co ogranicza możliwość wykorzystania. Nie wykazano przeciążenia bazy przez duże `top`; zapytanie `1000000` wykonano na pustej testowej kolekcji.
- **Rekomendacja:** walidować współrzędne na wejściu i odrzucać wartości poza zakresami geograficznymi; ograniczyć `top` do dodatniego, rozsądnego maksimum oraz zwracać 4xx dla niepoprawnych wartości.

### WA-11. Dwie konfiguracje CORS — Render jest blokowany, obca domena również

- **Obserwacja:** `SecurityConfig.java:36-43` dopuszcza `http://localhost:3000`; `CorsConfig.java:14-18` dodaje również domenę Render dla `/v1/**` i deklaruje tylko metodę `GET`.
- **Konfiguracje:**
  ```java
  // Spring Security CORS
  config.setAllowedOrigins(List.of("http://localhost:3000"));
  ```
  ```java
  // Spring MVC CORS
  .allowedOrigins("http://localhost:3000", "https://whatstheweather-yg8k.onrender.com")
  ```
- **Test lokalny:** `OPTIONS /v1/weather/today` z `Origin: http://localhost:3000` zwróciło `200`, `Access-Control-Allow-Origin: http://localhost:3000` i `Access-Control-Allow-Credentials: true`. Origin domeny Render oraz `https://evil.example` zwróciły `403` bez nagłówka `Access-Control-Allow-Origin`.
- **Macierz preflight:**
  ```text
  Origin localhost: 200, ACAO=http://localhost:3000, credentials=true
  Origin Render:    403, ACAO absent
  Origin evil:      403, ACAO absent
  ```
- **Wynik i kategoria:** A02 Security Misconfiguration. Efektywna konfiguracja blokuje domenę Render mimo wpisu w `CorsConfig`; obca domena również jest blokowana. Nie potwierdzono obejścia CORS ani ujawnienia danych, więc nie klasyfikujemy tego jako podatności dającej nieautoryzowany dostęp. Jest to potwierdzona niespójność wdrożeniowa, która może uniemożliwić bezpośrednie wywołania API z frontendu Render.
- **Uwaga do zrzutu WA-08:** `allowOrigin: null` oznacza, że kod przeglądarkowy nie może odczytać tego nagłówka przez Fetch API, a nie że odpowiedź serwera go nie zawiera. Wartości preflight `Access-Control-Allow-*` z bezpośredniego testu HTTP podano powyżej.

### WA-12. Wylogowanie usuwa niewłaściwe ciasteczko, ale unieważnia sesję

- **Obserwacja:** frontend przekazuje ciasteczko do backendu (`logout/route.ts:5-11`), ale sam czyści `JSESSIONID` (`:13-18`). Spring Session jest skonfigurowane w `application.properties:7-10`; nie skonfigurowano tam jawnej nazwy ciasteczka. Proxy nie przekazuje nagłówków odpowiedzi backendu.
- **Fragment endpointu wylogowania:**
  ```typescript
  response.headers.set(
    "set-cookie",
    "JSESSIONID=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
  );
  ```
- **Test lokalny:** rejestracja testowego konta zwróciła ciasteczko `SESSION` z `HttpOnly` i `SameSite=Lax`; w HTTP localhost flaga `Secure` nie była ustawiona. Frontend wylogowania zwrócił `200` i wyczyścił `JSESSIONID`; po odpowiedzi w cookie jar nadal było `SESSION`. Ponowne użycie starego `SESSION` przy `GET /auth/me` zwróciło `401`.
- **Wyciąg wyniku (identyfikatory ciasteczek zredagowane):**
  ```text
  register: SESSION=[REDACTED]; HttpOnly; SameSite=Lax
  logout: 200; Set-Cookie JSESSIONID=[REDACTED]; Max-Age=0
  browser cookie after logout: SESSION
  replay old SESSION at /auth/me: 401
  ```
- **Wynik i kategoria:** nie potwierdzono błędu unieważnienia sesji ani obejścia uwierzytelniania, więc WA-12 nie jest zgłaszane jako podatność A07. Potwierdzono niedopasowanie nazwy ciasteczka i pozostawienie nieaktywnego identyfikatora po stronie klienta. `Secure` nie oceniano dla HTTPS/produkcji.
- **Uwaga:** testowe konto i sesja znajdowały się wyłącznie w tymczasowej bazie bez wolumenu; nie odczytywano danych użytkowników.

### WA-13. Brak nagłówków bezpieczeństwa w lokalnej odpowiedzi frontendu (waga niska)

- **Lokalizacja:** `frontend/next.config.ts:3-5`.
- **Konfiguracja:**
  ```typescript
  const nextConfig: NextConfig = {
  };
  ```
- **Test lokalny:** `GET http://127.0.0.1:3000/login` zwrócił `200`. W odpowiedzi nie było `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options` ani `Referrer-Policy`.
- **Zrzut ekranu:** [nagłówki lokalnej odpowiedzi `/login`](./audit-evidence/WA13-frontend-headers.png).
- **Kategoria:** A02 Security Misconfiguration. Wynik potwierdza brak tych nagłówków w lokalnej odpowiedzi Next dev. Nie dowodzi ich braku w Render, gdzie odpowiedzi może modyfikować proxy.
- **HSTS:** nagłówka nie było w lokalnej odpowiedzi HTTP, ale HSTS należy weryfikować przez HTTPS; ten wynik sam nie potwierdza błędu HSTS w produkcji.
- **Rekomendacja:** skonfigurować i zweryfikować odpowiednie nagłówki na warstwie, która obsługuje odpowiedzi publiczne; dopasować CSP do zasobów aplikacji.

### Dodatkowe wyniki WA-14 i WA-18

- W repozytorium nie ma śledzonych plików `.class`.
- Nie znaleziono śledzonych plików workflow pod `.github/workflows/`; w związku z tym wzmianka roadmapy o konkretnym `ci.yml` nie odpowiada zawartości tego repozytorium.
- Pełnego skanu sekretów w historii nie wykonano, ponieważ `gitleaks` nie był dostępny. Potwierdzono jednak konkretny, śledzony plik `backend/.env` z poświadczeniem, więc WA-18 nie jest jedynie hipotezą.
- Nie każde ustalenie wymaga osobnego zrzutu ekranu: dla testów HTTP zebrano żądania i odpowiedzi, a dla konfiguracji/SCA podano fragmenty źródeł i wyciągi skanera. Zrzuty są użyte tam, gdzie przeglądarka daje bezpośredni dowód wizualny; wartości sekretów są zawsze redagowane.

## 8. Załączniki i źródła

Wartość hasła z repozytorium nie jest załączana. Nie sporządzono fikcyjnych zrzutów ani nie przedstawiono żądań do produkcji.

Zrzuty lokalnego widoku odpowiedzi HTTP, nie produkcji:

- [WA-08 / WA-11: odpowiedź bad-login i żądanie z lokalnego frontendu](./audit-evidence/WA08-http-responses.png)
- [WA-13: nagłówki odpowiedzi `/login`](./audit-evidence/WA13-frontend-headers.png)

- OWASP Top 10:2025 — [pełna lista kategorii](https://owasp.org/Top10/2025/)
- OWASP A02:2025 — [Security Misconfiguration](https://owasp.org/Top10/2025/A02_2025-Security_Misconfiguration/)
- OWASP A03:2025 — [Software Supply Chain Failures](https://owasp.org/Top10/2025/A03_2025-Software_Supply_Chain_Failures/)
- OWASP A06:2025 — [Insecure Design](https://owasp.org/Top10/2025/A06_2025-Insecure_Design/)
- OWASP A07:2025 — [Authentication Failures](https://owasp.org/Top10/2025/A07_2025-Authentication_Failures/)
- OWASP A08:2025 — [Software or Data Integrity Failures](https://owasp.org/Top10/2025/A08_2025-Software_or_Data_Integrity_Failures/)
- OWASP A10:2025 — [Mishandling of Exceptional Conditions](https://owasp.org/Top10/2025/A10_2025-Mishandling_of_Exceptional_Conditions/)
- Next.js advisory wymieniony przez `npm audit` — [GHSA-9qr9-h5gf-34mp](https://github.com/advisories/GHSA-9qr9-h5gf-34mp)
