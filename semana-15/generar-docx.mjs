/**
 * Genera el documento Word de la entrega "Etapa 4 · Semana 15".
 * Escribe OOXML directamente y lo empaqueta en un .docx (ZIP) sin dependencias.
 *
 * Uso: node generar-docx.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';

/* ------------------------------------------------------------------ utilidades */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const crc32 = (data) => {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data, 'utf8');
    const compressed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += 30 + name.length + compressed.length;
  }

  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuffer, end]);
}

const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/* --------------------------------------------------------------- construccion */

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const BODY = [];
const IMAGES = [];
let imageId = 0;

function run(text, opts = {}) {
  const rPr = [];
  if (opts.code) {
    rPr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>');
  }
  if (opts.bold) rPr.push('<w:b/><w:bCs/>');
  if (opts.italic) rPr.push('<w:i/><w:iCs/>');
  if (opts.color) rPr.push(`<w:color w:val="${opts.color}"/>`);
  if (opts.size) rPr.push(`<w:sz w:val="${opts.size}"/><w:szCs w:val="${opts.size}"/>`);
  if (opts.code) rPr.push('<w:shd w:val="clear" w:color="auto" w:fill="EEF1F5"/>');
  const props = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
  return `<w:r>${props}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function inline(text, base = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return run(part.slice(2, -2), { ...base, bold: true });
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return run(part.slice(1, -1), { ...base, code: true });
      }
      return run(part, base);
    })
    .join('');
}

function p(text, opts = {}) {
  const pPr = [];
  if (opts.style) pPr.push(`<w:pStyle w:val="${opts.style}"/>`);
  if (opts.keepNext) pPr.push('<w:keepNext/>');
  if (opts.pageBreakBefore) pPr.push('<w:pageBreakBefore/>');
  if (opts.shading) {
    pPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>`);
  }
  if (opts.spaceBefore !== undefined || opts.spaceAfter !== undefined) {
    pPr.push(
      `<w:spacing${opts.spaceBefore !== undefined ? ` w:before="${opts.spaceBefore}"` : ''}${
        opts.spaceAfter !== undefined ? ` w:after="${opts.spaceAfter}"` : ''
      }/>`,
    );
  }
  if (opts.indent !== undefined || opts.hanging !== undefined) {
    pPr.push(
      `<w:ind${opts.indent !== undefined ? ` w:left="${opts.indent}"` : ''}${
        opts.hanging !== undefined ? ` w:hanging="${opts.hanging}"` : ''
      }/>`,
    );
  }
  if (opts.align) pPr.push(`<w:jc w:val="${opts.align}"/>`);
  const body = Array.isArray(text) ? text.join('') : inline(text, opts.run || {});
  return `<w:p>${pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : ''}${body}</w:p>`;
}

const h1 = (text) => p(text, { style: 'Heading1' });
const h2 = (text) => p(text, { style: 'Heading2' });
const h3 = (text) => p(text, { style: 'Heading3' });

function bullets(items, level = 0) {
  return items
    .map((item) =>
      p(`•  ${item}`, {
        indent: 340 + level * 300,
        hanging: 220,
        spaceAfter: 60,
      }),
    )
    .join('');
}

function numbered(items) {
  return items
    .map((item, index) =>
      p(`**${index + 1}.**  ${item}`, {
        indent: 400,
        hanging: 280,
        spaceAfter: 60,
      }),
    )
    .join('');
}

function code(text) {
  const lines = String(text).replace(/\t/g, '    ').split('\n');
  const runs = lines
    .map((line, index) =>
      (index ? '<w:r><w:br/></w:r>' : '') +
      `<w:r><w:t xml:space="preserve">${esc(line === '' ? ' ' : line)}</w:t></w:r>`,
    )
    .join('');
  return `<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr>${runs}</w:p>`;
}

function table(headers, rows, widths, opts = {}) {
  const border = (side) =>
    `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="C9D2DE"/>`;
  const tblPr =
    '<w:tblPr><w:tblW w:w="9354" w:type="dxa"/>' +
    `<w:tblBorders>${border('top')}${border('left')}${border('bottom')}${border('right')}${border('insideH')}${border('insideV')}</w:tblBorders>` +
    '<w:tblLayout w:type="fixed"/>' +
    '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>' +
    '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>' +
    '</w:tblPr>';

  const grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;

  const cell = (text, width, isHeader, fill, align) => {
    const shading = fill
      ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`
      : '';
    const content = isHeader
      ? run(text, { bold: true, color: 'FFFFFF', size: 18 })
      : inline(text, { size: 18 });
    return (
      `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${shading}` +
      '<w:vAlign w:val="center"/></w:tcPr>' +
      `<w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>${
        align ? `<w:jc w:val="${align}"/>` : ''
      }</w:pPr>${content}</w:p></w:tc>`
    );
  };

  const headerRow =
    '<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' +
    headers
      .map((header, index) =>
        cell(header, widths[index], true, '1F3864', opts.headerAlign?.[index]),
      )
      .join('') +
    '</w:tr>';

  const bodyRows = rows
    .map((row, rowIndex) => {
      const fill = rowIndex % 2 === 1 ? 'F4F7FA' : null;
      return (
        '<w:tr><w:trPr><w:cantSplit/></w:trPr>' +
        row
          .map((value, index) =>
            cell(
              value,
              widths[index],
              false,
              fill,
              opts.align?.[index],
            ),
          )
          .join('') +
        '</w:tr>'
      );
    })
    .join('');

  return (
    `<w:tbl>${tblPr}${grid}${headerRow}${bodyRows}</w:tbl>` +
    '<w:p><w:pPr><w:spacing w:before="0" w:after="120" w:line="120" w:lineRule="auto"/></w:pPr></w:p>'
  );
}

function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function image(file, caption, maxWidthTwips = 9000) {
  imageId += 1;
  const relId = `rIdImg${imageId}`;
  IMAGES.push({ relId, file, id: imageId });
  const { width, height } = pngSize(file.data);
  const cx = maxWidthTwips * 635;
  const cy = Math.round((cx * height) / width);
  const drawing =
    '<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
    `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imageId}" name="Imagen ${imageId}" descr="${esc(caption)}"/>` +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<pic:pic><pic:nvPicPr><pic:cNvPr id="${imageId}" name="imagen${imageId}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
    '<a:ln w="9525"><a:solidFill><a:srgbClr val="C9D2DE"/></a:solidFill></a:ln></pic:spPr></pic:pic>' +
    '</a:graphicData></a:graphic></wp:inline></w:drawing>';

  return (
    `<w:p><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/><w:jc w:val="center"/></w:pPr>` +
    `<w:r>${drawing}</w:r></w:p>` +
    p(caption, { style: 'Caption' })
  );
}

