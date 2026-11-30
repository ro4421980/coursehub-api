# Semana 15 · Entrega de producción y extensión

## Archivos de la entrega

| Archivo | Para qué sirve |
| --- | --- |
| `Dockerfile` | Imagen multietapa: build con dependencias completas y runtime sin `devDependencies`, usuario `node`. |
| `compose.yaml` | PostgreSQL 16 + API; los secretos se exigen desde el entorno. |
| `verificar-entrega.mjs` | Comprueba la imagen/Compose y ejecuta el flujo HTTP + WebSocket contra una API viva. |
| `demo-websocket.mjs` | Demostración mínima del evento `ping` → `pong`. |
| `load-smoke.mjs` | Prueba breve de carga solo contra loopback. |
| `evidencia-verificacion.txt` | Salida real de `verificar-entrega.mjs` (28/28). |
| `evidencia-carga.json` | Salida real de la prueba de carga. |
| `evidencia-websocket.txt` | Salida real de la demostración WebSocket. |
| `capturas/` | Capturas incluidas en el documento Word. |
| `generar-docx.mjs` | Regenera `CourseHub-API-Etapa-4-Semana-15.docx` leyendo la evidencia. |

## Requisitos

- Docker Desktop con WSL 2 (o Docker Engine en Linux) para construir la imagen.
- Node.js ≥ 24.20 solo para ejecutar los scripts de verificación y de carga.
- Una copia local de `.env` **nunca** versionada.

## Arranque reproducible

El contexto de build es la raíz del repositorio; el Compose vive en
`semana-15`. Desde la raíz del repositorio:

```powershell
Copy-Item .env.example .env
# Edita .env: DB_PASSWORD y JWT_SECRET deben ser valores aleatorios locales.
docker compose --env-file .env -f semana-15\compose.yaml up --build
```

La API queda en `http://localhost:3000/api/v1/`, la documentación en
`http://localhost:3000/docs` y el WebSocket en
`ws://localhost:3000/notifications`.

Para detener el entorno conservando la base de práctica:

```powershell
docker compose --env-file .env -f semana-15\compose.yaml down
```

Añade `-v` solo si quieres borrar el volumen de PostgreSQL.

> El Compose usa `NODE_ENV=development` por defecto para que TypeORM cree el
> esquema de práctica. **No es una configuración de producción.** En producción
> define `NODE_ENV=production`, aplica migraciones revisadas y desactiva
> `synchronize` (ya ocurre fuera de `development`).

## Variables y secretos

| Variable | Obligatoria | Secreto | Uso |
| --- | --- | --- | --- |
| `DB_NAME` | Sí | No | Base de datos (`coursehub` por defecto). |
| `DB_USER` | Sí | No | Usuario de PostgreSQL (`postgres` por defecto). |
| `DB_PASSWORD` | Sí | **Sí** | Compose falla si no se define (`${DB_PASSWORD:?…}`). |
| `JWT_SECRET` | Sí | **Sí** | Firma de los JWT; mínimo 32 caracteres. |
| `JWT_EXPIRES_IN` | No | No | Vigencia del token (`15m` por defecto). |
| `CORS_ORIGINS` | Sí | No | Orígenes permitidos, separados por coma. |
| `PORT` | No | No | Puerto HTTP de la API (`3000`). |
| `NODE_ENV` | No | No | `development` solo para la práctica local. |

No hay valores reales en el repositorio. `.env` está en `.gitignore` y
`.dockerignore`, y el Dockerfile no lo copia.

## Verificación de la entrega

Con la API y PostgreSQL activos (Docker o local), desde `semana-15`:

```powershell
node verificar-entrega.mjs
node demo-websocket.mjs
node load-smoke.mjs
```

`verificar-entrega.mjs` termina con código distinto de cero si falla alguna de
las 28 comprobaciones: estructura de la imagen, secretos, flujo HTTP, errores
`401`/`403`/`404` y WebSocket.

## Extensión WebSocket

La extensión está en `src/realtime/notifications.gateway.ts`.
Escucha el evento `ping` en el namespace `/notifications` y responde `pong` con
un mensaje fijo. No transporta datos de usuarios, no persiste nada y no modifica
el flujo REST.

```powershell
node demo-websocket.mjs
# WebSocket: http://127.0.0.1:3000/notifications
# → ping
# ← pong {"message":"CourseHub realtime is available"}
```

Prueba automatizada:

```powershell
cd ..
npm run test:e2e -- test/realtime.e2e-spec.ts
```

Durante la verificación se detectó que el `ThrottlerGuard` global intentaba
escribir cabeceras HTTP en un contexto WebSocket. Se corrigió con `skipIf` en
`ThrottlerModule.forRoot`: el límite de 100 solicitudes/minuto sigue aplicando a
HTTP y el gateway queda fuera de una responsabilidad que no le corresponde.

## Prueba de carga

`load-smoke.mjs` solo acepta `localhost`, `127.0.0.1` o `[::1]`. Ejecuta 15
segundos con tres clientes y una pausa de 500 ms para no chocar con el límite
global de 100 solicitudes/minuto. El resultado real de la última ejecución local:

| Medición | Resultado |
| --- | --- |
| Duración / clientes | 15 s / 3 |
| Solicitudes completadas | 87 |
| Correctas / limitadas / errores | 87 / 0 / 0 |
| Latencia p50 / p95 | 7.18 ms / 10.04 ms |
| Máxima | 154.8 ms |
| Observación | Es una prueba de humo local, no un benchmark de capacidad. |

## Construcción de la imagen

Si el equipo dispone de Docker operativo:

```powershell
docker build -f semana-15\Dockerfile -t coursehub-api:semana-15 .
docker run --rm coursehub-api:semana-15 node -e "console.log(process.version)"
```

La imagen final no contiene `node_modules` de desarrollo, `.env`, `tokens`,
`docs/capturas` ni el historial de Git. Se ejecuta como `node` (UID no
privilegiado) y declara un `HEALTHCHECK` contra `/api/v1/`.

### Limitación del equipo de preparación

Docker Desktop está instalado en el equipo donde se preparó este documento, pero
WSL 2/virtualización no está habilitado; por eso **no se pudo ejecutar
`docker build` ni `docker compose up` en esta máquina**. La verificación de la
imagen es estática (etapas, usuario, dependencias, healthcheck, `.dockerignore`)
y la API se ejecutó realmente contra PostgreSQL 18 local con el mismo `dist/`
que produce la etapa de build. Las capturas de la sección de demostración
corresponden a esa ejecución. En un equipo con Docker, los comandos de arriba
reproducen la construcción y el arranque sin cambios.

## Evidencia incluida

- `evidencia-verificacion.txt`: 28/28 comprobaciones superadas.
- `evidencia-websocket.txt`: `ping` → `pong` real.
- `evidencia-carga.json`: 87 solicitudes, 0 errores, p95 10.04 ms.
- `capturas/swagger.png`: Swagger UI en `/docs`.
- `capturas/verificacion-entrega.png`, `pruebas.png`, `websocket.png`,
  `carga.png`, `dockerfile.png`, `compose.png`: capturas del documento Word.
