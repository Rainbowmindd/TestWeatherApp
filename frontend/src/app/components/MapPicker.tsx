"use client";

import { useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";

import "leaflet/dist/leaflet.css";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: "/leaflet_markers/marker-icon-2x.png",
  iconUrl: "/leaflet_markers/marker-icon.png",
  shadowUrl: "/leaflet_markers/marker-shadow.png",
});

//Komponent interaktywnej mapy oparty na bibliotece React-Leaflet.
//Umożliwia użytkownikowi wybór dowolnej lokalizacji przez kliknięcie.
export default function MapPicker({
  onLocationSelected,
}: {
  onLocationSelected: (lat: number, lon: number) => void;
}) {
  //Pozycja markera na mapie - aktualizowana natychmiast przy kliknięciu
  const [position, setPosition] = useState<[number, number] | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function LocationMarker() {
    //Hook nasłuchujący na zdarzenia mapy Leaflet
    useMapEvents({
      click(e) {
        const { lat, lng } = e.latlng;
        setPosition([lat, lng]); // marker przesuwa się od razu

        // Anuluj poprzedni timer
        if (debounceTimer.current) {
          clearTimeout(debounceTimer.current);
        }

        // Zapytanie do API dopiero po 500ms od ostatniego kliknięcia
        debounceTimer.current = setTimeout(() => {
          onLocationSelected(lat, lng);
        }, 500);
      },
    });
    //Renderujemy marker tylko gdy użytkownik wybrał lokalizację
    return position === null ? null : <Marker position={position} />;
  }

  return (
    <MapContainer
      center={[52.0, 19.0]}
      zoom={5}
      style={{ width: "100%", height: "400px", borderRadius: "12px" }}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <LocationMarker />
    </MapContainer>
  );
}