const pageBreak = () =>
  '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';

/* -------------------------------------------------------------------- contenido */

const TITULO = 'CourseHub API — Etapa 4 · Semana 15';

BODY.push(p('SERVIDOR WEB  ·  AVANCE DE ETAPA 4', {
  run: { bold: true, color: '2E74B5', size: 18 },
  spaceAfter: 120,
}));
BODY.push(p('CourseHub API', { style: 'Title' }));
BODY.push(p('Entrega de producción y extensión WebSocket', { style: 'Subtitle' }));
BODY.push(p('Semana 15', {
  run: { color: '808080', size: 24 },
  spaceBefore: 0,
  spaceAfter: 360,
}));

BODY.push(
  table(
    ['Dato', 'Valor'],
    [
      ['Curso', 'Servidor Web'],
      ['Proyecto', 'CourseHub API (NestJS · TypeScript)'],
      ['Entregable', 'Imagen Docker multietapa, guía reproducible, carga básica y extensión WebSocket'],
      ['Imagen', '`semana-15/Dockerfile` · 2 etapas · usuario `node`'],
      ['Extensión', 'WebSocket `/notifications` · evento `ping` → `pong`'],
      ['Repositorio', '`…\\ServidorWeb\\coursehub-api`'],
      ['Fecha de la evidencia', '30 de noviembre de 2026'],
    ],
    [2100, 7254],
  ),
);

BODY.push(p(
  '**Criterio de éxito.** La API es reproducible, su configuración no expone secretos y la extensión demuestra una decisión técnica razonada.',
  { style: 'Callout' },
));

BODY.push(pageBreak());

/* 1 ------------------------------------------------------------------------ */
BODY.push(h1('1. Resumen ejecutivo'));

BODY.push(p(
  'CourseHub API se entrega como una **imagen Docker multietapa** que compila con todas las dependencias y publica solo el artefacto necesario. La etapa final instala dependencias de producción, corre como el usuario `node` y declara un `HEALTHCHECK` contra `/api/v1/`. La configuración llega desde el entorno: el Compose exige `DB_PASSWORD` y `JWT_SECRET` y falla si no están definidos, de modo que el repositorio no contiene credenciales reales.',
));
BODY.push(p(
  'La entrega no se limita a describir la imagen. Un script de verificación comprobó **28 de 28** condiciones: dos etapas `FROM`, usuario no privilegiado, ausencia de secretos en el Dockerfile y en el Compose, flujo HTTP completo, errores `401`, `403` y `404`, y respuesta `pong` del WebSocket. Las pruebas automatizadas suman **63 unitarias y 30 de integración**; la prueba de carga local completó **87 solicitudes con 0 errores** y un p95 de **10,04 ms**.',
));

BODY.push(
  table(
    ['Métrica', 'Resultado medido'],
    [
      ['Etapas de la imagen', '2 · `build` y `runtime`'],
      ['Usuario de ejecución', '`node` (no root)'],
      ['Secretos en la imagen y en el repositorio', '0'],
      ['Comprobaciones automáticas de la entrega', '28 / 28'],
      ['Pruebas unitarias / de integración', '63 / 30'],
      ['Flujo HTTP ejecutado', '7 respuestas 2xx + 3 errores controlados'],
      ['Carga local', '87 solicitudes · 0 errores · p95 10,04 ms'],
      ['Extensión', 'WebSocket `ping` → `pong` verificado'],
      ['Variables documentadas', '8 · ninguna con valor real'],
    ],
    [5200, 4154],
  ),
);

BODY.push(p(
  '**Limitación del entorno de preparación.** Docker Desktop está instalado en el equipo, pero WSL 2/virtualización no está habilitado; por eso no fue posible ejecutar `docker build` ni `docker compose up` aquí. La imagen se validó de forma estática y la API se ejecutó realmente contra PostgreSQL 18 local con el mismo `dist/` que produce la etapa de compilación. La sección 5 contiene los comandos exactos para completar el arranque en un equipo con Docker; no se reportan resultados de construcción que no se hayan obtenido.',
  { style: 'Callout' },
));

/* 2 ------------------------------------------------------------------------ */
BODY.push(h1('2. Alcance obligatorio y evidencia'));

BODY.push(
  table(
    ['Requisito de la consigna', 'Dónde se cumple', 'Estado'],
    [
      [
        'La API se construye mediante una imagen Docker multietapa.',
        'Sección 3; `semana-15/Dockerfile` con etapas `build` y `runtime`. Verificación estática 10/10.',
        'Listo para construir',
      ],
      [
        'Las variables y secretos se configuran externamente y están documentados sin valores reales.',
        'Sección 4; `.env.example`, `compose.yaml` con `${DB_PASSWORD:?…}` y `${JWT_SECRET:?…}`.',
        'Cumplido',
      ],
      [
        'Existe una guía reproducible para ejecutar la aplicación y sus dependencias.',
        'Sección 5 y `semana-15/README.md`; PostgreSQL 16 + API con Compose.',
        'Cumplido',
      ],
      [
        'El equipo presenta una carga básica realizada en un entorno autorizado y sus observaciones.',
        'Sección 7; `load-smoke.mjs`, solo loopback, 15 s y 3 clientes.',
        'Cumplido',
      ],
      [
        'Existe una sola extensión mínima: WebSocket, GraphQL o microservicio pequeño.',
        'Sección 8; gateway `/notifications` con `ping` → `pong`.',
        'Cumplido',
      ],
      [
        'La extensión tiene una prueba o evidencia de funcionamiento y está documentada.',
        'Sección 8.4; `test/realtime.e2e-spec.ts`, `demo-websocket.mjs` y captura.',
        'Cumplido',
      ],
      [
        'Demostración: construir la imagen, iniciar el entorno y ejecutar el flujo principal.',
        'Sección 9; flujo real contra la API local. El build Docker queda pendiente por la limitación del equipo.',
        'Flujo cumplido',
      ],
    ],
    [3100, 5254, 1000],
  ),
);

