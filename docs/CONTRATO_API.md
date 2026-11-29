# AguaFix III: contrato de integración

Responsable de la API: Ness. Base: AguaFix II; se conservan PostgreSQL,
TypeORM, las migraciones existentes, S3 y el correo de notificación.

Este documento define el contrato objetivo del tercer parcial. Los commits
posteriores a este documento implementan y verifican los cambios descritos.

## Dirección y formatos

- Desarrollo: `http://localhost:3000`, únicamente en configuración local.
- Producción: `http://<hostname-noip>`; Roa entrega el hostname definitivo.
- Sin prefijo `/api`. El front centraliza la URL base en una variable de entorno.
- JSON para usuarios y autenticación; `multipart/form-data` para reportes.
- Identificadores numéricos. Las contraseñas y hashes nunca forman parte de una respuesta.
- No se agregan entidades nuevas ni se requieren cambios de esquema.

## Matriz de endpoints

| Entidad / función | Método y ruta | Acceso | Respuesta correcta |
| --- | --- | --- | --- |
| Estado y versión | `GET /` | Público | 200, `{ service, status, version }` |
| Crear usuario | `POST /auth/register` | Público | 201, usuario sin contraseña |
| Crear usuario (alias por entidad) | `POST /users` | Público | 201, mismo contrato de registro |
| Listar usuarios | `GET /users` | JWT de administrador | 200, arreglo de usuarios sin contraseña |
| Iniciar sesión | `POST /auth/login` | Público | 201, usuario más token y vigencia |
| Consultar sesión | `GET /auth/me` | JWT | 200, usuario sin contraseña |
| Crear reporte | `POST /reports` | JWT | 201, reporte con URL de imagen |
| Listar reportes | `GET /reports` | Público | 200, arreglo de reportes |

Usuarios y reportes son las dos entidades existentes. Las fotos pertenecen
a los reportes; no se solicita una foto en el registro de usuario.
El listado de usuarios es una función administrativa, no un directorio público
de ciudadanos. El front ciudadano debe mostrar la lista de reportes.

## Registro: Miguel

`POST /auth/register` (también `POST /users`):

```json
{
  "name": "Ciudadano de ejemplo",
  "email": "ciudadano@example.com",
  "password": "<contraseña elegida por el usuario>",
  "isNotificationEnabled": true
}
```

`isNotificationEnabled` es opcional y por defecto es `true`.
Nombre: 1 a 100 caracteres; correo: válido, hasta 150 caracteres;
contraseña: 6 a 72 bytes UTF-8 (límite de bcrypt). Correo normalizado a minúsculas.
Un correo repetido responde 409. Los campos adicionales se descartan;
enviar `role`, `isAdmin` o `id` no concede privilegios.

La respuesta contiene `id`, `name`, `email`, `isNotificationEnabled`.
El registro no inicia sesión automáticamente: llamar a login después.

## Login y sesión: Miguel

`POST /auth/login` recibe `{ "email", "password" }`. Su respuesta conserva
los campos del usuario que devolvía AguaFix II y agrega:

```json
{
  "id": 1,
  "name": "Ciudadano de ejemplo",
  "email": "ciudadano@example.com",
  "isNotificationEnabled": true,
  "accessToken": "<JWT firmado por la API>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

`expiresIn` se expresa en segundos. La API firma y verifica tokens con HS256,
emisor `aguafix-api` y audiencia `aguafix-front`. El token no contiene contraseña.
Credenciales incorrectas responden 401. El login conserva el límite de 5
intentos por minuto e IP; el límite global existente es 60 peticiones por minuto.

Enviar el token en las rutas protegidas:

```http
Authorization: Bearer <accessToken>
```

`GET /auth/me` permite recuperar el usuario actual. Un token faltante, alterado
o vencido responde 401. Al recibir 401, el front limpia su sesión y pide login.
No hay refresh token ni endpoint de logout: el front elimina el token al salir;
un token ya emitido sigue siendo válido hasta vencer. Mantenerlo en memoria
para este front y pedir login después de recargar evita guardarlo permanentemente.

El acceso administrativo se configura en el servidor mediante `ADMIN_USER_IDS`:
lista de IDs separados por comas de cuentas ya registradas y controladas por el
equipo. Por defecto no hay administradores. No se asignan privilegios por un
correo enviado al registrarse. Nunca incluir la clave JWT en variables del front.

## Crear reportes: Jorge

`POST /reports`, con Authorization y un `FormData`:

| Campo | Tipo | Restricción |
| --- | --- | --- |
| `address` | Texto | Obligatorio, hasta 255 caracteres |
| `description` | Texto | Obligatorio |
| `severity` | Texto | `low`, `medium` o `high` |
| `reporterPhone` | Texto | Obligatorio, hasta 30 caracteres |
| `photo` | Archivo | Obligatorio, JPEG, PNG o WebP, hasta 5 MiB |

```javascript
const body = new FormData();
body.set('address', address);
body.set('description', description);
body.set('severity', severity);
body.set('reporterPhone', reporterPhone);
body.set('photo', file);
const response = await fetch(`${apiUrl}/reports`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${accessToken}` },
  body,
});
```

No fijar `Content-Type` manualmente: el navegador agrega el boundary multipart.
El archivo pasa por la API; el front no necesita credenciales AWS.

Respuesta: `id`, `address`, `description`, `severity`, `reporterPhone`,
`photoUrl`, `repairPhotoUrl`, `isResolved`, `createdAt`.
La foto se guarda en `reports/` en S3; después se persiste el reporte y se
envía la notificación a `MAINTENANCE_EMAIL`, conservando el flujo de AguaFix II.
El acceso real al objeto y el correo dependen de la configuración AWS/SMTP.

## Listado: Jorge

`GET /reports` devuelve un arreglo con los mismos campos. `photoUrl` y
`repairPhotoUrl` pueden ser `null` en registros anteriores. Mostrar un estado
sin imagen en ese caso. No se agrega un endpoint de reparación en esta etapa.

## Errores y CORS

Los errores siguen el formato NestJS `{ statusCode, message, error }`.
`message` puede ser texto o arreglo de mensajes de validación.

| Código | Acción del front |
| --- | --- |
| 400 | Mostrar errores de campos, formato de foto o foto faltante |
| 401 | Pedir login de nuevo |
| 403 | Informar que la cuenta no tiene permiso administrativo |
| 409 | Informar que el correo ya está registrado |
| 413 | Pedir una imagen de hasta 5 MiB |
| 429 | Pedir esperar antes de reintentar |
| 502 | Informar el fallo de carga a S3 |
| 500 | Mostrar un error general; verificar antes de repetir el alta |

Si falla SMTP después de guardar el reporte, la API puede responder 500 aunque
el reporte ya exista. Consultar el listado antes de repetir para evitar duplicados.

`CORS_ORIGIN` contiene los orígenes exactos permitidos, separados por comas,
sin rutas ni barra final. Admite `Authorization` y `Content-Type`, GET, POST y
preflight OPTIONS. Sin esta variable no se habilita CORS. No se usan cookies.
En producción front y API deben usar protocolos compatibles; un front HTTPS
no puede consumir la API HTTP directamente por el bloqueo de contenido mixto.

## Coordinación de infraestructura

- Ness entrega la API, este contrato y las pruebas locales.
- Santiago crea los recursos AWS con Terraform; incluye las variables que
  consume la API, incluida la clave JWT, sin escribir secretos en archivos versionados.
- Roa conserva Docker/Compose y completa publicación, despliegue SSH y No-IP.
- La API sigue escuchando en `PORT` (3000 por defecto). Roa resuelve el acceso
  por puerto 80 y el dominio; el Compose heredado solo expone en loopback.
- Las migraciones existentes se ejecutan antes del arranque; `synchronize: false`.
- No se versionan `.env`, `terraform.tfvars`, estados, claves SSH ni credenciales.

Referencia del diseño JWT: [autenticación de NestJS](https://docs.nestjs.com/security/authentication).
