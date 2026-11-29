# Pendientes del equipo después de la parte de Ness

Base disponible: API AguaFix III en el repositorio de Ness, con JWT, endpoints,
CORS y pruebas locales. Este archivo es el relevo de tareas; no indica que ya
estén implementadas. Cada integrante realiza al menos cinco commits parciales
con su propia identidad, verificando cada bloque antes del siguiente. Conservar
los commits al integrar ramas si se pide evidencia individual.

## Santiago — repositorio aguafix-infra

1. `chore(infra): inicializar terraform y variables`.
   Provider/versiones, variables, exclusiones y `terraform.tfvars.example` sin
   valores secretos. Validar `terraform init` y `terraform validate`.
2. `feat(infra): crear security group y key pair`.
   Puertos de la solución, SSH restringido y llave pública como entrada. No
   exponer PostgreSQL. No versionar la llave privada.
3. `feat(infra): crear bucket y permisos de imagenes`.
   S3, carga desde la API y lectura de `reports/*` según el diseño actual.
   Preferir rol EC2 si la cuenta/laboratorio lo permite.
4. `feat(infra): crear ec2 e integrar user data`.
   Instancia y conexión con las plantillas de Roa. Pasar configuración DB, SMTP,
   S3, `JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS`, `CORS_ORIGIN` y `ADMIN_USER_IDS`.
5. `feat(infra): agregar outputs y verificar apply destroy`.
   IP, URL y comando SSH. Documentar ciclo completo y contemplar la eliminación
   de objetos de prueba del bucket antes de `destroy`.

Entrega: infraestructura reproducible creada desde Terraform. Los `.tf` son
responsabilidad de Santiago; las plantillas de despliegue, de Roa.

## Roa — repositorios API e infraestructura

1. `feat(deploy): preparar compose de produccion` (API).
   Mantener imagen Docker Hub, PostgreSQL persistente, healthcheck, migraciones
   y reinicio. Incluir las nuevas variables privadas de autenticación.
2. `feat(deploy): automatizar arranque docker en ec2` (infra).
   Plantillas para instalar Docker/Compose, escribir configuración privada y
   arrancar servicios. API accesible por puerto 80; el Compose actual publica
   solamente en `127.0.0.1`. Coordinar con Miguel dónde se servirá el front.
3. `feat(deploy): actualizar dominio noip desde user data` (infra).
   Llamar a `https://dynupdate.no-ip.com/nic/update` con variables sensibles,
   comprobar el resultado y no imprimir contraseñas. El hostname se crea una
   vez en No-IP según el enunciado.
4. `ci(api): desplegar en ec2 despues de publicar imagen` (API).
   Extender `.github/workflows/docker-publish.yml`: SSH, `docker compose pull`
   y `docker compose up -d`. Usar `DOCKER_USER`, `DOCKER_PASSWORD`, `EC2_HOST`,
   `EC2_SSH_KEY`; verificar la identidad SSH del servidor.
5. `ci(api): verificar disponibilidad tras despliegue` (API).
   Comprobar `GET /` con reintentos acotados y fallo visible si no arranca.
   Documentar configuración de Secrets y recuperación. Con proxy, revisar IP
   cliente y límite de solicitudes con Ness.

Entrega: un push a main publica latest y actualiza el dominio sin actualización
manual por SSH. El workflow heredado aún solo construye/publica la imagen.

## Miguel — repositorio aguafix-front

1. `chore(front): inicializar react y estructura compartida`.
   React + Vite propuesto; navegación, estilos y carpetas acordados con Jorge.
2. `feat(front): configurar cliente api por entorno`.
   Variable de URL base y manejo común de respuestas. Producción apunta al
   dominio, sin `/api` y sin localhost. El front no recibe secretos de servidor.
3. `feat(front): implementar registro de usuarios`.
   `POST /auth/register`, nombre/correo/contraseña, validaciones y error 409.
   El registro no crea sesión automáticamente.
4. `feat(front): implementar login y cierre de sesion`.
   `POST /auth/login`: leer `accessToken`, `tokenType`, `expiresIn`; conservar
   token en memoria y enviar Authorization Bearer. `/auth/me` recupera perfil.
   Un 401 limpia la sesión. Logout elimina el token local.
5. `feat(front): integrar navegacion autenticada y publicacion`.
   Conectar pantallas de Jorge, estado de sesión vencida y compilación para
   publicación. Acordar alojamiento con Roa/Santiago: recursos AWS con Terraform.
   El origen público debe coincidir con `CORS_ORIGIN` y usar protocolo compatible.

Entrega: registro/login desde un front publicado que consume la API del dominio.
Contrato detallado: `docs/CONTRATO_API.md` del repositorio API.

## Jorge — repositorio aguafix-front

1. `feat(front): crear formulario de reportes`.
   Dirección, descripción, gravedad low/medium/high y teléfono con validaciones.
2. `feat(front): enviar reportes con fotografia`.
   Imagen obligatoria JPEG/PNG/WebP hasta 5 MiB, vista previa y `FormData` con
   campo `photo`. Enviar JWT; no fijar Content-Type multipart manualmente.
3. `feat(front): mostrar listado con imagenes`.
   `GET /reports`, información y `photoUrl`; soportar null en fotos antiguas,
   lista vacía y recarga del listado después del alta.
4. `fix(front): completar estados y experiencia movil`.
   Carga, errores 400/401/413/429/502 y prevención de dobles envíos.
   Si hay 500 después del alta, consultar listado antes de repetir por el riesgo
   heredado de fallo SMTP tras persistir el reporte.
5. `docs(entrega): preparar verificacion y guion del video`.
   Recorrido registro/login/foto/lista/S3/correo. Reunir enlaces y datos del
   equipo. Coordinar grabación; cada persona explica y verifica su parte.

Entrega: recorrido ciudadano completo con imágenes. El listado de usuarios es
administrativo: no publicarlo como directorio de ciudadanos ni asignarles fotos.

## Dependencias para integrar

1. Ness ya definió el contrato. Miguel inicializa el front y Jorge construye los
   reportes sobre esa base. Usar fixtures locales mientras llega el dominio.
2. Santiago inicia Terraform y Roa prepara plantillas/workflow en paralelo.
3. Publicar una primera imagen de esta versión antes de levantar EC2. Preparar
   el hostname No-IP, aplicar Terraform y configurar Secrets con los outputs.
4. Publicar el front y configurar su origen exacto en la API. Probar desde un
   navegador real contra el dominio: registro, login, foto, listado y correo.
5. Ensayar video completo. Hacer `destroy` solo después de capturar la evidencia.

Falta validar con las cuentas del equipo: Terraform, No-IP, despliegue SSH,
Docker Hub actualizado, front publicado, S3 y SMTP reales. No subir `.env`,
`terraform.tfvars`, estados, credenciales ni llaves privadas a ningún repositorio.
