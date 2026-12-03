# Raport z audytu bezpieczeństwa – WeatherAppTest („Whatstheweather?”)

| | |
|---|---|
| Przedmiot audytu | Aplikacja webowa: Next.js, Spring Boot, MongoDB |
| Zakres | Dziewięć ocenionych pozycji: WA-01–WA-09 |
| Klasyfikacja | OWASP Top 10:2025 |
| Wersja raportu | 1.3 |
| Data przeglądu | 02.12.2026 (audyt pierwotny); 03.12.2026 (lokalne testy Burp) |
| Poufność | Poufne. W raporcie celowo zredagowano wartość hasła widoczną w repozytorium. |

## 1. Podsumowanie

`npm audit` wykrył 16 podatnych wpisów pakietów w pełnym drzewie (3 krytyczne, 10 wysokich, 2 umiarkowane, 1 niski) oraz 5 w drzewie produkcyjnym (1 krytyczny, 4 wysokie). Są to wpisy pakietów, nie liczba unikalnych CVE. Przegląd kodu i konfiguracji ujawnił kolejne hipotezy; te, które miały mierzalne zachowanie HTTP, następnie zweryfikowano lokalnie w Burp Proxy/Repeater. Łącznie oceniono dziewięć pozycji: siedem potwierdzonych znalezisk lub luk hardeningowych oraz dwa testy, które nie wykazały podatności.

1. **WA-01 — zależności:** Next.js `15.3.4` mieścił się w zakresie advisory oznaczonego przez `npm audit` jako krytyczne.
2. **WA-02 — konfiguracja MongoDB:** Compose publikuje nieautoryzowaną bazę na porcie hosta; osiągalności z innych hostów nie sprawdzono.
3. **WA-03 — sekret w repozytorium:** śledzony `backend/.env` zawiera poświadczenie administratora; jego użycia w produkcji nie potwierdzono.
4. **WA-04 — geocoding:** przegląd kodu i test z lokalnym stubem wykazały wywołanie reverse geocodingu dla zalogowanych użytkowników bez widocznego cache/limitu.
5. **WA-05 — obsługa błędów:** Burp potwierdził odrzucenie błędnego logowania kodem 401 przez frontend, ale body ujawniło `Internal server error: Bad credentials`.
6. **WA-06 — walidacja:** Burp potwierdził, że `top=0` zwraca szczegółowy 500.
7. **WA-07 — CORS:** Burp otrzymał dane dla origin localhost; testowany obcy origin został odrzucony kodem 403. Nie potwierdzono obejścia CORS.
8. **WA-08 — wylogowanie:** Burp potwierdził 401 przy ponownym użyciu starego `SESSION`; nie potwierdzono obejścia uwierzytelniania.
9. **WA-09 — nagłówki:** Burp potwierdził brak badanych nagłówków w lokalnej odpowiedzi `/login`.

WA-07 potwierdziło, że lokalny origin otrzymuje odpowiedź z danymi, a testowany obcy origin jest odrzucany; nie wykazano dostępu cross-origin dla obcej domeny. WA-08 potwierdziło, że backend odrzuca stare ciasteczko `SESSION` kodem 401. Nie potwierdzono więc obejścia uwierzytelniania. W WA-09 oceniono wyłącznie lokalne odpowiedzi HTTP; nie można przenosić wyniku na produkcyjny reverse proxy/TLS. Dodatkowe obserwacje konfiguracyjne przy WA-02 nie są wliczane jako osobne znaleziska.

| Waga | Liczba potwierdzonych znalezisk |
|---|---:|
| Krytyczna | 1 |
| Wysoka | 2 |
| Średnia | 2 |
| Niska | 2 |

WA-03 dotyczy poświadczenia administratora i może pokrywać się przyczynowo z innym znaleziskiem w raporcie zbiorczym. Należy połączyć dowody i nie liczyć tej samej przyczyny dwukrotnie.

## 2. Zakres, zasady i wyłączenia

### 2.1. Przedmiot audytu

Przejrzano lokalne repozytorium testowe, w szczególności:

