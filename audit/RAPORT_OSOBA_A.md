# Raport z audytu bezpieczeństwa aplikacji „Whatstheweather?” (WeatherAppTest) – część Osoby A

> **Wersja robocza. Usuń ten blok przed oddaniem.**
> Znaleziska opisano na podstawie przeglądu kodu źródłowego. Przed oddaniem raportu:
> 1. Wykonaj scenariusz każdego znaleziska na `localhost` (Burp Repeater lub `curl`).
> 2. Sprawdź, czy odpowiedź zgadza się z opisaną. Jeśli się różni, popraw opis i wagę.
> 3. W miejsce `[ZRZUT EKRANU ...]` wklej zrzut.
> 4. Uzupełnij pola w nawiasach kwadratowych (daty, autor).
>
> Rozdziały 3, 4, 6 i 8 oraz znaleziska WA-08…WA-15 i WA-18 pisze Osoba B. Numeracja rozdziałów jest zgodna
> z planem raportu w `AUDIT_ROADMAP.md`.

| | |
|---|---|
| Przedmiot audytu | Aplikacja pogodowa „Whatstheweather?”: backend REST (Spring Boot 3.5.3), frontend (Next.js 15.3.4), baza MongoDB 7 |
| Obszar tej części | Uwierzytelnianie, sesja, kontrola dostępu, dane osobowe, logowanie zdarzeń |
| Klasyfikacja | OWASP Top 10:2025 |
| Wersja raportu | 0.1 (robocza) |
| Daty audytu | [DD.MM–DD.MM.2026] |
| Autor tej części | [Imię Nazwisko], Osoba A, gr. [..] |
| Poufność | Poufne. Raport opisuje sposób wykorzystania podatności. |

---

## 1. Podsumowanie

Sprawdzono, jak aplikacja rozpoznaje użytkowników, pilnuje ich uprawnień i przechowuje ich dane. Zbadano 9 obszarów.
W 8 z nich stwierdzono problem, w tym 1 o wadze wysokiej. Dziewiąty obszar (dostęp do panelu administratora)
działa poprawnie.

Najpoważniejsze możliwe skutki:

1. **Przejęcie konta administratora.** Konto administratora tworzy się samo, z hasłem zapisanym w kodzie
   (`admin123`). Przy uruchomieniu przez Docker bez ustawionego hasła konto może dostać hasło puste. Każdy, kto
   zna kod aplikacji, może się zalogować jako administrator (WA-01).
2. **Gromadzenie dokładnej lokalizacji użytkowników.** Aplikacja pobiera z przeglądarki położenie GPS
   użytkownika i zapisuje je w bazie bez zaokrąglenia, razem z nazwą konta, bezterminowo. Do jedynego celu, czyli
   statystyki miast w panelu administratora, wystarczyłaby sama nazwa miasta. Z punktu widzenia RODO to nadmiarowe
   przetwarzanie danych osobowych (WA-16).
3. **Zgadywanie haseł bez przeszkód.** Logowanie nie ma limitu prób ani blokady konta, a nieudane próby nie są
   nigdzie zapisywane. Atak na hasło byłby niezauważony (WA-03, WA-17).
4. **Konta z pustym hasłem.** Rejestracja nie sprawdza danych, więc można założyć konto z pustym hasłem albo
   bez adresu e-mail (WA-05).

Zalecana kolejność prac: najpierw WA-01, przed każdym kolejnym uruchomieniem poza komputerem dewelopera. Następnie
WA-16, WA-03 i WA-05. Pozostałe znaleziska można zaplanować w zwykłym cyklu prac.

| Waga | Liczba znalezisk |
|---|---|
| Krytyczna | 0 |
| Wysoka | 1 |
| Średnia | 4 |
| Niska | 3 |
| Informacyjna | 1 |

### 1.1. Macierz ryzyka

Waga wynika z dwóch ocen: jak poważny jest skutek i jak łatwo błąd wykorzystać.

| Skutek ↓ / Łatwość wykorzystania → | Trudne (wiele warunków) | Umiarkowane | Łatwe (wystarczy przeglądarka lub curl) |
|---|---|---|---|
| **Poważny** (przejęcie konta, dane osobowe) | WA-02 | WA-16 | WA-01 |
| **Umiarkowany** | WA-06 | | WA-03, WA-05 |
| **Niewielki** | | WA-17 | WA-04 |

Reguła: skutek poważny i łatwe wykorzystanie to waga wysoka. Skutek poważny przy trudniejszym wykorzystaniu
albo skutek umiarkowany przy łatwym wykorzystaniu to waga średnia. Pozostałe pola to waga niska. WA-02 ma poważny
skutek, ale wymaga podłożenia ciasteczka ofierze, więc jest średnia. WA-17 sam niczego nie umożliwia, ale ukrywa
inne ataki. WA-07 nie jest podatnością (kontrola działa), dlatego nie ma go w macierzy.

---

## 2. Zakres, zasady i wyłączenia

### 2.1. Przedmiot audytu

| Element | Adres (środowisko lokalne) |
|---|---|
| Backend REST (Spring Boot, Spring Security, Spring Session) | `http://localhost:8080` |
| Frontend (Next.js) wraz z pośrednikiem logowania `/api/auth/*` | `http://localhost:3000` |
| Baza MongoDB (kolekcje `users`, `search_logs`, `spring_session`) | `localhost:27017` |

Audytowano kod z gałęzi `master`, commit `4e15674`. Aplikację uruchomiono lokalnie (`docker compose` dla
backendu i bazy, `npm run dev` dla frontendu) na danych testowych.

### 2.2. Rodzaj audytu i dostępy