/* 3 ------------------------------------------------------------------------ */
BODY.push(h1('3. La imagen Docker multietapa'));

BODY.push(h2('3.1. Qué hace cada etapa'));
BODY.push(p(
  'La primera etapa usa `node:24-alpine`, instala todas las dependencias con `npm ci` y compila TypeScript con `npm run build`. La segunda parte de la misma imagen base, pero solo copia `package.json`, `package-lock.json` y `dist/`. Así el runtime no arrastra el compilador, las pruebas ni las dependencias de desarrollo.',
));
BODY.push(code(`FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \\
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/main.js"]`));
BODY.push(image(
  await loadImage('capturas/dockerfile.png'),
  'Figura 1. Dockerfile completo: dos etapas, usuario `node` y healthcheck real.',
  8800,
));

BODY.push(h2('3.2. Endurecimiento del runtime'));
BODY.push(
  table(
    ['Decisión', 'Por qué', 'Cómo se comprueba'],
    [
      ['Usuario `node`', 'Evita que un proceso comprometido tenga privilegios de root dentro del contenedor.', '`USER node` en la etapa final.'],
      ['Solo dependencias de producción', 'Reduce tamaño y superficie de ataque; no incluye `vitest`, `oxlint` ni el CLI de Nest.', '`npm ci --omit=dev`.'],
      ['Copia selectiva de `dist/`', 'El código fuente y las pruebas no llegan al runtime.', '`COPY --from=build /app/dist` únicamente.'],
      ['Healthcheck', 'Permite a Compose y a un orquestador saber si la API responde de verdad.', '`fetch` a `/api/v1/` desde `127.0.0.1`.'],
      ['Sin secretos en la imagen', 'Una imagen se comparte y se inspecciona; un secreto dentro deja de ser secreto.', 'El Dockerfile no declara `JWT_SECRET` ni `DB_PASSWORD`.'],
      ['`.dockerignore`', 'Excluye `.env`, `tokens`, `node_modules`, `dist`, `coverage` y capturas del contexto.', 'Revisión estática y prueba de la sección 6.'],
    ],
    [2200, 4454, 2700],
  ),
);

BODY.push(h2('3.3. Compose: API y PostgreSQL'));
BODY.push(p(
  'El Compose declara dos servicios. PostgreSQL 16 usa un volumen nombrado y un `healthcheck` con `pg_isready`; la API espera a que la base esté saludable antes de arrancar. El puerto `3000` se publica en el host y la base se expone en `5434` por defecto para no chocar con una instalación local.',
));
BODY.push(code(`services:
  database:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: \${DB_NAME:-coursehub}
      POSTGRES_USER: \${DB_USER:-postgres}
      POSTGRES_PASSWORD: \${DB_PASSWORD:?Set DB_PASSWORD in the local environment}
    ports:
      - '\${DB_PORT:-5434}:5432'
    volumes:
      - coursehub-data:/var/lib/postgresql/data
    healthcheck:
      test:
        ['CMD-SHELL', 'pg_isready -U "\$\${POSTGRES_USER}" -d "\$\${POSTGRES_DB}"']
      interval: 5s
      timeout: 3s
      retries: 10

  api:
    build:
      context: ../coursehub-api
      dockerfile: ../semana-15/Dockerfile
    environment:
      NODE_ENV: \${NODE_ENV:-development}
      PORT: 3000
      DB_HOST: database
      DB_PORT: 5432
      DB_NAME: \${DB_NAME:-coursehub}
      DB_USER: \${DB_USER:-postgres}
      DB_PASSWORD: \${DB_PASSWORD:?Set DB_PASSWORD in the local environment}
      JWT_SECRET: \${JWT_SECRET:?Set JWT_SECRET in the local environment}
      JWT_EXPIRES_IN: \${JWT_EXPIRES_IN:-15m}
      CORS_ORIGINS: \${CORS_ORIGINS:-http://localhost:5173}
    ports:
      - '3000:3000'
    depends_on:
      database:
        condition: service_healthy`));
BODY.push(image(
  await loadImage('capturas/compose.png'),
  'Figura 2. Compose con secretos externos: los valores se resuelven desde el entorno, no desde el archivo.',
  8800,
));

BODY.push(h2('3.4. Corrección del contexto de build'));
BODY.push(p(
  'La revisión detectó un error que habría impedido construir la imagen: el Compose vivía en `semana-15` con `context: ..`, que apunta a `ServidorWeb`, pero `package.json` está en `coursehub-api`. El Dockerfile tampoco se encontraba en ese contexto. Se corrigió a `context: ../coursehub-api` y `dockerfile: ../semana-15/Dockerfile`; ahora el contexto contiene el proyecto y el `.dockerignore` del proyecto se aplica de verdad.',
));
BODY.push(
  table(
    ['Antes', 'Después', 'Efecto'],
    [
      ['`context: ..` desde `semana-15`', '`context: ../coursehub-api`', 'El contexto incluye `package.json`, `src` y `.dockerignore`.'],
      ['`dockerfile: semana-15/Dockerfile`', '`dockerfile: ../semana-15/Dockerfile`', 'La ruta se resuelve desde el contexto y encuentra el Dockerfile.'],
    ],
    [3200, 3400, 2754],
  ),
);

/* 4 ------------------------------------------------------------------------ */
BODY.push(h1('4. Configuración externa y secretos'));

