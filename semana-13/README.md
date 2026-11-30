# Semana 13 · Calidad integrada y automatizada

La suite HTTP se ejecuta con `npm run test:e2e`. `test/app.e2e-spec.ts`
comprueba la ruta pública y los casos de autenticación y cursos comprueban
rutas protegidas, solicitudes rechazadas y permisos.

Las pruebas construyen aplicaciones Nest en memoria, usan un repositorio falso
y un secreto JWT fijo exclusivo de pruebas. No cargan `.env`, no conectan con
PostgreSQL y reinician su estado antes de cada caso; cada aplicación se cierra
al finalizar. Por eso se pueden repetir en una máquina limpia y en CI.

El workflow [`../.github/workflows/ci.yml`](../.github/workflows/ci.yml)
instala dependencias con `npm ci`, ejecuta pruebas unitarias, e2e, lint y build.
Verificación local:

```powershell
npm ci
npm test
npm run test:e2e
npm run lint
npm run build
```

La demostración de la semana debe mostrar una ejecución correcta, cambiar
temporalmente una expectativa de una prueba para enseñar el fallo y restaurarla.

## Ejecutar solo la Semana 13

Desde PowerShell, ejecuta:

```powershell
cd semana-13
.\ejecutar-semana13.ps1
```

El script cambia a la raíz del repositorio, instala las dependencias con
`npm ci` y ejecuta las pruebas unitarias, las pruebas e2e, el lint y el build. Para ejecutar
únicamente las pruebas e2e:

```powershell
.\ejecutar-semana13.ps1 -SoloE2E
```