Zastosowano podejście szarej skrzynki (gray box): pełny dostęp do kodu źródłowego i konta testowe, bez dostępu do
wdrożenia produkcyjnego.

| Konto | Rola | Przeznaczenie |
|---|---|---|
| `user_a` | USER | główne konto testowe |
| `user_b` | USER | sprawdzenie dostępu do cudzych danych |
| `admin` | ADMIN | analiza panelu administratora, hasło ustawione przez `ADMIN_PASSWORD` |

Hasła do kont nie są zamieszczone w raporcie.

### 2.3. Zasady

- Testy prowadzono wyłącznie na instancji lokalnej (`localhost`).
- Techniki zakazane: ataki odmowy usługi (DoS), łamanie haseł słownikiem, testy obciążeniowe, testy usług stron
  trzecich.
- Test limitu logowania polegał na kilkunastu próbach, tak aby sprawdzić, czy pojawia się blokada. Haseł nie łamano.
- Dane z bazy (np. współrzędne) pokazano jako 1–2 rekordy dowodowe, zamaskowane.

### 2.4. Wyłączenia z zakresu

- **Wdrożenie produkcyjne na Render.** Nie testowano, bo nie było zgody na testy na produkcji. Konfiguracja
  produkcyjna (HTTPS, domeny, zmienne środowiskowe) może różnić się od lokalnej.
- **Usługi Open-Meteo i Nominatim (OpenStreetMap).** To cudze usługi. Oceniono tylko sposób, w jaki aplikacja
  z nich korzysta (zakres Osoby B, WA-10).
- **Odzyskiwanie hasła i zmiana hasła.** Aplikacja nie ma tych funkcji, więc nie było czego sprawdzać.
- **Infrastruktura, zależności, nagłówki HTTP, obsługa błędów.** Zakres Osoby B (WA-08…WA-15, WA-18).

---

## 5. Model zagrożeń: diagram przepływu danych

Diagram pokazuje, którędy płyną dane, i gdzie przekraczają granice zaufania. Każde przekroczenie granicy to
miejsce, w którym serwer musi sprawdzić dane i uprawnienia. Analizę STRIDE dla tego diagramu przygotowała Osoba B.

```mermaid
flowchart LR
    subgraph U["Strefa niezaufana: urządzenie użytkownika"]
        B["Przeglądarka<br/>localStorage: weather_user<br/>ciasteczko SESSION<br/>GPS z navigator.geolocation"]
    end
    subgraph F["Serwer frontendu (Next.js :3000)"]
        P["Pośrednik /api/auth/login, /register, /logout<br/>przepisuje Set-Cookie"]
    end
    subgraph S["Serwer backendu (Spring Boot :8080)"]
        A["AuthController, MeController<br/>SecurityConfig"]
        W["WeatherController<br/>zapis SearchLog"]
        AD["AdminController<br/>ROLE_ADMIN"]
    end
    subgraph D["Baza (MongoDB :27017)"]
        M[("users<br/>search_logs<br/>spring_session")]
    end
    subgraph E["Usługi zewnętrzne"]
        OM["Open-Meteo"]
        N["Nominatim (OSM)"]
    end

    B -- "login, hasło (JSON)" --> P
    P -- "login, hasło" --> A
    B -- "lat/lon + ciasteczko SESSION<br/>(bezpośrednio, z pominięciem pośrednika)" --> W
    B -- "ciasteczko SESSION" --> AD
    A --> M
    W -- "userId, username, miasto, lat/lon" --> M
    AD --> M
    W -- "lat/lon" --> OM
    W -- "lat/lon" --> N
```

Granice zaufania i to, co z nich wynika:

| Granica | Co ją przekracza | Wniosek dla audytu |
|---|---|---|
| Przeglądarka → serwery | hasło, ciasteczko sesji, współrzędne, rola zapisana w `localStorage` | Wszystko, co przychodzi z przeglądarki, może być zmienione. Rolę i tożsamość musi sprawdzać backend (WA-07), a dane rejestracji trzeba walidować (WA-05). |
| Pośrednik Next → backend | dane logowania | Pośrednik nie przekazuje ciasteczek przy logowaniu. Backend jest też dostępny bezpośrednio na `:8080`, więc nie można zakładać, że każde żądanie przechodzi przez pośrednika (WA-02, WA-06). |
| Backend → MongoDB | dane kont, historia lokalizacji | Baza przechowuje dane osobowe: zakres i czas przechowywania (WA-16). |
| Backend → usługi zewnętrzne | współrzędne użytkownika | Współrzędne trafiają do firm trzecich (WA-16, informacja dla użytkownika). |

---

## 7. Znaleziska (obszar Osoby A)

Każde znalezisko ma pola: waga i kategoria, lokalizacja z miejscem w kodzie, opis z fragmentem podatnego kodu,
scenariusz wykorzystania, skutek oraz rekomendacja z poprawioną wersją kodu. Zgodnie z ustaleniami audyt nie
obejmuje wdrażania poprawek, więc rekomendacje są propozycjami dla zespołu utrzymującego aplikację.

Dokładne żądania i ładunki są w załącznikach (rozdział 10), nie w treści.

### 7.1. Tabela znalezisk