BODY.push(h2('4.1. Variables documentadas'));
BODY.push(
  table(
    ['Variable', 'Obligatoria', 'Secreto', 'Uso'],
    [
      ['`DB_NAME`', 'Sí', 'No', 'Nombre de la base; `coursehub` por defecto.'],
      ['`DB_USER`', 'Sí', 'No', 'Usuario de PostgreSQL; `postgres` por defecto.'],
      ['`DB_PASSWORD`', 'Sí', '**Sí**', 'Contraseña de la base; Compose falla si falta.'],
      ['`JWT_SECRET`', 'Sí', '**Sí**', 'Firma de los JWT; mínimo 32 caracteres.'],
      ['`JWT_EXPIRES_IN`', 'No', 'No', 'Vigencia del token; `15m` por defecto.'],
      ['`CORS_ORIGINS`', 'Sí', 'No', 'Orígenes permitidos, separados por coma.'],
      ['`PORT`', 'No', 'No', 'Puerto HTTP de la API; `3000`.'],
      ['`NODE_ENV`', 'No', 'No', '`development` solo para la práctica local.'],
    ],
    [2000, 1300, 1200, 4854],
  ),
);

BODY.push(h2('4.2. Cómo se exige la configuración'));
BODY.push(p(
  'Compose usa la forma `${VARIABLE:?mensaje}`: si la variable no está definida, el comando se detiene antes de crear contenedores. Esto convierte un olvido de configuración en un error explícito y evita arrancar con una contraseña vacía o con la contraseña por defecto de PostgreSQL.',
));
BODY.push(code(`environment:
  POSTGRES_PASSWORD: \${DB_PASSWORD:?Set DB_PASSWORD in the local environment}
  JWT_SECRET: \${JWT_SECRET:?Set JWT_SECRET in the local environment}`));
BODY.push(p(
  'La validación de la aplicación es independiente: `environmentValidationSchema` exige `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` y `CORS_ORIGINS`, y `JWT_SECRET` debe tener al menos 32 caracteres. Si falta algo, Nest no arranca.',
));

BODY.push(h2('4.3. Qué no se publica'));
BODY.push(bullets([
  'El repositorio no contiene `.env`; solo `.env.example` con textos como `replace-with-your-local-password`.',
  '`.env` y `tokens` están en `.gitignore` y en `.dockerignore`; el Dockerfile no los copia.',
  'El documento y las capturas no muestran contraseñas, secretos JWT ni tokens completos; el token de la demostración se imprime truncado.',
  'La verificación automática falla si el Dockerfile o el Compose contienen un valor literal para `POSTGRES_PASSWORD`, `DB_PASSWORD` o `JWT_SECRET`.',
]));

BODY.push(h2('4.4. Lista de producción'));
BODY.push(numbered([
  'Guardar los secretos en el gestor del entorno (no en Git, no en la imagen).',
  'Definir `NODE_ENV=production` y desactivar `synchronize` (ya ocurre fuera de `development`).',
  'Crear y revisar migraciones antes de desplegar; el repositorio todavía no las incluye.',
  'Publicar detrás de HTTPS/TLS y limitar `CORS_ORIGINS` a los orígenes reales.',
  'Mantener el límite de solicitudes y revisar sus valores para la carga esperada.',
  'Configurar respaldo y monitoreo de PostgreSQL; el volumen de práctica no es un respaldo.',
]));

/* 5 ------------------------------------------------------------------------ */
BODY.push(h1('5. Guía reproducible'));

BODY.push(h2('5.1. Requisitos'));
BODY.push(bullets([
  'Docker Desktop con WSL 2 o Docker Engine en Linux.',
  'Node.js ≥ 24.20 solo para los scripts de verificación, WebSocket y carga.',
  'Una copia local de `.env` creada a partir de `.env.example`.',
]));

BODY.push(h2('5.2. Arranque'));
BODY.push(code(`cd C:\\Users\\anco_\\OneDrive\\Documentos\\Universidad\\ServidorWeb\\coursehub-api
Copy-Item .env.example .env
# Edita .env: DB_PASSWORD y JWT_SECRET deben ser aleatorios y locales.

docker compose --env-file .env -f ..\\semana-15\\compose.yaml up --build`));
BODY.push(p(
  'La API queda en `http://localhost:3000/api/v1/`, Swagger en `http://localhost:3000/docs` y el WebSocket en `ws://localhost:3000/notifications`. El Compose crea el esquema de práctica porque usa `NODE_ENV=development`; no es una configuración de producción.',
));

BODY.push(h2('5.3. Verificación'));
BODY.push(code(`# Desde la carpeta de la entrega:
cd ..\\semana-15
node verificar-entrega.mjs
node demo-websocket.mjs
node load-smoke.mjs`));
BODY.push(p(
  '`verificar-entrega.mjs` termina con código distinto de cero si falla alguna comprobación. `load-smoke.mjs` solo acepta `localhost`, `127.0.0.1` o `[::1]`; no puede apuntar a un destino externo.',
));

BODY.push(h2('5.4. Detención'));
BODY.push(code(`# Conserva la base de práctica:
docker compose --env-file .env -f ..\\semana-15\\compose.yaml down

# Borra también el volumen de PostgreSQL:
docker compose --env-file .env -f ..\\semana-15\\compose.yaml down -v`));
BODY.push(p(
  'Usar `-v` es irreversible para los datos de práctica. No lo ejecutes si quieres conservar cursos, cuentas o matrículas de la demostración.',
));

/* 6 ------------------------------------------------------------------------ */
BODY.push(h1('6. Pruebas automatizadas'));

BODY.push(p(
  'La suite se ejecutó en el equipo de preparación con Node.js 26.13.1. Las pruebas unitarias aíslan reglas de negocio y configuración; las de integración levantan la aplicación HTTP y comprueban guards, validación y el gateway WebSocket. La compilación y el lint también terminan sin errores.',
));

BODY.push(
  table(
    ['Comando', 'Resultado', 'Qué cubre'],
    [
      ['`npm test`', '16 archivos · 63 pruebas', 'Reglas de cursos, autenticación, configuración y gateway.'],
      ['`npm run test:e2e`', '4 archivos · 30 pruebas', 'HTTP real, roles, 401/403/404 y WebSocket `ping` → `pong`.'],
      ['`npm run build`', 'Sin errores', 'Compilación TypeScript y salida `dist/`.'],
      ['`npm run lint`', 'Sin errores', 'Oxlint sobre `src/` y `test/`.'],
    ],
    [2600, 2600, 4154],
  ),
);