- backend: obsługa wyjątków, kontroler pogody, geocoding, walidacja parametrów, CORS, konfiguracja MongoDB i Docker;
- frontend: konfiguracja Next.js, endpoint wylogowania i zależności npm;
- pliki konfiguracyjne i śledzone pliki repozytorium dotyczące sekretów oraz CI.

Audyt obejmował dziewięć pozycji: WA-01, WA-02, WA-03, WA-04, WA-05, WA-06, WA-07, WA-08 i WA-09.

### 2.2. Rodzaj audytu i dostęp

Był to statyczny przegląd kodu i konfiguracji, SCA frontendu oraz ograniczone testy runtime lokalnych instancji. Nie testowano wdrożenia Render ani żadnego środowiska produkcyjnego.

### 2.3. Zasady bezpieczeństwa testów

- W pierwotnych testach WA-04 nie wysyłano żądań do Nominatim ani Open-Meteo; użyto lokalnego stubu. Dla jednego żądania pogodowego Burp w WA-07 nie zachowano logu upstream, więc nie można potwierdzić, czy wywołało usługę zewnętrzną.
- Nie uruchamiano komend enumerujących dane MongoDB.
- Nie uruchamiano testów obciążeniowych, brute force ani skanerów przeciwko działającej aplikacji.
- Wartość poświadczenia administratora z `backend/.env` nie jest publikowana.
- Nie wprowadzano zmian w kodzie, testach ani konfiguracji aplikacji.

### 2.4. Ograniczenia

- Nie potwierdzono dostępności MongoDB z innych hostów ani zachowania reverse proxy na produkcji.
- Testy Burp ograniczono do lokalnych endpointów wymienionych w raporcie. Nie użyto ZAP ani nie testowano TLS lub środowiska produkcyjnego.
- `gitleaks`, Trivy i OWASP Dependency-Check nie były dostępne w środowisku; pełnego skanu historii sekretów, obrazów kontenerów ani zależności Java nie wykonano.
- `npm audit` korzysta z dynamicznego źródła advisory, więc wynik może się zmieniać.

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

1. Ustalono zakres audytu oraz granice testowania na podstawie dostępnych materiałów.
2. Zweryfikowano źródłowe przepływy WA-02 oraz WA-04–WA-09, w tym obsługę wyjątków, budowę zapytań do geocodingu, walidację, konfiguracje CORS, wylogowanie i publikację portu MongoDB.
3. Sprawdzono pliki śledzone przez Git pod kątem `backend/.env`, plików `.class` i workflow CI. Wartość poświadczenia została zredagowana; sprawdzono jedynie nazwę zmiennej i fakt śledzenia pliku.
4. W katalogu `frontend` uruchomiono `npm.cmd audit --json` oraz `npm.cmd audit --omit=dev --json`. Oba polecenia zakończyły się kodem 1, ponieważ wykryły advisory; ich podsumowania i pakiety zostały odczytane.
5. Porównano użyte nazwy i przypisania OWASP z oficjalną listą Top 10:2025 oraz opisami odpowiednich kategorii.
6. Zbudowano backend poleceniem `backend/mvnw.cmd -q -DskipTests package` i uruchomiono frontend Next dev na localhost. Testowy backend działał z Java 17 i łączył się z MongoDB 7 uruchomionym w kontenerze tymczasowym; port Mongo był przypięty do `127.0.0.1`.
7. Dla WA-02 wykonano lokalny test połączenia z MongoDB bez poświadczeń. Dla WA-03 zweryfikowano logowanie konta administratora z poświadczeniem z lokalnego pliku; dla WA-04 użyto lokalnego stubu, aby policzyć wywołania geocodingu.
8. Wykonano testy Burp Proxy/Repeater dla WA-05, WA-06, WA-07, WA-08 i WA-09; szczegółowe wyniki każdego testu opisano przy danej pozycji. Dla żądania pogodowego WA-07 nie zapisano logu upstream. Zrzuty zapisano w `audit-evidence/`.

### 3.3. Czego nie udało się sprawdzić