| ID | Znalezisko | Waga | Kategoria Top 10:2025 |
|---|---|---|---|
| WA-01 | Domyślne hasło administratora w kodzie, możliwe hasło puste | Wysoka | A07 Authentication Failures, A02 Security Misconfiguration |
| WA-02 | Brak zmiany identyfikatora sesji po zalogowaniu (session fixation) | Średnia | A07 Authentication Failures |
| WA-03 | Brak ograniczenia liczby prób logowania i rejestracji | Średnia | A07 Authentication Failures |
| WA-05 | Brak walidacji danych rejestracji, możliwe konto z pustym hasłem | Średnia | A07 Authentication Failures |
| WA-16 | Bezterminowe przechowywanie dokładnej lokalizacji GPS powiązanej z kontem | Średnia | A06 Insecure Design / RODO |
| WA-04 | Rejestracja ujawnia, czy nazwa lub e-mail są już w systemie | Niska | A07 Authentication Failures |
| WA-06 | Ochrona CSRF wyłączona, polega wyłącznie na domyślnym atrybucie `SameSite` | Niska | A01 Broken Access Control |
| WA-17 | Brak rejestrowania zdarzeń bezpieczeństwa | Niska | A09 Security Logging and Alerting Failures |
| WA-07 | Kontrola dostępu do panelu administratora (działa poprawnie) | Informacyjna | A01 Broken Access Control |

---

### WA-01. Domyślne hasło administratora w kodzie, możliwe hasło puste (waga wysoka)

- Waga: wysoka. Kategoria: A07 Authentication Failures, A02 Security Misconfiguration.
- Lokalizacja: tworzenie konta `admin` przy starcie aplikacji.
- Kod: `backend/src/main/java/weather/forecast/app/common/DataSeeder.java:22`,
  `backend/src/main/resources/application.properties:12`, `backend/docker-compose.yml:8`, `backend/.env`.

**Opis.** Przy pierwszym starcie aplikacja tworzy konto `admin` z rolą ADMIN. Hasło pochodzi ze zmiennej
`ADMIN_PASSWORD`, a gdy jej brak, używana jest wartość domyślna `admin123`, wpisana w dwóch miejscach:

```java
// DataSeeder.java
@Value("${app.admin.password:admin123}")
private String adminPassword;
```

```properties
# application.properties
app.admin.password=${ADMIN_PASSWORD:admin123}
```

Z tej konfiguracji wynikają trzy problemy:

1. Uruchomienie bez zmiennej `ADMIN_PASSWORD` (np. `./mvnw spring-boot:run`) tworzy admina z hasłem `admin123`,
   które zna każdy, kto widział repozytorium.
2. `docker-compose.yml` przekazuje `ADMIN_PASSWORD: ${ADMIN_PASSWORD}`. Gdy zmienna nie jest ustawiona, Docker
   Compose wstawia pusty napis. Zmienna istnieje, ale jest pusta, więc Spring nie użyje wartości domyślnej, tylko
   pustego hasła. Konto admina dostaje puste hasło.
3. Plik `backend/.env` z hasłem administratora jest zapisany w repozytorium (commit `4e15674`). Docker Compose
   wczytuje go automatycznie, więc hasło zna każdy, kto ma dostęp do repozytorium.

Dodatkowo konto tworzy się tylko raz (`if (userRepository.findByUsername("admin").isEmpty())`). Późniejsza zmiana
`ADMIN_PASSWORD` nie zmienia hasła istniejącego admina, a baza w wolumenie `mongo_data` przetrwa restart. Słabe
hasło z pierwszego uruchomienia zostaje więc na stałe.

**Scenariusz wykorzystania.** Na świeżej bazie, po uruchomieniu backendu bez zmiennej `ADMIN_PASSWORD`, żądanie
`POST /auth/login` z nazwą `admin` i hasłem `admin123` zwraca `200 OK` z `"role": "ADMIN"`. Następnie
`GET /v1/admin/stats` z otrzymanym ciasteczkiem zwraca statystyki. Wariant z pustą zmienną w Docker Compose
opisano w załączniku A.

`[ZRZUT EKRANU: ODPOWIEDŹ 200 OK Z "role":"ADMIN" PO LOGOWANIU HASŁEM DOMYŚLNYM]`

**Skutek.** Przejęcie konta administratora bez żadnej wiedzy poza kodem źródłowym. Obecnie panel admina pokazuje
tylko statystyki miast, dlatego waga jest wysoka, a nie krytyczna. Każda nowa funkcja administracyjna, np.
zarządzanie użytkownikami, od razu stałaby się dostępna dla atakującego.

**Rekomendacja.** Usunąć wartość domyślną. Aplikacja ma odmówić startu, gdy hasło admina nie jest ustawione albo
jest za krótkie:

```java
// DataSeeder.java
@Value("${app.admin.password:}")
private String adminPassword;

@Override
public void run(String... args) {
    if (adminPassword == null || adminPassword.length() < 12) {
        throw new IllegalStateException("Ustaw ADMIN_PASSWORD (co najmniej 12 znaków)");
    }
    ...
}
```

```properties
# application.properties: bez wartości domyślnej
app.admin.password=${ADMIN_PASSWORD:}
```

```yaml
# docker-compose.yml: compose przerwie start, jeśli zmienna jest pusta lub nieustawiona
ADMIN_PASSWORD: ${ADMIN_PASSWORD:?Ustaw ADMIN_PASSWORD}
```

Ponadto: usunąć `backend/.env` z repozytorium i dopisać go do `.gitignore`, zmienić hasło, które było w tym pliku
(pozostaje w historii gita, zob. WA-18 Osoby B), a na istniejących instalacjach zmienić hasło admina w bazie.

---

### WA-02. Brak zmiany identyfikatora sesji po zalogowaniu (waga średnia)

- Waga: średnia. Kategoria: A07 Authentication Failures.
- Lokalizacja: `POST /auth/login`, `POST /auth/register`.
- Kod: `backend/src/main/java/weather/forecast/app/security/AuthController.java:63-70` i `:47-53`.

**Opis.** Logowanie jest zaimplementowane ręcznie w kontrolerze. Kontroler uwierzytelnia użytkownika i zapisuje
wynik w istniejącej sesji:

```java
// AuthController.java
@PostMapping("/login")
public ResponseEntity<?> login(@RequestBody LoginRequest request, HttpSession session) {
    Authentication auth = authenticationManager.authenticate(...);
    SecurityContextHolder.getContext().setAuthentication(auth);
    // podatność: sesja sprzed logowania staje się sesją zalogowanego użytkownika, jej ID się nie zmienia
    session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
            SecurityContextHolder.getContext());
```

Standardowy formularz logowania Spring Security zmienia identyfikator sesji po zalogowaniu. Tu ten mechanizm jest
pominięty. Jeśli atakujący zna identyfikator sesji ofiary sprzed zalogowania, po jej zalogowaniu ten sam
identyfikator daje dostęp do jej konta. Taki atak nazywa się session fixation.

Warunek ataku: atakujący musi podłożyć ofierze ciasteczko `SESSION` o znanej sobie wartości, np. przez XSS albo
przez inną aplikację w tej samej domenie. Logowanie przez interfejs (pośrednik Next.js) przypadkiem chroni przed
tym atakiem. Pośrednik nie przekazuje ciasteczek przeglądarki do backendu, więc każda sesja jest nowa. Backend jest
jednak dostępny bezpośrednio na porcie `8080`, a strona panelu admina i strona pogody łączą się z nim bezpośrednio.
Dlatego waga średnia, a nie wysoka.

**Scenariusz wykorzystania.**
1. Wywołanie dowolnego żądania do backendu, które tworzy sesję, zwraca ciasteczko `SESSION=X`.
2. Logowanie `POST http://localhost:8080/auth/login` jako `user_a` z ciasteczkiem `SESSION=X` zwraca `200 OK`,
   a odpowiedź nie ustawia nowego ciasteczka. Identyfikator nadal wynosi `X`.
3. W drugiej przeglądarce (lub w `curl`) `GET /auth/me` z ciasteczkiem `SESSION=X` zwraca dane `user_a`.

`[ZRZUT EKRANU: WARTOŚĆ SESSION PRZED I PO LOGOWANIU – TA SAMA]`
`[ZRZUT EKRANU: /auth/me Z DRUGIEJ PRZEGLĄDARKI ZWRACA user_a]`

Szczegółowe żądania w załączniku B.

**Skutek.** Przejęcie zalogowanej sesji ofiary, jeśli atakujący zdoła wcześniej podłożyć jej ciasteczko.

**Rekomendacja.** Po udanym uwierzytelnieniu zmienić identyfikator sesji i zapisać kontekst przez
`SecurityContextRepository`, tak jak robi to Spring Security:

```java
private final SecurityContextRepository securityContextRepository =
        new HttpSessionSecurityContextRepository();

@PostMapping("/login")
public ResponseEntity<?> login(@RequestBody LoginRequest body,
                               HttpServletRequest request, HttpServletResponse response) {
    Authentication auth = authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(body.getUsername(), body.getPassword()));

    if (request.getSession(false) != null) {
        request.changeSessionId();          // nowy identyfikator, stary przestaje działać
    }
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(auth);
    SecurityContextHolder.setContext(context);
    securityContextRepository.saveContext(context, request, response);
    ...
}
```

To samo w metodzie `register` (automatyczne logowanie po rejestracji).

---

### WA-03. Brak ograniczenia liczby prób logowania i rejestracji (waga średnia)

- Waga: średnia. Kategoria: A07 Authentication Failures.
- Lokalizacja: `POST /auth/login`, `POST /auth/register`.
- Kod: `backend/src/main/java/weather/forecast/app/security/AuthController.java:32`, `:63`;
  `backend/src/main/java/weather/forecast/app/user/User.java:53-54`.

**Opis.** Ani backend, ani pośrednik Next.js nie ograniczają liczby prób logowania. Nie ma limitu na konto ani na
adres IP. Nie ma też blokady konta, bo metoda `isAccountNonLocked()` zawsze zwraca `true`:

```java
// User.java
@Override
public boolean isAccountNonLocked() { return true; }   // konto nigdy nie jest blokowane
```

```java
// AuthController.java
@PostMapping("/login")   // podatność: brak ograniczenia liczby prób
public ResponseEntity<?> login(@RequestBody LoginRequest request, HttpSession session) {
```

To samo dotyczy rejestracji, co pozwala masowo zakładać konta. Aplikacja nie wymaga też silnych haseł (WA-05),
więc zgadywanie ma realne szanse.

**Scenariusz wykorzystania.** Piętnaście kolejnych żądań `POST /auth/login` dla `user_a` z błędnym hasłem dostaje
taką samą odpowiedź błędu, bez opóźnienia i bez blokady. Szesnaste żądanie z poprawnym hasłem kończy się
zalogowaniem, czyli konto nie zostało zablokowane. Przy bezpośrednim wywołaniu backendu błędna próba zwraca
`500` zamiast `401`. Ten problem opisuje Osoba B w WA-08.

`[ZRZUT EKRANU: LISTA 15 ODPOWIEDZI W INTRUDERZE BEZ BLOKADY, NA KOŃCU 200 OK]`

**Skutek.** Automatyczne zgadywanie haseł użytkowników i administratora bez ograniczeń. Brak rejestrowania prób
(WA-17) sprawia, że atak nie zostałby zauważony.

**Rekomendacja.** Wprowadzić limit prób, np. biblioteką Bucket4j, i zwracać `429 Too Many Requests`:

```java
private final Map<String, Bucket> loginBuckets = new ConcurrentHashMap<>();

private Bucket bucketFor(String key) {
    return loginBuckets.computeIfAbsent(key, k -> Bucket.builder()
            .addLimit(Bandwidth.builder().capacity(5).refillGreedy(5, Duration.ofMinutes(1)).build())
            .build());
}

@PostMapping("/login")
public ResponseEntity<?> login(@RequestBody LoginRequest body, HttpServletRequest request, ...) {
    if (!bucketFor("login:" + body.getUsername()).tryConsume(1)) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .body(Map.of("message", "Zbyt wiele prób. Spróbuj ponownie za chwilę."));
    }
    ...
}
```

Limit liczyć na nazwę konta. Limit na adres IP nie zadziała przy logowaniu przez pośrednika Next.js, bo wtedy
wszystkie żądania mają adres IP serwera frontendu. Ten sam mechanizm zastosować dla rejestracji. W rozwiązaniu
produkcyjnym liczniki trzymać we wspólnym magazynie (np. Redis), a nie w pamięci jednej instancji.

---

### WA-05. Brak walidacji danych rejestracji, możliwe konto z pustym hasłem (waga średnia)

- Waga: średnia. Kategoria: A07 Authentication Failures.
- Lokalizacja: `POST /auth/register`.
- Kod: `backend/src/main/java/weather/forecast/app/security/dto/RegisterRequest.java`,
  `backend/src/main/java/weather/forecast/app/security/AuthController.java:33`.

**Opis.** Dane rejestracji nie są w ogóle sprawdzane. Klasa żądania nie ma reguł walidacji, kontroler nie używa
`@Valid`, a w projekcie brakuje zależności `spring-boot-starter-validation`:

```java
// RegisterRequest.java
@Data
public class RegisterRequest {
    private String username;   // podatność: brak @NotBlank, @Size, @Pattern
    private String email;      // podatność: brak @Email
    private String password;   // podatność: brak minimalnej długości
}
```

Skutki braku walidacji:

| Dane wejściowe | Oczekiwane zachowanie wynikające z kodu |
|---|---|
| `"password": ""` | konto utworzone, logowanie pustym hasłem działa |
| `"password": "a"` | konto utworzone |
| `"email": "abc"` | konto utworzone z niepoprawnym adresem |
| brak pola `email` | pierwsze konto utworzone z `email = null`, każde kolejne kończy się błędem `500` (unikalny indeks) |
| brak pola `password` | błąd `500` (BCrypt nie przyjmuje `null`) |
| hasło dłuższe niż 72 bajty | błąd `500` (limit długości BCrypt) |

Wykorzystanie pustego hasła wymaga własnej rejestracji, więc dotyczy kont tworzonych przez samych użytkowników.
Problem jest jednak realny przy WA-01 (puste hasło admina) i przy braku limitu prób (WA-03).

**Scenariusz wykorzystania.** `POST /auth/register` z `{"username":"test_empty","email":"t@test.example","password":""}`
zwraca `200 OK` z danymi nowego konta. Następnie `POST /auth/login` z nazwą `test_empty` i pustym hasłem zwraca
`200 OK`. Pozostałe przypadki z tabeli w załączniku C.

`[ZRZUT EKRANU: REJESTRACJA I LOGOWANIE Z PUSTYM HASŁEM – OBA 200 OK]`

**Skutek.** Konta z trywialnymi hasłami, łatwe do przejęcia. Śmieciowe dane w bazie. Błędy `500` ujawniające
szczegóły (zob. WA-08 Osoby B).

**Rekomendacja.** Dodać zależność `spring-boot-starter-validation`, reguły w klasie żądania oraz `@Valid`
w kontrolerze:

```java
// RegisterRequest.java
@Data
public class RegisterRequest {
    @NotBlank @Pattern(regexp = "^[A-Za-z0-9_.-]{3,32}$")
    private String username;

    @NotBlank @Email @Size(max = 254)
    private String email;

    @NotBlank @Size(min = 12, max = 64)   // max 64 znaki, aby zmieścić się w limicie 72 bajtów BCrypt
    private String password;
}
```

```java
// AuthController.java
public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request, ...)
```

```java
// GlobalExceptionHandler.java: odpowiedź 400 zamiast 500
@ExceptionHandler(MethodArgumentNotValidException.class)
public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException ex) {
    return ResponseEntity.badRequest().body(Map.of("message", "Niepoprawne dane rejestracji"));
}
```

Tę samą walidację (`@NotBlank`) dodać w `LoginRequest`. Walidacja w formularzu frontendu jest wygodna dla
użytkownika, ale nie zastępuje walidacji na serwerze.

---

### WA-16. Bezterminowe przechowywanie dokładnej lokalizacji GPS powiązanej z kontem (waga średnia)

- Waga: średnia. Kategoria: A06 Insecure Design (zbieranie i przechowywanie zbędnych danych) oraz RODO.
- Lokalizacja: `GET /v1/weather/today`, `GET /v1/weather/weekly-summary`, kolekcja `search_logs`.
- Kod: `backend/src/main/java/weather/forecast/app/historical/SearchLog.java`,
  `backend/src/main/java/weather/forecast/app/historical/SearchLogService.java:15-22`,
  `backend/src/main/java/weather/forecast/app/weather/WeatherController.java:35-37`,
  `frontend/src/app/weather/page.tsx:37-41`, `:51`, `:54`.

**Opis.** Strona pogody pobiera z przeglądarki bieżące położenie GPS użytkownika
(`navigator.geolocation.getCurrentPosition`). Dla zalogowanego użytkownika backend zapisuje przy każdym
wyszukiwaniu rekord z pełną precyzją współrzędnych, identyfikatorem i nazwą konta:

```java
// SearchLogService.java
searchLogRepository.save(SearchLog.builder()
        .userId(user.getId())          // powiązanie z kontem
        .username(user.getUsername())
        .city(city)
        .lat(lat)                      // podatność: pełna precyzja GPS
        .lon(lon)
        .build());                     // podatność: brak terminu usunięcia
```

Problemy:

1. **Minimalizacja danych (RODO art. 5 ust. 1 lit. c).** Jedyny cel zapisu to statystyka miast w panelu admina
   (`AdminService.getStats`). Używa ona wyłącznie pola `city`. Współrzędne, `userId` i `username` nie są do
   niczego potrzebne.
2. **Ograniczenie przechowywania (art. 5 ust. 1 lit. e).** Kolekcja nie ma indeksu TTL ani mechanizmu
   usuwania, więc rekordy zostają na zawsze. Historia dokładnych położeń z czasem pozwala ustalić miejsce
   zamieszkania i pracy użytkownika.
3. **Obowiązek informacyjny (art. 13).** Aplikacja nie informuje, że lokalizacja jest zapisywana na serwerze ani
   że współrzędne są przekazywane do Open-Meteo i Nominatim.
4. Każde otwarcie strony zapisuje dwa rekordy (`/today` i `/weekly-summary`), co zawyża statystyki.
5. Frontend wypisuje współrzędne w konsoli przeglądarki (`console.log("lat/lon:", lat, lon)`).

**Scenariusz wykorzystania.** Po otwarciu strony pogody jako `user_a` i zezwoleniu na lokalizację kolekcja
`search_logs` zawiera dwa nowe rekordy z `userId` i `username` konta `user_a` oraz współrzędnymi z dokładnością do
kilkunastu miejsc po przecinku. Rekord w załączniku D (zamaskowany).

`[ZRZUT EKRANU: REKORD Z search_logs W mongosh, WSPÓŁRZĘDNE ZAMASKOWANE]`
`[ZRZUT EKRANU: KONSOLA PRZEGLĄDARKI Z WYPISANYMI WSPÓŁRZĘDNYMI]`

**Skutek.** Wyciek bazy (np. przez publicznie dostępny port MongoDB, zob. WA-14 Osoby B) ujawniłby historię
dokładnych położeń wszystkich zalogowanych użytkowników. Byłoby to naruszenie ochrony danych osobowych podlegające
zgłoszeniu do Prezesa UODO w ciągu 72 godzin.

**Rekomendacja.** Zapisywać tylko to, czego potrzebuje statystyka. Pozostałe dane ograniczyć i automatycznie usuwać:

```java
// SearchLog.java
@Document(collection = "search_logs")
public class SearchLog {
    @Id private String id;
    private String city;                               // wystarcza do statystyk
    private Double lat;                                // zaokrąglone, zob. niżej
    private Double lon;

    @Builder.Default
    @Indexed(expireAfter = "90d")                      // MongoDB usuwa rekord po 90 dniach
    private Instant searchedAt = Instant.now();
}
```

```java
// SearchLogService.java
private static double round2(double v) { return Math.round(v * 100) / 100.0; }   // ok. 1 km

searchLogRepository.save(SearchLog.builder()
        .city(city)
        .lat(round2(lat))
        .lon(round2(lon))
        .build());
```

Ponadto: zapisywać jeden rekord na wyszukiwanie, a nie dwa; usunąć `console.log` z `weather/page.tsx`; dodać
informację o przetwarzaniu lokalizacji i przekazywaniu jej do Open-Meteo i Nominatim. Jeśli historia per
użytkownik będzie kiedyś potrzebna, przechowywać `userId` tylko z określonym celem i terminem usunięcia.

---

### WA-04. Rejestracja ujawnia, czy nazwa lub e-mail są już w systemie (waga niska)

- Waga: niska. Kategoria: A07 Authentication Failures.
- Lokalizacja: `POST /auth/register`.
- Kod: `backend/src/main/java/weather/forecast/app/security/AuthController.java:34-37`.

**Opis.** Rejestracja zwraca różne komunikaty zależnie od tego, czy zajęta jest nazwa użytkownika, czy e-mail.
Pozwala to sprawdzić, czy dana osoba (adres e-mail) ma konto w serwisie:

```java
// AuthController.java
if (userRepository.existsByUsername(request.getUsername()))
    return ResponseEntity.badRequest().body(Map.of("message", "Nazwa użytkownika jest już zajęta"));
if (userRepository.existsByEmail(request.getEmail()))
    return ResponseEntity.badRequest().body(Map.of("message", "Email jest już zarejestrowany"));
```

Sprawdzono też logowanie. Spring Security zwraca ten sam błąd dla nieistniejącego konta i złego hasła oraz
wyrównuje czas odpowiedzi, więc logowanie nie ujawnia istnienia kont.

**Scenariusz wykorzystania.** `POST /auth/register` z adresem e-mail konta `user_a` i nową nazwą zwraca
`400 {"message":"Email jest już zarejestrowany"}`. Ten sam adres z dopiskiem `x` w nazwie skrzynki tworzy konto.
Brak limitu prób (WA-03) pozwala tak sprawdzić dowolnie długą listę adresów.

`[ZRZUT EKRANU: DWIE ODPOWIEDZI REJESTRACJI Z RÓŻNYMI KOMUNIKATAMI]`

**Skutek.** Potwierdzenie, że dana osoba korzysta z serwisu, i wybór kont do ataku na hasło. Przy aplikacji
pogodowej sama informacja o posiadaniu konta ma niewielką wartość, stąd waga niska.

**Rekomendacja.** Jeden ogólny komunikat dla obu przypadków i limit prób rejestracji z WA-03:

```java
if (userRepository.existsByUsername(request.getUsername())
        || userRepository.existsByEmail(request.getEmail())) {
    return ResponseEntity.badRequest().body(Map.of("message",
            "Nie udało się utworzyć konta. Jeśli masz już konto, zaloguj się."));
}
```

Zajętość samej nazwy użytkownika zawsze da się sprawdzić, bo nazwa musi być unikalna. Najważniejsze jest
nieujawnianie adresów e-mail.

---

### WA-06. Ochrona CSRF wyłączona, polega wyłącznie na domyślnym atrybucie `SameSite` (waga niska)

- Waga: niska. Kategoria: A01 Broken Access Control.
- Lokalizacja: konfiguracja Spring Security, ciasteczko `SESSION`.
- Kod: `backend/src/main/java/weather/forecast/app/security/SecurityConfig.java:34`,
  `backend/src/main/resources/application.properties` (brak ustawień ciasteczka).

**Opis.** Ochrona przed CSRF jest wyłączona z uzasadnieniem, że to API REST:

```java
// SecurityConfig.java
// Sesja oparta na ciasteczkach – CSRF zbędny po stronie REST API
.csrf(AbstractHttpConfigurer::disable)
```

To uzasadnienie jest błędne, bo uwierzytelnianie opiera się właśnie na ciasteczku sesji, które przeglądarka
dołącza automatycznie. Przed atakiem chroni obecnie tylko domyślna wartość `SameSite=Lax` ustawiana przez Spring
Session. Nikt jej świadomie nie skonfigurował, więc zmiana biblioteki lub konfiguracji może ją usunąć.

Ograniczenia tej ochrony:

- `SameSite` rozróżnia witryny (site), a nie pochodzenia (origin). Strony na `localhost:3000` i `localhost:8080`
  oraz strony z innych subdomen tej samej domeny są dla przeglądarki tą samą witryną i ciasteczko zostanie wysłane.
- `Lax` przepuszcza nawigację GET z obcej strony. `GET /v1/weather/today` zapisuje historię wyszukiwań, więc obca
  strona może dopisać zalogowanemu użytkownikowi dowolne lokalizacje i zafałszować statystyki.

Działania zmieniające stan, takie jak rejestracja i logowanie, przyjmują JSON (`@RequestBody`). Zwykły formularz
HTML z obcej strony nie wyśle poprawnego żądania, co dodatkowo ogranicza ryzyko. Wyjątkiem jest wylogowanie
(`POST /auth/logout`), które nie wymaga treści żądania.

**Scenariusz wykorzystania.**
1. W DevTools (zakładka Application → Cookies) ciasteczko `SESSION` ma atrybuty `HttpOnly` i `SameSite=Lax`.
2. Strona testowa na `http://localhost:5500` z formularzem POST na `http://localhost:8080/auth/logout` wylogowuje
   użytkownika, bo jest tą samą witryną. Ta sama strona otwarta z innej domeny nie wylogowuje.
3. Odnośnik `GET /v1/weather/today?lat=..&lon=..` otwarty z obcej strony dopisuje rekord w `search_logs`.

Strona testowa w załączniku E.

`[ZRZUT EKRANU: ATRYBUTY CIASTECZKA SESSION W DEVTOOLS]`
`[ZRZUT EKRANU: WYNIK WYLOGOWANIA ZE STRONY NA INNYM PORCIE]`

**Skutek.** Obecnie niewielki: wymuszone wylogowanie z tej samej witryny i dopisywanie fałszywych wyszukiwań.
Ryzyko wzrośnie, gdy pojawią się nowe akcje zmieniające stan (np. zmiana hasła).

**Rekomendacja.** Jawnie ustawić atrybuty ciasteczka sesji. Spring Boot przenosi te ustawienia także na
ciasteczko Spring Session:

```properties
# application.properties
server.servlet.session.cookie.same-site=strict
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true     # na produkcji (HTTPS); przeglądarki akceptują też http://localhost
```

Zmienić komentarz w `SecurityConfig`, tak aby wyjaśniał, na czym opiera się ochrona. Przy dodawaniu kolejnych
akcji zmieniających stan włączyć CSRF z tokenem (`CookieCsrfTokenRepository`) i przesyłać token w nagłówku
z frontendu. Wybrano `SameSite=Strict`, bo aplikacja nie potrzebuje sesji przy wejściu z linków zewnętrznych. Do
rozważenia przy wdrożeniu na Render: jeśli frontend i backend będą w różnych witrynach, ciasteczko `Strict` nie
zostanie wysłane i trzeba będzie przejść na tokeny CSRF.

---

### WA-17. Brak rejestrowania zdarzeń bezpieczeństwa (waga niska)

- Waga: niska. Kategoria: A09 Security Logging and Alerting Failures.
- Lokalizacja: cały backend.
- Kod: `backend/src/main/java/weather/forecast/app/security/SecurityConfig.java:51-53`,
  `backend/src/main/java/weather/forecast/app/security/AuthController.java`.

**Opis.** Backend nie zapisuje w logach żadnych zdarzeń bezpieczeństwa: udanych i nieudanych logowań, rejestracji,
odmów dostępu (`403`) ani prób dostępu bez sesji (`401`). Jedyny wpis to „Admin user seeded” przy starcie.
Spring Security publikuje zdarzenia uwierzytelniania, ale nic ich nie odbiera.

**Scenariusz wykorzystania.** Po 15 nieudanych logowaniach na `user_a` (WA-03) i dwóch żądaniach
`GET /v1/admin/stats` z sesją `user_a` (odpowiedź `403`) polecenie `docker compose logs app` nie pokazuje
żadnego wpisu o tych zdarzeniach.

