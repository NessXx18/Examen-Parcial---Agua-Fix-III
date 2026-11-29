import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { envs } from './config/envs';

export function parseCorsOrigins(value: string): string[] {
  const origins = [...new Set(value.split(',').map((origin) => origin.trim()).filter(Boolean))];
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGIN debe contener orígenes HTTP/HTTPS válidos separados por comas.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || origin !== url.origin) {
      throw new Error('CORS_ORIGIN debe contener orígenes exactos, sin rutas, credenciales ni barra final.');
    }
  }
  return origins;
}

// La aplicación y las pruebas de integración usan la misma configuración HTTP.
export function configureApp(app: INestApplication): void {
  const origins = parseCorsOrigins(envs.corsOrigin);
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  if (origins.length) {
    app.enableCors({
      origin: origins,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      credentials: false,
      optionsSuccessStatus: 204,
      maxAge: 600,
    });
  }
}
