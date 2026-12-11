import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  // Al recibir SIGTERM (Render apaga el contenedor viejo), Nest termina las peticiones
  // en curso y cierra conexiones antes de salir: nadie ve errores durante el despliegue.
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`API de Plastesoro escuchando en el puerto ${port}`);
}

bootstrap();
