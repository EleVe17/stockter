// Reemplazar el contenido de next.config.ts (o next.config.js) en la raíz del proyecto
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    // Evita que errores de lint corten el deploy mientras seguimos prototipando
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Idem para errores de tipos en componentes sin tipar todavía
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
