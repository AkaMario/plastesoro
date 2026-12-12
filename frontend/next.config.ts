import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Las zonas por rol (/app, /driver, /p2, /b2b, /admin) son apps de cliente detrás de la sesión:
    // la guardia no pinta la página hasta saber quién entra, así que no hay navegación instantánea
    // que validar. Solo se validan los segmentos que exporten `instant` explícitamente.
    instantInsights: { validationLevel: "manual-warning" },
  },
};

export default nextConfig;