- Czy port MongoDB z konfiguracji Compose jest osiągalny z innych hostów w sieci.
- Czy produkcyjny frontend/reverse proxy dodaje nagłówki lub przekazuje TLS w sposób zgodny z konfiguracją lokalną.
- Czy limity upstream Nominatim zostałyby faktycznie przekroczone lub skutkowały blokadą. Test WA-04 używał stubu lokalnego; przy żądaniu pogodowym Burp WA-07 nie zachowano logu upstream.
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
| Burp Suite (Proxy → HTTP history, Repeater) | Lokalne retesty WA-05, WA-06, WA-07, WA-08 i WA-09 |

Nie użyto ZAP, Trivy, gitleaks ani OWASP Dependency-Check.

## 5. Tabela wyników hipotez

| Nr | ID | Status | Wynik | Waga | Kategoria OWASP Top 10:2025 |
|---:|---|---|---|---|---|
| 1 | WA-01 | Potwierdzone | Podatne wersje zależności frontend, w tym Next.js | Krytyczna | A03 Software Supply Chain Failures |
| 2 | WA-02 | Potwierdzone | MongoDB publikowane na porcie hosta bez uwierzytelniania | Wysoka | A02 Security Misconfiguration |
| 3 | WA-03 | Potwierdzone | Poświadczenie administratora w śledzonym pliku repozytorium | Wysoka | A07 Authentication Failures; wtórnie A02 Security Misconfiguration |
| 4 | WA-04 | Potwierdzone | Brak ograniczeń wywołań reverse geocoding dla zalogowanych użytkowników | Średnia | A06 Insecure Design |
| 5 | WA-05 | Potwierdzone | Logowanie odrzuca błędne dane, ale komunikat wyjątku `Bad credentials` jest zwracany klientowi | Średnia | A10 Mishandling of Exceptional Conditions |
| 6 | WA-06 | Potwierdzone | Brak ograniczeń zakresu parametrów; `top=0` zwraca szczegółowy 500 | Niska | A10 Mishandling of Exceptional Conditions; wtórnie A06 Insecure Design |
| 7 | WA-07 | Niepotwierdzone jako podatność | Lokalny origin otrzymuje dane, a testowany obcy origin otrzymuje 403; nie wykazano obejścia CORS | — | Nie potwierdzono podatności A02 |
| 8 | WA-08 | Niepotwierdzone jako podatność | Stare `SESSION` po wylogowaniu otrzymuje 401; nie wykazano obejścia uwierzytelniania | — | Nie potwierdzono podatności A07 |
| 9 | WA-09 | Potwierdzone | Brak podstawowych nagłówków bezpieczeństwa w lokalnej odpowiedzi frontendu | Niska | A02 Security Misconfiguration |

## 6. Jak czytać wyniki

Pozycje 1–4 wynikają z audytu zależności oraz przeglądu kodu i konfiguracji; pozycje 5–9 dotyczą zachowania HTTP sprawdzonego w Burp. WA-07 i WA-08 są opisane jako wyniki testów, które nie potwierdziły podatności. Testy WA-04 używały lokalnego stubu; żądanie pogodowe z testu Burp WA-07 nie służy do oceny WA-04, ponieważ nie zebrano dla niego logu upstream. MongoDB testowano tylko na loopback.

WA-07 i WA-08 są osobno opisane jako ustalenia testów, które nie wykazały nieautoryzowanego dostępu. Wyniki nie uzasadniają raportowania ich jako obejścia CORS lub obejścia wylogowania.

## 7. Wyniki audytu

### 1. WA-01. Podatne wersje zależności frontend (waga krytyczna)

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
- **Ograniczenie CI:** nie znaleziono śledzonych workflow pod `.github/workflows/`, więc nie oceniono przypinania akcji CI do SHA.

### 2. WA-02. MongoDB publikowane bez uwierzytelniania (waga wysoka)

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

### 3. WA-03. Poświadczenie administratora w repozytorium (waga wysoka)