BODY.push(p(
  'La prueba de integración del WebSocket abre un socket local con `socket.io-client`, envía `ping` y espera el objeto `{ message: "CourseHub realtime is available" }`. No usa mocks del transporte: el gateway se levanta en un puerto efímero y se conecta de verdad.',
));
BODY.push(image(
  await loadImage('capturas/pruebas.png'),
  'Figura 3. Salida real de las pruebas: 63 unitarias, 30 de integración y la prueba del WebSocket.',
  8800,
));

/* 7 ------------------------------------------------------------------------ */
BODY.push(h1('7. Prueba básica de carga'));

BODY.push(h2('7.1. Método y entorno autorizado'));
BODY.push(p(
  'La prueba se ejecutó contra la API local en `http://127.0.0.1:3000`, con PostgreSQL 18 en el mismo equipo. `load-smoke.mjs` rechaza cualquier destino que no sea loopback. La duración es de 15 segundos, con tres clientes concurrentes y una pausa de 500 ms por cliente.',
));
BODY.push(p(
  'La pausa no es un adorno: la API tiene un límite global de 100 solicitudes por minuto. Sin pausa, la prueba habría medido el `429` del limitador y no la latencia. Con 500 ms, la ejecución completa 87 solicitudes y queda por debajo del límite; el reporte separa `ok`, `throttled` y `failures` para que la observación sea explícita.',
));

BODY.push(h2('7.2. Resultado real'));
BODY.push(
  table(
    ['Medición', 'Resultado'],
    [
      ['Destino', '`http://127.0.0.1:3000/api/v1/courses`'],
      ['Duración / concurrencia', '15 s / 3 clientes'],
      ['Pausa por cliente', '500 ms'],
      ['Solicitudes completadas', '87'],
      ['Correctas / limitadas / errores', '87 / 0 / 0'],
      ['Latencia p50 / p95', '7,18 ms / 10,04 ms'],
      ['Latencia máxima', '154,8 ms'],
    ],
    [5200, 4154],
  ),
);

BODY.push(h2('7.3. Observaciones'));
BODY.push(bullets([
  '**No es un benchmark de capacidad.** Es una prueba de humo para detectar errores funcionales y latencias anómalas en un entorno local.',
  '**El p95 de 10 ms es coherente con loopback y una base local.** No representa la latencia de una red real ni de un PostgreSQL remoto.',
  '**La latencia máxima de 154,8 ms** apareció de forma aislada; no se observaron errores ni respuestas `429`.',
  '**El limitador funciona.** Si se reduce la pausa o se sube la concurrencia, el reporte mostrará `throttled` en lugar de contarlo como fallo.',
  '**La prueba no sustituye una prueba de carga distribuida.** Para capacidad real hacen falta varios generadores, una base representativa y métricas del sistema.',
]));
BODY.push(image(
  await loadImage('capturas/carga.png'),
  'Figura 4. Salida real de la carga: 87 solicitudes, 0 errores y p95 de 10,04 ms.',
  8800,
));

/* 8 ------------------------------------------------------------------------ */
BODY.push(h1('8. Extensión WebSocket'));

BODY.push(h2('8.1. Por qué WebSocket y por qué tan pequeña'));
BODY.push(p(
  'Se eligió **WebSocket** porque la aplicación ya es NestJS y el adaptador de Socket.IO está disponible; no hace falta desplegar otro servicio ni mantener un esquema paralelo. GraphQL habría añadido un segundo contrato y resolutores que duplican el REST existente; un microservicio habría añadido red, despliegue y observabilidad para una sola función. WebSocket permite demostrar comunicación bidireccional con una superficie mínima.',
));
BODY.push(p(
  'La extensión es deliberadamente pequeña: **un namespace, un evento y una respuesta fija**. No autentica usuarios, no transporta datos personales, no persiste mensajes y no emite eventos a otros clientes. Es una señal de vida del canal en tiempo real, no un sistema de notificaciones completo. Esa decisión reduce el riesgo y hace que la extensión se pueda retirar sin tocar el flujo REST.',
));

BODY.push(h2('8.2. Contrato del canal'));
BODY.push(
  table(
    ['Elemento', 'Valor'],
    [
      ['Namespace', '`/notifications`'],
      ['Transporte', '`websocket` (sin polling)'],
      ['Evento de entrada', '`ping`'],
      ['Evento de salida', '`pong`'],
      ['Respuesta', '`{ message: "CourseHub realtime is available" }`'],
      ['Datos de usuario', 'Ninguno'],
      ['Persistencia', 'Ninguna'],
    ],
    [2600, 6754],
  ),
);

BODY.push(code(`// src/realtime/notifications.gateway.ts
import { SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';

@WebSocketGateway({
  namespace: '/notifications',
  transports: ['websocket'],
})
export class NotificationsGateway {
  @SubscribeMessage('ping')
  ping() {
    return {
      event: 'pong',
      data: { message: 'CourseHub realtime is available' },
    };
  }
}`));

BODY.push(h2('8.3. Prueba automatizada'));
BODY.push(p(
  '`test/realtime.e2e-spec.ts` crea la aplicación Nest con el gateway, escucha en un puerto efímero de `127.0.0.1`, conecta un cliente Socket.IO real y espera el `pong`. La prueba falla si el evento no llega en 3 segundos o si el payload cambia.',
));
BODY.push(code(`npm run test:e2e -- test/realtime.e2e-spec.ts

✓ NotificationsGateway (WebSocket e2e)
  answers ping with pong over a local WebSocket connection`));

BODY.push(h2('8.4. Demostración manual'));
BODY.push(p(
  '`demo-websocket.mjs` imprime la conexión, el `ping`, el `pong` y el cierre. Sirve tanto contra la API local como contra el contenedor publicado en `localhost:3000`.',
));
BODY.push(code(`node demo-websocket.mjs

WebSocket: http://127.0.0.1:3000/notifications
Transporte: websocket (sin polling)
Conectado: id=BU5GSzELiBl_KFYZAAAE
→ ping
← pong {"message":"CourseHub realtime is available"}
Desconectado: io client disconnect
Conexión cerrada. Prueba superada.`));
BODY.push(image(
  await loadImage('capturas/websocket.png'),
  'Figura 5. Demostración real del WebSocket: `ping` → `pong` y cierre ordenado.',
  8800,
));

