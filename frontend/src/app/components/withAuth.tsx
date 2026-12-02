"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, UserRole } from "@/app/context/AuthContext";

interface WithAuthProps {
  allowedRoles?: UserRole[];
}
//Higher Order Component (HOC) - funkcja przyjmująca komponent i zwracająca
//nowy komponent z dodaną logiką ochrony dostępu opartą na roli użytkownika.
export function withAuth<T extends object>(
  WrappedComponent: React.ComponentType<T>,
  { allowedRoles }: WithAuthProps = {}
) {
  return function ProtectedPage(props: T) {
    //Pobieramy aktualny stan autoryzacji z kontekstu
    const { user, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
      if (isLoading) return;
      //Użytkownik niezalogowany - przekieruj na stronę logowania
      if (!user) {
        router.replace("/login");
        return;
      }

      if (allowedRoles && !allowedRoles.includes(user.role)) {
      //Użytkownik zalogowany ale z nieodpowiednią rolą -
      //przekieruj na stronę właściwą dla jego roli.
      //Zapobiega to np. wejściu zwykłego usera na panel admina
        router.replace(user.role === "ADMIN" ? "/admin" : "/weather");
      }
    }, [user, isLoading, router]);

    if (isLoading || !user) {
      return (
        <div className="loading-screen">
          <span className="loading-icon">⛅</span>
          <p>Ładowanie...</p>
        </div>
      );
    }

    if (allowedRoles && !allowedRoles.includes(user.role)) {
      return null; 
    }

    return <WrappedComponent {...props} />;
  };
}
