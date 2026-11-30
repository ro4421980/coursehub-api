# Semana 16 · Evidencia final de CourseHub API

## Entrega

- **Instalación y configuración:** instrucciones del README raíz; copiar
  `.env.example` a `.env` y sustituir todos los valores de práctica por
  credenciales locales. Nunca versionar `.env`.
- **Ejecución:** `npm run start:dev`; para la práctica con base de datos,
  seguir `semana-15/README.md`.
- **Contrato:** `http://localhost:3000/docs`; OpenAPI JSON en
  `http://localhost:3000/docs/openapi.json`; API versionada bajo `/api/v1`.
- **Calidad:** `npm test`, `npm run test:e2e`, `npm run lint` y
  `npm run build`. GitHub Actions ejecuta estas verificaciones en push y pull
  request.
- **Cliente:** importar `semana-14/coursehub-postman.collection.json`.
- **Extensión:** probar el evento `ping`/`pong` de la semana 15.
- **Imagen:** construir con
  `docker build -f semana-15/Dockerfile -t coursehub-api .`.

## Límites conocidos y mejoras

La imagen no inventa credenciales ni incluye migraciones. El Compose está
destinado a práctica y habilita sincronización del esquema solo localmente;
antes de producción hay que crear y revisar migraciones, desactivar
`synchronize`, configurar HTTPS, orígenes CORS reales, límites de solicitudes y
secretos en un gestor. El perfil de carga documentado es una prueba local
pequeña, no un benchmark de capacidad.

## Defensa de decisiones

- **Arquitectura:** `courses` separa controlador HTTP, casos de uso y puerto de
  repositorio; las pruebas unitarias aíslan reglas y las e2e prueban guards y
  validación HTTP.
- **Seguridad:** JWT Bearer, DTO con lista blanca, hash de contraseña, roles y
  propiedad del curso; la plantilla no es un secreto y la imagen excluye los
  archivos `.env`.
- **Calidad:** la suite repetible no necesita una base compartida y CI bloquea
  cambios que no pasan pruebas, lint o compilación.
- **Operación:** Docker Compose facilita la práctica local; producción requiere
  migraciones y secretos externos. La extensión WebSocket es intencionalmente
  acotada y no amplía la superficie de datos personales.