BODY.push(h2('8.5. Corrección encontrada durante la verificación'));
BODY.push(p(
  'La primera ejecución contra la API completa reveló un fallo que la prueba aislada del gateway no podía ver: el `ThrottlerGuard` global también se ejecutaba en el contexto WebSocket e intentaba escribir cabeceras HTTP sobre una respuesta inexistente. El resultado era `TypeError: Cannot read properties of undefined (reading \'header\')` y el `pong` nunca llegaba.',
));
BODY.push(p(
  'Se corrigió en `ThrottlerModule.forRoot` con `skipIf`: el límite de 100 solicitudes por minuto sigue aplicando a HTTP y el gateway queda fuera de una responsabilidad que no le corresponde. Es un ejemplo de por qué la verificación se ejecuta contra la aplicación completa y no solo contra la unidad.',
));
BODY.push(code(`ThrottlerModule.forRoot({
  // El guard global también ve WebSocket; el límite es una preocupación HTTP.
  skipIf: (context) => context.getType() !== 'http',
  throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
}),`));

/* 9 ------------------------------------------------------------------------ */
BODY.push(h1('9. Demostración ejecutada'));

BODY.push(h2('9.1. Flujo paso a paso'));
BODY.push(
  table(
    ['#', 'Acción', 'Petición real', 'Resultado'],
    [
      ['1', 'Servicio disponible', 'GET `/api/v1/`', '200'],
      ['2', 'Registrar cuenta de práctica', 'POST `/api/v1/auth/register`', '201'],
      ['3', 'Iniciar sesión', 'POST `/api/v1/auth/login`', '200 + JWT'],
      ['4', 'Leer catálogo paginado', 'GET `/api/v1/courses?page=1&limit=3`', '200'],
      ['5', 'Crear curso con Bearer', 'POST `/api/v1/courses`', '201'],
      ['6', 'Leer el curso creado', 'GET `/api/v1/courses/{id}`', '200'],
      ['7', 'Consultar identidad', 'GET `/api/v1/auth/me` + Bearer', '200'],
      ['8', 'Error sin token', 'GET `/api/v1/auth/me`', '401'],
      ['9', 'Error de rol', 'PATCH `/api/v1/courses/{id}` con `student`', '403'],
      ['10', 'Recurso inexistente', 'GET `/api/v1/courses/999999`', '404'],
      ['11', 'Extensión', 'WebSocket `/notifications` → `ping`', '`pong`'],
    ],
    [500, 2900, 4354, 1600],
  ),
);
BODY.push(p(
  'El registro usa un correo sintético generado en cada ejecución (`practice-<marca>@example.test`) y una contraseña de práctica. El token se imprime truncado; no se exporta ni se guarda en el repositorio.',
));

BODY.push(h2('9.2. Captura de la verificación'));
BODY.push(image(
  await loadImage('capturas/verificacion-entrega.png'),
  'Figura 6. Salida real de `verificar-entrega.mjs`: 28/28 comprobaciones y `pong` del WebSocket.',
  8800,
));

BODY.push(h2('9.3. Contrato publicado'));
BODY.push(p(
  'Swagger UI sigue disponible en `/docs`. Los candados marcan las operaciones que exigen Bearer JWT; la extensión WebSocket no forma parte del contrato HTTP y se documenta aparte, como canal de tiempo real.',
));
BODY.push(image(
  await loadImage('capturas/swagger.png'),
  'Figura 7. Swagger UI en `/docs`: versión 1.0, servidor `/` y candados en las rutas protegidas.',
  8800,
));

BODY.push(h2('9.4. Qué demuestra la demostración'));
BODY.push(bullets([
  '**La API responde y persiste:** registro, login, creación y lectura de un curso contra PostgreSQL real.',
  '**La seguridad es efectiva:** sin token hay `401`; con rol `student`, la actualización reservada responde `403`; un recurso ausente responde `404`.',
  '**La extensión funciona en la aplicación completa:** el `pong` llega después de corregir la interferencia del limitador global.',
  '**La configuración no filtra secretos:** el registro no devuelve contraseña ni hash y los errores conservan el formato uniforme con `requestId`.',
]));

/* 10 ----------------------------------------------------------------------- */
BODY.push(h1('10. Criterio de éxito y límites'));

BODY.push(
  table(
    ['Criterio', 'Evaluación', 'Evidencia'],
    [
      [
        'La API es reproducible.',
        'Sí: Dockerfile, Compose, `.env.example`, guía y scripts. El build queda listo para ejecutar en un equipo con Docker.',
        'Secciones 3 y 5; `README.md`.',
      ],
      [
        'La configuración no expone secretos.',
        'Sí: 0 secretos en imagen/repositorio; Compose exige las variables; `.env` y `tokens` excluidos.',
        'Sección 4; 10/10 comprobaciones estáticas.',
      ],
      [
        'La extensión demuestra una decisión razonada.',
        'Sí: WebSocket mínimo, sin datos personales, con prueba e2e y justificación frente a GraphQL/microservicio.',
        'Sección 8; `realtime.e2e-spec.ts`.',
      ],
    ],
    [2600, 5000, 1754],
  ),
);

BODY.push(h2('10.1. Límites conocidos'));
BODY.push(bullets([
  '**Docker no se pudo ejecutar en el equipo de preparación.** WSL 2/virtualización está deshabilitado. La imagen se validó de forma estática y la aplicación se ejecutó con PostgreSQL local; el comando de construcción está en la sección 5 y en `README.md`.',
  '**No hay migraciones.** El Compose usa `synchronize` solo en `development`; producción requiere migraciones revisadas y `synchronize=false`.',
  '**El Compose es de práctica.** No incluye TLS, gestor de secretos, réplicas ni respaldo; no debe usarse tal cual en producción.',
  '**La carga es local y pequeña.** 15 s y 3 clientes no estiman capacidad; solo verifican que el flujo responde sin errores.',
  '**El JWT es stateless.** No hay revocación individual; la vigencia se controla con `JWT_EXPIRES_IN`.',
  '**La extensión no es un sistema de notificaciones.** No autentica, no persiste y no distribuye eventos; es una señal de vida acotada.',
  '**`/students` y `/enrollments` siguen públicos.** Se documentan así para no prometer una protección que el código no aplica; su endurecimiento es una etapa posterior.',
]));

