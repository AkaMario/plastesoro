"use client";
// Ubicación del navegador con respaldo en Bocagrande (Cartagena) si no hay permiso o GPS.
import { useEffect, useState } from "react";

export const CARTAGENA = { lat: 10.3997, lng: -75.555 };

export function useUbicacion() {
  const [pos, setPos] = useState<{ lat: number; lng: number; real: boolean }>({ ...CARTAGENA, real: false });
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude, real: true }),
      () => {},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 },
    );
  }, []);
  return pos;
}

/** Redondea para que la clave de la consulta no cambie con cada metro. */
export const clavePos = (p: { lat: number; lng: number }) => `lat=${p.lat.toFixed(3)}&lng=${p.lng.toFixed(3)}`;