`[ZRZUT EKRANU: LOGI BACKENDU BEZ WPISÓW PO NIEUDANYCH LOGOWANIACH I ODMOWACH DOSTĘPU]`

**Skutek.** Ataki z WA-01, WA-03 i WA-04 nie zostawiają śladu. Nie da się ich wykryć w trakcie ani zbadać po
fakcie, np. ustalić, czy doszło do naruszenia danych, które trzeba zgłosić do UODO.

**Rekomendacja.** Odbierać zdarzenia Spring Security i zapisywać je w logu, bez haseł:

```java
@Slf4j
@Component
class SecurityEventLogger {

    @EventListener
    public void onSuccess(AuthenticationSuccessEvent e) {
        log.info("AUTH_SUCCESS user={}", e.getAuthentication().getName());
    }

    @EventListener
    public void onFailure(AbstractAuthenticationFailureEvent e) {
        log.warn("AUTH_FAILURE user={} reason={}", e.getAuthentication().getName(),
                e.getException().getClass().getSimpleName());
    }
}
```

```java
// SecurityConfig.java
.exceptionHandling(ex -> ex
        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
        .accessDeniedHandler((req, res, e) -> {
            log.warn("ACCESS_DENIED user={} uri={}", req.getRemoteUser(), req.getRequestURI());
            res.setStatus(HttpStatus.FORBIDDEN.value());
        }))
```

Na produkcji logi przesyłać do centralnego systemu z alertem, np. po 10 nieudanych logowaniach na jedno konto
w ciągu minuty.

---

### WA-07. Kontrola dostępu do panelu administratora (waga informacyjna, kontrola działa)

- Waga: informacyjna. Kategoria: A01 Broken Access Control.
- Lokalizacja: `GET /v1/admin/stats`, strona `/admin`.
- Kod: `backend/src/main/java/weather/forecast/app/security/SecurityConfig.java:46`,
  `frontend/src/app/context/AuthContext.tsx:45-55`, `frontend/src/app/components/withAuth.tsx:29-34`.

**Opis.** Sprawdzono, czy zwykły użytkownik może dostać się do funkcji administratora. Backend pilnuje roli
poprawnie: reguła `.requestMatchers("/v1/admin/**").hasRole("ADMIN")` zwraca `403` dla zwykłego użytkownika i `401`
bez sesji. **Nie jest to podatność.**

Uwaga dotyczy frontendu. Dane użytkownika, w tym rola, są czytane z `localStorage` i nigdy nie są sprawdzane
z serwerem:

```tsx
// AuthContext.tsx
useEffect(() => {
  const stored = localStorage.getItem("weather_user");
  if (stored) setUser(JSON.parse(stored));   // rola z localStorage, bez sprawdzenia w /auth/me
  ...
}, []);
```

Ochrona strony w `withAuth` działa więc tylko w przeglądarce. Zmiana `role` na `ADMIN` w `localStorage` otwiera
szkielet panelu, ale dane i tak nie przychodzą, bo backend odmawia. Po wygaśnięciu sesji (30 min) interfejs nadal
pokazuje użytkownika jako zalogowanego.

**Scenariusz sprawdzenia.**

| Żądanie | Oczekiwany kod | Wynik |
|---|---|---|
| `GET /v1/admin/stats` bez ciasteczka | 401 | [wynik] |
| `GET /v1/admin/stats` z sesją `user_a` | 403 | [wynik] |
| `GET /v1/admin/stats` z sesją `admin` | 200 | [wynik] |
| `localStorage.weather_user.role = "ADMIN"` jako `user_a`, wejście na `/admin` | szkielet panelu, komunikat „Brak dostępu” | [wynik] |

`[ZRZUT EKRANU: ODPOWIEDZI 401 I 403 W REPEATERZE]`
`[ZRZUT EKRANU: PANEL /admin PO ZMIANIE ROLI W localStorage – KOMUNIKAT „Brak dostępu”]`

**Rekomendacja.** Przy starcie aplikacji pobierać dane użytkownika z serwera zamiast ufać `localStorage`:

```tsx
// AuthContext.tsx
useEffect(() => {
  fetch(`${SPRING_URL}/auth/me`, { credentials: "include" })
    .then((res) => (res.ok ? res.json() : null))
    .then((u: User | null) => {
      setUser(u);
      if (u) localStorage.setItem("weather_user", JSON.stringify(u));
      else localStorage.removeItem("weather_user");
    })
    .catch(() => setUser(null))
    .finally(() => setIsLoading(false));
}, []);
```

Utrzymać zasadę, że każdy nowy endpoint administracyjny trafia pod `/v1/admin/**`. Dodać test (MockMvc), który
sprawdza `401` i `403`, aby przyszła zmiana konfiguracji nie otworzyła panelu.

---

## 10. Załączniki (część Osoby A)

Przekazywane osobno, w zaszyfrowanym archiwum, z hasłem podanym innym kanałem:

- Załącznik A. WA-01: żądania logowania hasłem domyślnym i pustym, kroki uruchomienia obu wariantów.
- Załącznik B. WA-02: pełna sekwencja żądań z wartościami ciasteczka `SESSION` przed i po logowaniu.
- Załącznik C. WA-05: żądania rejestracji dla każdego przypadku z tabeli i odpowiedzi.
- Załącznik D. WA-16: zamaskowany rekord z `search_logs`, zapytanie `mongosh`.
- Załącznik E. WA-06: kod strony testowej wysyłającej żądanie wylogowania.
- Załącznik F. WA-03, WA-07, WA-17: żądania z Intrudera lub skryptu `curl`, odpowiedzi, fragment logów.
