# AguaFix III: alcance local y coordinación

Este documento sustituye las instrucciones del segundo parcial para esta copia.
No crear recursos AWS manualmente en la consola: los recursos de esta entrega
corresponden al repositorio Terraform de Santiago y Roa.

## Trabajo realizado por Ness

1. Contrato de endpoints, respuestas y carga de imagen para el front.
2. `GET /` con estado y versión configurable mediante `APP_VERSION`.
3. Login con JWT, consulta de perfil y protección de creación de reportes.
4. POST/GET por entidad; usuarios con listado administrativo y sin hashes.
5. CORS compartido con pruebas, validaciones de integración y documentación.

Se conserva el historial de AguaFix II y cada avance nuevo se guarda en un
commit parcial antes de pasar al siguiente. Consultar `git log --oneline`.
El remoto configurado es:

```text
https://github.com/NessXx18/Examen-Parcial---Agua-Fix-III.git
```

No se ha ejecutado push, Terraform, publicación en Docker Hub ni despliegue AWS.

## Configuración privada

Crear `.env` a partir de `.env.example`; completar DB, SMTP, S3 y `JWT_SECRET`.
La clave JWT debe ser aleatoria, privada y tener al menos 32 bytes; por ejemplo,
generar 48 bytes con el comando de README. Nunca utilizar una clave de ejemplo
compartida. Los comandos de migración no requieren JWT: su configuración de
autenticación se carga únicamente al iniciar los módulos de la API.

`CORS_ORIGIN` es una lista de orígenes exactos separados por comas, sin rutas ni
barra final. Producción debe usar el origen real del front. Se permiten
Authorization, Content-Type y preflight OPTIONS; no se usan cookies de sesión.
La URL de desarrollo del front no debe quedar en su compilación de producción.

`ADMIN_USER_IDS` autoriza solo los IDs que el equipo haya verificado como
cuentas propias existentes. Vacío impide listar usuarios. No autorizar un ID
antes de registrar y verificar la cuenta que le corresponde. No hay privilegios
administrativos por correo ni por un campo enviado al registro.

Las credenciales heredadas no se copiaron desde el `.env` de AguaFix II. Las
pruebas usan valores efímeros y servicios aislados. La `.gitignore` excluye
también variables/estado Terraform y llaves privadas.

## Coordinación con infraestructura

- Pasar a Santiago los nombres de variables de `.env.example`; los valores
  reales se entregan por un medio privado, no en archivos versionados.
- S3 devuelve URLs de objetos permanentes. La política de lectura y los permisos
  de escritura los debe aprovisionar Terraform; no aplicarlos desde la consola.
- El SDK de S3 admite variables AWS o credenciales del rol de EC2. Las temporales
  requieren `AWS_SESSION_TOKEN`. Respetar las limitaciones del laboratorio.
- Roa debe publicar esta nueva API antes de arrancar EC2, completar el workflow
  SSH y dar acceso al puerto 80. El Compose heredado sigue publicado en loopback.
- El `user_data` debe preparar también `JWT_SECRET`, su vigencia y el origen
  definitivo del front junto con el resto de configuración privada.
- Si se usa HTTP para la API, publicar el front en un esquema compatible o
  configurar HTTPS para ambos; el navegador bloquea HTTP desde un front HTTPS.
- Con proxy inverso, revisar cómo se obtiene la IP del cliente para el límite
  de solicitudes. Confiar solo en los proxies realmente usados por el equipo.

## Limitaciones conocidas del flujo heredado

El correo se envía después de guardar el reporte. Si SMTP falla, el reporte
puede existir aunque la respuesta sea 500. Revisar el listado antes de repetir.
Cerrar sesión en el front elimina el token local, pero no revoca los tokens ya
emitidos. Vencen según `expiresIn`; no se implementó refresh token.
No se agregó una relación usuario-reporte ni un endpoint de reparación.

## Validación y video de equipo

Primero ejecutar las verificaciones de `docs/VERIFICACION.md`. Después de la
integración de los demás integrantes, ensayar y grabar en este orden:

1. Santiago: `terraform apply` y outputs IP/URL.
2. Ness: modificar la versión de respuesta, hacer commit y push a `main`.
3. Roa: Actions en verde con publicación y despliegue.
4. Roa: Docker Hub con la imagen actualizada.
5. Ness: cambio visible en `http://<hostname-noip>/`.
6. Miguel y Jorge: login, reporte con foto y listado; mostrar objeto S3 y correo.
7. Santiago: `terraform destroy` al finalizar todas las evidencias.

Completar los enlaces de los tres repositorios, imagen, API y video, y los
nombres y matrículas de los cinco integrantes. No mostrar secretos en pantalla.
