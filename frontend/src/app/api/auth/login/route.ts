import { NextRequest, NextResponse } from "next/server";

const SPRING_URL = process.env.SPRING_API_URL ?? "http://localhost:8080";
//API Route Next.js działająca jako warstwa pośrednia (proxy) między
//przeglądarką a Spring Boot. Konieczna ze względu na ograniczenia
//polityki CORS przy komunikacji między localhost:3000 a localhost:8080.
export async function POST(req: NextRequest) {
  //Odczytujemy dane logowania przesłane z formularza
  const body = await req.json();

  //Przekazujemy żądanie do Spring Boot - serwer weryfikuje dane
  //i w przypadku sukcesu zwraca ciasteczko sesji JSESSIONID
  const springRes = await fetch(`${SPRING_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await springRes.text();

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    if (!springRes.ok) {
      return NextResponse.json({ message: text }, { status: 401 });
    }
    return NextResponse.json({ message: "Zalogowano" }, { status: 200 });
  }

  if (!springRes.ok) {
    const msg =
      (data as Record<string, string>)?.message ?? "Zły login lub hasło";
    return NextResponse.json({ message: msg }, { status: 401 });
  }

  const response = NextResponse.json(data);
  //Przepisujemy nagłówek Set-Cookie ze Spring Boot
  //do odpowiedzi Next.js. Dzięki temu przeglądarka zapisuje JSESSIONID
  //i dołącza go do kolejnych zapytań do backendu
  const setCookie = springRes.headers.get("set-cookie");
  if (setCookie) response.headers.set("set-cookie", setCookie);

  return response;
}