- **Waga:** wysoka w środowisku, które używa poświadczenia z repozytorium; użycia tego poświadczenia w produkcji nie sprawdzano.
- **Kategoria:** A07 Authentication Failures, ponieważ OWASP wymienia domyślne i zakodowane hasła; wtórnie A02 Security Misconfiguration. **A08 Software or Data Integrity Failures nie jest właściwym mapowaniem**: samo śledzenie hasła nie dowodzi naruszenia integralności kodu lub artefaktów.
- **Lokalizacja:** `backend/.env:1` (wartość zredagowana); `backend/src/main/resources/application.properties:12`; `backend/src/main/java/weather/forecast/app/common/DataSeeder.java:22-34`.
- **Zredagowany wyciąg z konfiguracji:**
  ```dotenv
  # backend/.env — wartość celowo ukryta
  ADMIN_PASSWORD=[REDACTED]
  ```
  Seeder pobiera tę zmienną przez `app.admin.password` i ustawia ją dla konta `admin`; szczegóły hasła nie są kopiowane.
- **Dowód:** `backend/.env` jest śledzony przez Git i występuje w historii. Zawiera wartość zmiennej `ADMIN_PASSWORD`; ta sama konfiguracja zasila hasło konta `admin` tworzonego przez seeder, a aplikacja ma również wartość domyślną w `application.properties`. Wartość hasła nie została skopiowana do raportu. Nie znaleziono śledzonych plików `.class`. `gitleaks` nie był dostępny, więc pełnego skanu historii innych sekretów nie wykonano.
- **Test lokalny i wpływ:** logowanie konta `admin` na odizolowanej instancji zwróciło `200`, używając wartości z lokalnego `backend/.env`; sama wartość nie została ujawniona w raporcie ani logach. Nie testowano poświadczenia na wdrożeniu Render ani w innym środowisku.
- **Rekomendacja:** unieważnić/zmienić ujawnione poświadczenie, przenieść sekrety poza Git i sprawdzić historię repozytorium lokalnym skanerem sekretów. Usunięcie pliku z bieżącej wersji nie usuwa go z historii.
- **Uwaga o pokrywaniu się ustaleń:** ten sam domyślny sekret może wiązać się z innym znaleziskiem. W zestawieniu wspólnym należy połączyć dowody i nie liczyć tej samej przyczyny dwukrotnie.

### 4. WA-04. Nielimitowane wywołania reverse geocoding (waga średnia)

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
- **Scenariusz / wpływ:** powtarzane żądania pogody z sesją użytkownika mogą powodować powtarzane wywołania z backendu do Nominatim. Mogłoby to wyczerpać dozwolony budżet żądań lub doprowadzić do ograniczenia ruchu z adresu serwera. Pierwotne testy używały stubu i nie kontaktowały się z Nominatim; dla późniejszego żądania Burp WA-07 nie zachowano logu upstream, więc jego cel nie jest potwierdzony.
- **Rekomendacja:** cache’ować wynik geocodingu oraz ograniczyć częstotliwość żądań, z uwzględnieniem zasad używania Nominatim.
- **Bezpieczna weryfikacja:** test jednostkowy z mockiem `GeographyApiFacade`/`RestTemplate`, sprawdzający liczbę wywołań dla symulowanych żądań; bez ruchu do usługi zewnętrznej.

### 5. WA-05. Zwracanie treści wyjątków klientowi (waga średnia)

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
- **Test Burp:** niepoprawne dane logowania przez frontendowy endpoint Next.js `POST /api/auth/login` zwróciły `401 Unauthorized`, więc logowanie zostało odrzucone. Body nadal zawierało `{"message":"Internal server error: Bad credentials"}`. Jest to poprawna odmowa uwierzytelnienia, ale potwierdza ujawnienie treści błędu klientowi.
- **Dowód Burp:** [niepoprawne hasło — frontendowy endpoint logowania, 401 z komunikatem błędu](<./audit-evidence/WA-05 invalid password.PNG>). Użyto wyłącznie testowego błędnego hasła.
- **Scenariusz / wpływ:** frontend zwraca 401, ale nadal ujawnia treść wyjątku. Inne wyjątki mogą ujawniać szczegóły implementacji i upstreamu.
- **Rekomendacja:** zwracać klientowi ogólny komunikat, a szczegóły wyjątku rejestrować po stronie serwera bez ujawniania sekretów.

