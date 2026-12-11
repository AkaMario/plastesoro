"use client";
// Mientras el driver tiene la app abierta y está disponible o en ruta, reporta su posición cada 30 s
// (PATCH /users/:id/location). Sin permiso de ubicación no reporta nada.
import { useEffect } from "react";
import { api } from "@/lib/api";
import { useUsuario } from "@/lib/sesion";

export default function ReporteGps() {
  const u = useUsuario();
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    let vigente = true;
    const reportar = () =>
      navigator.geolocation.getCurrentPosition(
        (p) => {
          if (vigente) void api.patch(`/users/${u.id}/location`, { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => {});
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 20000 },
      );
    reportar();
    const t = window.setInterval(reportar, 30000);
    return () => {
      vigente = false;
      window.clearInterval(t);
    };
  }, [u.id]);
  return null;
}