BODY.push(h2('10.2. Cómo completar la evidencia Docker'));
BODY.push(p(
  'En un equipo con Docker operativo, ejecutar los comandos de la sección 5.2 y después `node semana-15/verificar-entrega.mjs`. La salida debe mostrar 28/28; si se quiere conservar la captura del build, añadir `docker compose ... up --build` y reemplazar la Figura 1 por la salida real de la construcción. El resto del documento no cambia.',
));

/* Anexos ------------------------------------------------------------------- */
BODY.push(pageBreak());
BODY.push(h1('Anexo A. Guion de demostración (5 minutos)'));

BODY.push(
  table(
    ['Tiempo', 'Acción', 'Mensaje clave'],
    [
      ['0:00–0:40', 'Mostrar `Dockerfile` y `compose.yaml`', '“Dos etapas, usuario `node`, healthcheck y secretos externos: la imagen no contiene credenciales.”'],
      ['0:40–1:20', 'Mostrar `.env.example` y la lista de variables', '“Nombres y propósito, nunca valores reales. Compose falla si faltan los secretos.”'],
      ['1:20–2:10', 'Arrancar el entorno con Compose', '“PostgreSQL espera saludable y la API publica `/api/v1` y `/docs`.”'],
      ['2:10–3:10', 'Ejecutar `verificar-entrega.mjs`', '“28 comprobaciones: flujo, errores y WebSocket. No es una lista teórica.”'],
      ['3:10–3:50', 'Mostrar `demo-websocket.mjs`', '“Un namespace y un evento: `ping` responde `pong` sin datos de usuarios.”'],
      ['3:50–4:30', 'Mostrar `load-smoke.mjs`', '“87 solicitudes, 0 errores, p95 de 10 ms; es humo local, no capacidad.”'],
      ['4:30–5:00', 'Cerrar con límites', '“Docker no se ejecutó en este equipo por WSL 2; la guía y los scripts completan la reproducción.”'],
    ],
    [1300, 3500, 4554],
  ),
);

BODY.push(h1('Anexo B. Archivos de la entrega'));

BODY.push(
  table(
    ['Archivo', 'Contenido'],
    [
      ['`semana-15/Dockerfile`', 'Imagen multietapa, runtime no privilegiado y healthcheck.'],
      ['`semana-15/compose.yaml`', 'PostgreSQL 16 + API; secretos exigidos desde el entorno.'],
      ['`semana-15/verificar-entrega.mjs`', '28 comprobaciones estáticas y de ejecución.'],
      ['`semana-15/demo-websocket.mjs`', 'Demostración `ping` → `pong`.'],
      ['`semana-15/load-smoke.mjs`', 'Carga local de 15 s y 3 clientes.'],
      ['`semana-15/evidencia-verificacion.txt`', 'Salida real 28/28.'],
      ['`semana-15/evidencia-websocket.txt`', 'Salida real del WebSocket.'],
      ['`semana-15/evidencia-carga.json`', 'Salida real de la carga.'],
      ['`semana-15/capturas/`', 'Figuras incluidas en este documento.'],
      ['`coursehub-api/src/realtime/notifications.gateway.ts`', 'Extensión WebSocket.'],
      ['`coursehub-api/src/app.module.ts`', 'Registro del gateway y `skipIf` del limitador.'],
      ['`coursehub-api/test/realtime.e2e-spec.ts`', 'Prueba e2e del canal en tiempo real.'],
    ],
    [4300, 5054],
  ),
);

BODY.push(h1('Anexo C. Checklist de entrega'));

BODY.push(bullets([
  '☑  Dockerfile multietapa con etapa de build y runtime.',
  '☑  Runtime como `node`, solo dependencias de producción y healthcheck.',
  '☑  `.dockerignore` excluye `.env`, `tokens`, `node_modules`, `dist` y capturas.',
  '☑  Compose exige `DB_PASSWORD` y `JWT_SECRET` y no contiene valores reales.',
  '☑  Guía reproducible de arranque, verificación y detención.',
  '☑  Carga local de 15 s y 3 clientes con observaciones.',
  '☑  Una sola extensión: WebSocket `/notifications`.',
  '☑  Prueba e2e y demostración manual de `ping` → `pong`.',
  '☑  Corrección del limitador global para no romper WebSocket.',
  '☑  Capturas y evidencia generadas desde archivos reales.',
  '☐  `docker build` y `docker compose up` en un equipo con Docker (pendiente por limitación del entorno).',
]));

/* ---------------------------------------------------------------- documento */

const sectPr =
  '<w:sectPr>' +
  '<w:headerReference w:type="default" r:id="rIdHeader"/>' +
  '<w:footerReference w:type="default" r:id="rIdFooter"/>' +
  '<w:pgSz w:w="11906" w:h="16838"/>' +
  '<w:pgMar w:top="1134" w:right="1276" w:bottom="1134" w:left="1276" w:header="567" w:footer="567" w:gutter="0"/>' +
  '</w:sectPr>';

const documentXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  `<w:document ${NS}><w:body>${BODY.join('')}${sectPr}</w:body></w:document>`;

const stylesXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  `<w:styles ${NS}>` +
  '<w:docDefaults><w:rPrDefault><w:rPr>' +
  '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>' +
  '<w:sz w:val="21"/><w:szCs w:val="21"/><w:color w:val="20262D"/>' +
  '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>' +
  '<w:spacing w:after="120" w:line="288" w:lineRule="auto"/>' +
  '</w:pPr></w:pPrDefault></w:docDefaults>' +

  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">' +
  '<w:name w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:spacing w:after="120" w:line="288" w:lineRule="auto"/></w:pPr>' +
  '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>' +
  '<w:sz w:val="21"/><w:szCs w:val="21"/><w:color w:val="20262D"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Title">' +
  '<w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Subtitle"/><w:qFormat/>' +
  '<w:pPr><w:spacing w:before="0" w:after="80"/><w:jc w:val="left"/></w:pPr>' +
  '<w:rPr><w:rFonts w:ascii="Calibri Light" w:hAnsi="Calibri Light"/>' +
  '<w:b/><w:color w:val="1F3864"/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Subtitle">' +
  '<w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:spacing w:before="0" w:after="120"/><w:jc w:val="left"/></w:pPr>' +
  '<w:rPr><w:color w:val="2E74B5"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Heading1">' +
  '<w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:keepLines/>' +
  '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="1F3864"/></w:pBdr>' +
  '<w:spacing w:before="400" w:after="160"/>' +
  '<w:outlineLvl w:val="0"/></w:pPr>' +
  '<w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Heading2">' +
  '<w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="300" w:after="120"/>' +
  '<w:outlineLvl w:val="1"/></w:pPr>' +
  '<w:rPr><w:b/><w:color w:val="2E74B5"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Heading3">' +
  '<w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/>' +
  '<w:outlineLvl w:val="2"/></w:pPr>' +
  '<w:rPr><w:b/><w:color w:val="404040"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="CodeBlock">' +
  '<w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepLines/>' +
  '<w:pBdr>' +
  '<w:top w:val="single" w:sz="4" w:space="6" w:color="D9E1EA"/>' +
  '<w:left w:val="single" w:sz="4" w:space="6" w:color="D9E1EA"/>' +
  '<w:bottom w:val="single" w:sz="4" w:space="6" w:color="D9E1EA"/>' +
  '<w:right w:val="single" w:sz="4" w:space="6" w:color="D9E1EA"/>' +
  '</w:pBdr>' +
  '<w:shd w:val="clear" w:color="auto" w:fill="F4F6F8"/>' +
  '<w:spacing w:before="100" w:after="160" w:line="240" w:lineRule="auto"/>' +
  '<w:ind w:left="113" w:right="113"/></w:pPr>' +
  '<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' +
  '<w:sz w:val="17"/><w:szCs w:val="17"/><w:color w:val="1F2937"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Callout">' +
  '<w:name w:val="Callout"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
  '<w:pPr>' +
  '<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="2E74B5"/></w:pBdr>' +
  '<w:shd w:val="clear" w:color="auto" w:fill="EEF5FF"/>' +
  '<w:spacing w:before="160" w:after="200" w:line="276" w:lineRule="auto"/>' +
  '<w:ind w:left="170" w:right="170"/></w:pPr>' +
  '<w:rPr><w:sz w:val="21"/><w:color w:val="1F3864"/></w:rPr></w:style>' +

  '<w:style w:type="paragraph" w:styleId="Caption">' +
  '<w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:spacing w:before="60" w:after="240"/><w:jc w:val="center"/></w:pPr>' +
  '<w:rPr><w:i/><w:color w:val="595959"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr></w:style>' +

  '</w:styles>';

const headerXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  `<w:hdr ${NS}><w:p><w:pPr>` +
  '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="C9D2DE"/></w:pBdr>' +
  '<w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr>' +
  '<w:r><w:rPr><w:color w:val="808080"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>' +
  `<w:t>${esc(TITULO)}</w:t></w:r></w:p></w:hdr>`;

const field = (instr, placeholder) =>
  '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
  `<w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
  `<w:r><w:t>${placeholder}</w:t></w:r>` +
  '<w:r><w:fldChar w:fldCharType="end"/></w:r>';

const footerRun = (text) =>
  `<w:r><w:rPr><w:color w:val="808080"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;

const footerXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  `<w:ftr ${NS}><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>` +
  footerRun('CourseHub API · Etapa 4 · Semana 15 · Página ') +
  field('PAGE', '1') +
  footerRun(' de ') +
  field('NUMPAGES', '1') +
  '</w:p></w:ftr>';

const contentTypes =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Default Extension="png" ContentType="image/png"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
  '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
  '</Types>';

const rootRels =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
  '</Relationships>';

const documentRels =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
  '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
  IMAGES.map(
    (image) =>
      `<Relationship Id="${image.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${image.file.name}"/>`,
  ).join('') +
  '</Relationships>';

const coreXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
  'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
  `<dc:title>${esc(TITULO)}</dc:title>` +
  '<dc:subject>Entrega de producción y extensión WebSocket</dc:subject>' +
  '<dc:creator>Servidor Web</dc:creator>' +
  '<cp:keywords>Docker, multietapa, Compose, WebSocket, NestJS, carga, producción</cp:keywords>' +
  '<cp:lastModifiedBy>Servidor Web</cp:lastModifiedBy>' +
  '<dcterms:created xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:created>' +
  '<dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:modified>' +
  '</cp:coreProperties>';

const appXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
  'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
  '<Application>CourseHub API</Application><Company>Servidor Web</Company>' +
  '</Properties>';

const entries = [
  { name: '[Content_Types].xml', data: contentTypes },
  { name: '_rels/.rels', data: rootRels },
  { name: 'docProps/core.xml', data: coreXml },
  { name: 'docProps/app.xml', data: appXml },
  { name: 'word/document.xml', data: documentXml },
  { name: 'word/styles.xml', data: stylesXml },
  { name: 'word/header1.xml', data: headerXml },
  { name: 'word/footer1.xml', data: footerXml },
  { name: 'word/_rels/document.xml.rels', data: documentRels },
  ...IMAGES.map((image) => ({
    name: `word/media/${image.file.name}`,
    data: image.file.data,
  })),
];

const output = new URL('./CourseHub-API-Etapa-4-Semana-15.docx', import.meta.url);
await writeFile(output, zip(entries));
console.log(`Documento generado: ${output.pathname}`);
console.log(`Tablas, bloques de código e imágenes incluidos: ${IMAGES.length} imágenes.`);

/* ------------------------------------------------------------------- helpers */

async function loadImage(relativePath) {
  const data = await readFile(new URL(relativePath, import.meta.url));
  const name = relativePath.split('/').pop();
  return { name, data };
}
