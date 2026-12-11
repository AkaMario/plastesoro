import { Controller, Get } from '@nestjs/common';

const INICIADO = new Date().toISOString();

/**
 * Salud del servicio. Render lo usa como health check: solo pasa el tráfico al contenedor
 * nuevo cuando este endpoint responde 200, así el despliegue no tumba el backend.
 * No consultes aquí la base de datos: si Supabase tarda, Render reiniciaría el servicio.
 */
@Controller('health')
export class SaludController {
  @Get()
  salud() {
    return {
      status: 'ok',
      // Render define RENDER_GIT_COMMIT; en CI se pasa GIT_COMMIT.
      commit: process.env.RENDER_GIT_COMMIT ?? process.env.GIT_COMMIT ?? 'local',
      iniciado: INICIADO,
      uptimeSeg: Math.round(process.uptime()),
    };
  }
}