### 6. WA-06. Brak ograniczeń parametrów `lat`, `lon` i `top` (waga niska)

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
- **Skutek i ograniczenia:** `top=0` wywołuje wyjątek MongoDB, którego szczegóły trafiły do odpowiedzi Burp. Endpoint statystyk jest ograniczony do administratora, co ogranicza możliwość wykorzystania. Zachowania pozostałych wartości parametrów nie testowano w Burp.
- **Rekomendacja:** walidować współrzędne na wejściu i odrzucać wartości poza zakresami geograficznymi; ograniczyć `top` do dodatniego, rozsądnego maksimum oraz zwracać 4xx dla niepoprawnych wartości.
- **Test Burp:** `GET /v1/admin/stats?top=0` zwróciło `500`. Body ujawniło wyjątek MongoDB, w tym kod `15958`, komunikat `the limit must be positive` oraz nazwę hosta usługi `mongo:27017`. To potwierdza brak kontrolowanej obsługi tego przypadku.
- **Dowód Burp:** [`top=0` — 500 ze szczegółami błędu MongoDB](<./audit-evidence/WA-06 top 1.PNG>). Nie testowano dużych wartości `top`.

### 7. WA-07. Niespójna konfiguracja CORS; testowany obcy origin odrzucony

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
- **Wynik i kategoria:** A02 Security Misconfiguration. Przegląd kodu wykazał rozbieżne listy dozwolonych originów w konfiguracji Spring Security i Spring MVC. Test Burp potwierdził odpowiedź dla localhost oraz odrzucenie testowanego obcego originu. Nie wykazano obejścia CORS ani ujawnienia danych, więc nie klasyfikujemy tego jako podatności dającej nieautoryzowany dostęp. Domena Render nie była testowana w Burp.
- **Test Burp:** lokalny `GET /v1/weather/today` z `Origin: http://localhost:3000` zwrócił `200`, prognozę oraz `Access-Control-Allow-Origin: http://localhost:3000`. Ten sam endpoint z `Origin: https://bad.actor.website` zwrócił `403` i `Invalid CORS request`. Wyniki potwierdzają, że testowany zaufany origin działa, a obcy origin został odrzucony; nie wykazano dostępu cross-origin dla obcej domeny ani obejścia CORS.
- **Dowody Burp:** [żądanie localhost — prognoza zwrócona, 200](<./audit-evidence/WA-07 get.PNG>); [żądanie z obcego origin — odrzucone, 403](<./audit-evidence/WA-07 invalid cors.PNG>). To były żądania GET, nie test preflight.

### 8. WA-08. Wylogowanie usuwa niewłaściwe ciasteczko, ale unieważnia sesję

- **Obserwacja:** frontend przekazuje ciasteczko do backendu (`logout/route.ts:5-11`), ale sam czyści `JSESSIONID` (`:13-18`). Spring Session jest skonfigurowane w `application.properties:7-10`; nie skonfigurowano tam jawnej nazwy ciasteczka. Proxy nie przekazuje nagłówków odpowiedzi backendu.
- **Fragment endpointu wylogowania:**
  ```typescript
  response.headers.set(
    "set-cookie",
    "JSESSIONID=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
  );
  ```
- **Wynik i kategoria:** kod frontendowy czyści `JSESSIONID`, natomiast backend korzysta z `SESSION`. Burp potwierdził, że ponowne użycie starego identyfikatora po wylogowaniu zwraca `401`; nie potwierdzono błędu unieważnienia sesji ani obejścia uwierzytelniania, więc WA-08 nie jest zgłaszane jako podatność A07. `Secure` nie oceniano dla HTTPS/produkcji.
- **Test Burp:** po wylogowaniu stare `SESSION` wysłane do backendowego `GET /auth/me` zwróciło `401` z pustym body. To potwierdza, że ponowne użycie starego identyfikatora nie ominęło uwierzytelnienia.
- **Dowód Burp:** [replay starego `SESSION` — `GET /auth/me` zwraca 401](<./audit-evidence/WA-08 cookie 401.PNG>).

