# Verificación local de la parte de Ness — AguaFix III

Fecha: 29 de noviembre de 2026, zona America/Mexico_City.
Base conservada: commit `af81517` de AguaFix II.

## Resultados

- Compilación NestJS correcta en Windows (Node 24.14.1) y dentro de la imagen
  `node:22-alpine` (Node 22.23.5, versión requerida para Docker).
- 25 pruebas aprobadas en Windows y 25 dentro de la etapa de compilación Docker,
  usando las dependencias Linux de esa imagen. Las pruebas se montaron en modo
  de solo lectura; no se requirieron credenciales reales ni `.env`.
- Aplicación completa de Nest: registro, login con JWT, perfil, creación de
  reporte y listado, con adaptadores externos sustituidos.
- JWT: validación de firma, algoritmo, emisor, audiencia, expiración e identidad;
  rechazo de tokens alterados, vencidos y sin Bearer antes de producir efectos.
- Usuarios: alias POST por entidad, GET administrativo, correo normalizado,
  rechazo de privilegios enviados por el cliente y respuestas sin hashes.
- Validación de nombres/correos y límite de 72 bytes UTF-8 para contraseñas.
- CORS: preflight OPTIONS con Authorization y Content-Type, origen permitido,
  ausencia de permiso para origen ajeno y rechazo de configuraciones inválidas.
- Helmet y límite de cinco intentos de login por minuto comprobados con los
  módulos reales de la aplicación.
- Multipart: foto obligatoria, tipos y firmas de imagen, límite de 5 MiB,
  errores 400/413/502 y orden S3 → persistencia → correo, con servicios simulados.
- PostgreSQL 16 real en contenedor temporal: migraciones inicial y de fotos,
  conservación de datos del parcial anterior, URLs de imagen, reejecución,
  usuarios con bcrypt, SELECT sin hashes y alta concurrente con respuesta 409.
  La reversión conserva los reportes y usuarios. Contenedor eliminado al terminar.
- Imagen de producción local `aguafix-iii-local:ness` construida correctamente.
  Usuario `node`, comando `node dist/main`, JWT y migraciones compiladas presentes.
  Verificada la ausencia de `.env`, `compose.yaml`, `.git` y `@nestjs/testing`.
- Colección AguaFix III: JSON y sintaxis de sus scripts validados (9 peticiones).
- `git diff --check` correcto. Exclusión de `.env`, tfvars, estados y llaves
  comprobada. El directorio original AguaFix II conserva su estado sin cambios.

## Reproducción

```powershell
npm ci
npm test
npm run test:postgres
docker build --tag aguafix-iii-local:ness .
docker build --target build --tag aguafix-iii-tests:ness .
$testsPath = Join-Path (Get-Location).Path 'test'
docker run --rm --mount "type=bind,source=$testsPath,target=/app/test,readonly" --workdir /app aguafix-iii-tests:ness node --test 'test/*.test.cjs'
```

La prueba PostgreSQL usa contraseña aleatoria y puerto efímero publicado solo
en loopback. No usa la base existente del equipo. Docker Desktop se inició para
las comprobaciones; las imágenes construidas permanecen disponibles localmente.
Se cerró la prueba redundante que compilaba sobre el directorio Windows completo
por su lentitud; la verificación Node 22 completada usó la etapa build aislada.

## Avisos de dependencias observados

`npm audit` reportó cuatro entradas moderadas en el árbol heredado:
`@nestjs/cli`, `typeorm`, `glob` y `minimatch`; cero altas y cero críticas en esa
consulta. Las entradas se originan en dos avisos sobre glob/minimatch, no en JWT:

- [glob: cancelación de recorrido](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4).
- [minimatch: amplificación de patrones](https://github.com/advisories/GHSA-g3hv-75wg-m249).

La remediación automática propuesta por npm cambia versiones mayores de CLI y
TypeORM. La actualización requiere un trabajo de compatibilidad y migraciones
antes de publicar; se registra como pendiente de la base existente. No ejecutar
`npm audit fix --force` sin revisar esos cambios. Estos resultados no equivalen
a una auditoría integral ni prueban explotabilidad desde los endpoints.

## Pendiente de integración del equipo

Esta copia solo contiene la implementación local de Ness. Todavía deben
comprobarse con las cuentas y recursos reales: Terraform apply/destroy, No-IP,
publicación en el nuevo repositorio/Docker Hub, despliegue SSH, front publicado,
objeto accesible en S3, recepción SMTP y video final. S3 y correo están simulados
en las pruebas automatizadas. No se ha ejecutado push ni se ha desplegado AWS.

Ver [pendientes por integrante](PENDIENTES_EQUIPO.md) y [contrato API](CONTRATO_API.md).
