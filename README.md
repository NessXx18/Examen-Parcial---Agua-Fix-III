# AguaFix III API

Parte de Ness para el tercer parcial, a partir del historial de AguaFix II.
NestJS + PostgreSQL + TypeORM con `synchronize: false`, migraciones, fotos en
S3 y notificación por correo con nodemailer.

Repositorio configurado: https://github.com/NessXx18/Examen-Parcial---Agua-Fix-III.git
El trabajo se entrega en local; configurar `origin` no implica publicar en GitHub.

## Documentación del equipo

- [Contrato para Miguel y Jorge](docs/CONTRATO_API.md).
- [Pendientes de Santiago, Roa, Miguel y Jorge: cinco commits por persona](docs/PENDIENTES_EQUIPO.md).
- [Configuración, verificación y alcance de entrega](ENTREGA.md).
- [Resultados de verificación local](docs/VERIFICACION.md).

## Arranque local

Requiere Node.js 22 y PostgreSQL. No se incluyeron secretos del proyecto anterior.

```powershell
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Completar `.env` con los valores locales de PostgreSQL, AWS y SMTP. Guardar la
clave recién generada en `JWT_SECRET`; nunca subirla a Git ni colocarla en el front.
Configurar `CORS_ORIGIN` con el origen exacto del front; por ejemplo,
`http://localhost:5173` durante desarrollo. Para producción usar el origen real.

```powershell
npm run migration:run
npm run start:dev
```

## Endpoints

| Método | Ruta | Acceso |
| --- | --- | --- |
| GET | `/` | Público: servicio, estado y versión |
| POST | `/auth/register` | Público: registro |
| POST | `/auth/login` | Público: usuario, `accessToken`, `tokenType`, `expiresIn` |
| GET | `/auth/me` | Bearer JWT |
| POST | `/users` | Público: alias del registro |
| GET | `/users` | Bearer JWT y cuenta administrativa |
| POST | `/reports` | Bearer JWT y foto obligatoria en `photo` |
| GET | `/reports` | Público: reportes con URLs de imagen |

El login conserva los campos del usuario de AguaFix II y agrega el token. La
creación de reportes requiere ahora `Authorization: Bearer <accessToken>`.
Credenciales incorrectas responden 401. El registro sigue respondiendo 201;
los correos repetidos responden 409. Ninguna respuesta incluye contraseñas o hashes.

La sesión dura 900 segundos por defecto, configurable con
`JWT_EXPIRES_IN_SECONDS`. `ADMIN_USER_IDS` está vacío por defecto. Para autorizar
el listado administrativo, registrar primero una cuenta controlada por el equipo,
verificar su ID real y agregarlo a esa variable del servidor. Reiniciar la API
al cambiar variables. El registro público no acepta roles ni IDs elegidos.

## Pruebas

```powershell
npm test
npm run test:postgres
```

`npm test` compila y verifica HTTP, JWT, permisos, validaciones, configuración,
CORS, límite de login, multipart, S3 y correo con servicios externos simulados.
También arranca los módulos reales de Nest con una conexión de datos sustituida.
No requiere `.env` ni credenciales reales.

`npm run test:postgres` requiere Docker activo. Crea un PostgreSQL 16 temporal,
con puerto local y contraseña aleatoria; verifica migraciones, conservación de
datos, URLs, usuarios, hashes y registros concurrentes; elimina el contenedor al
terminar. No se conecta a la base del proyecto.

## Docker y siguiente integración

Se conserva el Dockerfile de dos etapas con `node:22-alpine`, ejecución como
usuario `node` y comando `node dist/main`. Compose conserva PostgreSQL y aplica
las migraciones antes de iniciar la API. La imagen heredada en Docker Hub aún
no incluye estos cambios hasta que el equipo publique esta versión.

El workflow heredado publica la imagen con tag `latest` al hacer push a `main`.
Roa debe agregar el despliegue SSH. Santiago implementará Terraform; Miguel y
Jorge implementarán el front en otro repositorio. Ver sus tareas en el enlace
anterior. La exposición por puerto 80, No-IP y la infraestructura AWS no forman
parte del trabajo local de Ness.

Para pruebas manuales importar
`postman/AguaFix-III.postman_collection.json`. Completar `testPassword`, ejecutar
registro y login, y seleccionar una foto local antes de crear el reporte.
Postman guarda el JWT del login en `accessToken`; en otros clientes importadores,
si el script no se conserva, copiarlo a esa variable manualmente. Para el listado
administrativo usar `adminAccessToken` de una cuenta autorizada.
