# Semana 14 · Contrato publicado e integración verificable

| Archivo | Para qué sirve |
| --- | --- |
| `CourseHub-API-Etapa-4-Semana-14.docx` | Documento de entrega (Word). |
| `coursehub-postman.collection.json` | Colección Postman v2.1.0 con el flujo principal. |
| `verificar-contrato.mjs` | Comprueba colección ↔ contrato y ejecuta el flujo real. |
| `evidencia-ejecucion.txt` | Salida real de esa verificación. |
| `capturas/` | Capturas de Swagger UI incluidas en el documento. |
| `generar-docx.mjs` | Regenera el documento Word leyendo la evidencia. |

## El contrato

- La base HTTP usa la versión explícita `/api/v1`.
- Swagger UI está en `/docs`; el documento OpenAPI JSON está en
  `/docs/openapi.json`.
- El esquema documenta autenticación, cursos, DTO principales, respuestas y
  errores `400`, `401`, `403`, `404`, `409` y `429`. Las operaciones protegidas
  requieren el esquema Bearer JWT `access-token`.
- La colección registra una cuenta de práctica, inicia sesión, consulta cursos y
  consulta `/auth/me` con el token guardado automáticamente.

## Comprobar el contrato localmente

```powershell
# 1. API (desde la raíz del repositorio)
npm run build
node dist/main.js

# 2. Contrato
#    http://localhost:3000/docs
#    http://localhost:3000/docs/openapi.json

# 3. Verificación automática y flujo real (en otra terminal, desde la raíz)
node semana-14/verificar-contrato.mjs
```

El script termina con código distinto de cero si una ruta de la colección no
existe en el contrato, si una operación protegida no declara Bearer, si hay un
token precargado o si el flujo real no responde lo esperado.

## Regenerar el documento

```powershell
node generar-docx.mjs
```

El bloque de evidencia del documento se inserta desde
`evidencia-ejecucion.txt`, así que el documento y el archivo real nunca se
separan. Las capturas se toman de `capturas/`.

## Seguridad

La contraseña de ejemplo y los tokens son datos de práctica; no uses
credenciales reales ni exportes un token. Antes de volver a ejecutar la
colección, borra la variable `email` para que el paso de registro genere una
dirección nueva.