### 9. WA-09. Brak nagłówków bezpieczeństwa w lokalnej odpowiedzi frontendu (waga niska)

- **Lokalizacja:** `frontend/next.config.ts:3-5`.
- **Konfiguracja:**
  ```typescript
  const nextConfig: NextConfig = {
  };
  ```
- **Test Burp:** `GET http://localhost:3000/login` zwrócił `200`; w odpowiedzi nie było czterech badanych nagłówków. Wynik dotyczy lokalnego Next dev, nie produkcyjnego reverse proxy. Brak HSTS w lokalnym HTTP nie dowodzi braku HSTS w HTTPS.
- **Dowód Burp:** [lokalne `/login` — odpowiedź 200 bez badanych nagłówków](<./audit-evidence/WA-09 missing response headers.PNG>).
- **Kategoria:** A02 Security Misconfiguration. Wynik potwierdza brak tych nagłówków w lokalnej odpowiedzi Next dev. Nie dowodzi ich braku w Render, gdzie odpowiedzi może modyfikować proxy.
- **HSTS:** nagłówka nie było w lokalnej odpowiedzi HTTP, ale HSTS należy weryfikować przez HTTPS; ten wynik sam nie potwierdza błędu HSTS w produkcji.
- **Rekomendacja:** skonfigurować i zweryfikować odpowiednie nagłówki na warstwie, która obsługuje odpowiedzi publiczne; dopasować CSP do zasobów aplikacji.

## 8. Załączniki i źródła

Wartość hasła z repozytorium nie jest załączana. Nie sporządzono fikcyjnych zrzutów ani nie przedstawiono żądań do produkcji.

Zrzuty własnych lokalnych testów Burp, nie produkcji:
- [WA-05: Burp — błędne logowanie przez frontend, 401 z komunikatem błędu](<./audit-evidence/WA-05 invalid password.PNG>)
- [WA-06: Burp — `top=0`, 500 ze szczegółami MongoDB](<./audit-evidence/WA-06 top 1.PNG>)
- [WA-07: Burp — lokalny origin zwraca prognozę](<./audit-evidence/WA-07 get.PNG>)
- [WA-07: Burp — obcy origin odrzucony kodem 403](<./audit-evidence/WA-07 invalid cors.PNG>)
- [WA-08: Burp — stare `SESSION` odrzucone kodem 401](<./audit-evidence/WA-08 cookie 401.PNG>)
- [WA-09: Burp — brak badanych nagłówków na `/login`](<./audit-evidence/WA-09 missing response headers.PNG>)

Zrzuty Burp dla WA-06, WA-07 i WA-08 zawierają widoczne wartości ciasteczek sesyjnych, a zrzut WA-07 zawiera współrzędne żądania. Przed udostępnieniem raportu poza zespołem należy je zredagować; wartości nie są przepisywane do tekstu raportu.

- OWASP Top 10:2025 — [pełna lista kategorii](https://owasp.org/Top10/2025/)
- OWASP A02:2025 — [Security Misconfiguration](https://owasp.org/Top10/2025/A02_2025-Security_Misconfiguration/)
- OWASP A03:2025 — [Software Supply Chain Failures](https://owasp.org/Top10/2025/A03_2025-Software_Supply_Chain_Failures/)
- OWASP A06:2025 — [Insecure Design](https://owasp.org/Top10/2025/A06_2025-Insecure_Design/)
- OWASP A07:2025 — [Authentication Failures](https://owasp.org/Top10/2025/A07_2025-Authentication_Failures/)
- OWASP A08:2025 — [Software or Data Integrity Failures](https://owasp.org/Top10/2025/A08_2025-Software_or_Data_Integrity_Failures/)
- OWASP A10:2025 — [Mishandling of Exceptional Conditions](https://owasp.org/Top10/2025/A10_2025-Mishandling_of_Exceptional_Conditions/)
- Next.js advisory wymieniony przez `npm audit` — [GHSA-9qr9-h5gf-34mp](https://github.com/advisories/GHSA-9qr9-h5gf-34mp)
