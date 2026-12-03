# Despliegue AguaFix III · Roa

API oficial: NessXx18/Examen-Parcial---Agua-Fix-III. No integrar a main ni ejecutar
Terraform sin coordinar con el equipo. Publicar primero la imagen inicial usando
el workflow existente, con ENABLE_EC2_DEPLOY desactivado.

## Preparar Actions y EC2

Secrets: DOCKER_USER, DOCKER_PASSWORD (token Docker Hub), EC2_HOST, EC2_SSH_KEY.
Variables: EC2_SSH_USER, EC2_KNOWN_HOSTS, NOIP_HOSTNAME, IMAGE_PLATFORM
(linux/amd64 por defecto; confirmar AMI con Santiago), DEPLOY_RUNNER_LABELS
(array JSON de etiquetas, por ejemplo ["self-hosted","linux","aguafix-deploy"]).
Usar un runner aislado con acceso acordado a 22. Si se usa runner hospedado,
acordar salida fija y Security Group antes de activarlo. No abrir 22 a todo Internet.
Obtener clave pública SSH mediante un canal independiente (SSM/consola de Santiago),
comparar huella y cargar known_hosts completo. No confiar solo en ssh-keyscan.
Habilitar ENABLE_EC2_DEPLOY=true únicamente al completar esas comprobaciones.
El environment production permite las reglas de aprobación acordadas por el equipo.

EC2 dedicada Ubuntu 24.04: /opt/aguafix/.env con modo 0600 desde SSM SecureString,
Compose y Nginx preparados por infraestructura. Usuario de despliegue con sudo -n
para el script; este acceso equivale a control del servidor, usar llave exclusiva.
Imagen pública de Docker Hub; para repositorio privado preparar login de lectura en
EC2 fuera de Git. Docker Hub no recibe credenciales SMTP, S3 o JWT.

## Verificar

`node test/verify-compose.cjs` construye una imagen local y levanta un proyecto de
prueba aleatorio. Comprueba GET /, ambas migraciones, DB sin puerto publicado y
registro/login con el mismo volumen tras recrear API. Elimina solo su pila temporal.
`npm test` verifica la API y que una versión incorrecta haga fallar la comprobación.

Cada publicación añade latest y el SHA completo. El job dependiente usa el digest
devuelto por Buildx; el servidor compara la imagen del contenedor con ese digest.
deployment.env, generado por release, sobrescribe AGUAFIX_IMAGE y APP_VERSION
del .env privado. GET / debe devolver el SHA del despliegue, aunque .env contenga
una versión vieja. La comprobación por No-IP tiene 12 intentos de 5 s con pausas
de 5 s. Un fallo deja Actions en rojo y requiere revisar la etapa; no revierte
migraciones automáticamente. La cola de producción conserva hasta 100 pendientes.

## Recuperación preservando PostgreSQL

Antes de cambiar de versión, realizar respaldo con el procedimiento de Ness y
revisar si sus migraciones permiten regresar a la imagen previa. Un rollback de
imagen no revierte esquema. Si es incompatible, usar el respaldo y procedimiento
de migraciones acordado. No usar `down -v`, `volume rm` ni cambiar el nombre del
proyecto aguafix-production.

Cada intento conserva compose y deployment.env anteriores en
/opt/aguafix/releases/<SHA>/previous (directorios privados del servidor).
Si falla antes de crearlos, no se llegó a ejecutar up; revisar la configuración.
Después de revisar compatibilidad, como administrador y sin otro workflow activo:

```bash
cd /opt/aguafix
previous=/opt/aguafix/releases/<SHA-fallido>/previous
docker compose --project-directory /opt/aguafix --env-file .env --env-file "$previous/deployment.env" -f "$previous/compose.prod.yaml" config --quiet
docker compose --project-directory /opt/aguafix --env-file .env --env-file "$previous/deployment.env" -f "$previous/compose.prod.yaml" pull
docker compose --project-directory /opt/aguafix --env-file .env --env-file "$previous/deployment.env" -f "$previous/compose.prod.yaml" up -d --wait --wait-timeout 180
install -m 0600 "$previous/deployment.env" deployment.env
install -m 0640 "$previous/compose.prod.yaml" compose.prod.yaml
```

Comprobar GET / local y por dominio, digest y login del registro de prueba.
Una reejecución del mismo SHA se detiene para no sobrescribir la evidencia anterior;
antes de reintentar, revisar/recuperar y archivar el directorio del intento fallido.

## Evidencia pendiente con el equipo

Demostrar push autorizado a main → Actions verde → tags/digest Docker Hub →
SHA visible en No-IP. Validar con Miguel/Jorge registro, login, reporte con foto,
listado; con Santiago/Ness objeto reports/ en S3, correo, CORS y límites detrás
del proxy. Capturar evidencia antes del destroy de Santiago. Mantener .env,
llaves, credenciales, tfvars, planes y estados fuera de Git y del video.

Fuentes: [concurrencia Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency),
[Compose y arranque](https://docs.docker.com/compose/how-tos/startup-order/).
