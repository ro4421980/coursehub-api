/**
 * Genera el documento Word de la entrega "Etapa 4 · Semana 14".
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

const TITULO = 'CourseHub API — Etapa 4 · Semana 14';

BODY.push(p('SERVIDOR WEB  ·  AVANCE DE ETAPA 4', {
  run: { bold: true, color: '2E74B5', size: 18 },
  spaceAfter: 120,
}));
BODY.push(p('CourseHub API', { style: 'Title' }));
BODY.push(p('Contrato publicado e integración verificable', { style: 'Subtitle' }));
BODY.push(p('Semana 14', {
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
      ['Entregable', 'Contrato OpenAPI publicado, colección Postman y evidencia de ejecución'],
      ['Versión de la API', '1.0 — prefijo `/api/v1`'],
      ['Repositorio', '`…\\ServidorWeb\\coursehub-api`'],
      ['Documento del contrato', '`/docs` (Swagger UI) y `/docs/openapi.json`'],
      ['Fecha de la evidencia', '30 de noviembre de 2026'],
    ],
    [2100, 7254],
  ),
);

BODY.push(p(
  '**Criterio de éxito.** La interfaz pública de la API es comprensible, comprobable y no revela secretos ni detalles internos.',
  { style: 'Callout' },
));

BODY.push(pageBreak());

/* 1 ------------------------------------------------------------------------ */
BODY.push(h1('1. Resumen ejecutivo'));

BODY.push(p(
  'La API de CourseHub publica su interfaz mediante un documento **OpenAPI 3.0.0 generado desde el propio código**. El documento se sirve en `/docs` con Swagger UI para lectura humana y en `/docs/openapi.json` como contrato legible por máquina. Todas las rutas viven bajo el prefijo de versión `/api/v1`, y las operaciones que modifican datos o exponen identidad declaran el esquema de seguridad `access-token` (HTTP Bearer con JWT).',
));
BODY.push(p(
  'La entrega no se limita a describir: se comprobó. Una colección de Postman con cuatro peticiones se contrastó automáticamente contra el contrato (4/4 coinciden) y se ejecutó contra la API local: registro, inicio de sesión, lectura pública del catálogo, creación de un curso con token, lectura del curso creado y consulta de identidad. Además se provocaron los errores `401`, `403` y `404` para confirmar que están documentados y que el cuerpo de error no filtra información interna.',
));

BODY.push(
  table(
    ['Métrica', 'Resultado medido'],
    [
      ['Rutas publicadas en el contrato', '12'],
      ['Operaciones documentadas', '19'],
      ['Operaciones con Bearer JWT declarado', '4'],
      ['Esquema de seguridad', '`access-token` · http / bearer / JWT'],
      ['Versión explícita', '`1.0` · prefijo real `/api/v1` (12/12 rutas)'],
      ['Peticiones de la colección que coinciden con el contrato', '4 / 4'],
      ['Pasos del flujo ejecutados con respuesta 2xx', '6 / 6'],
      ['Errores documentados y verificados en ejecución', '401, 403 y 404'],
      ['Secretos almacenados en la colección', '0'],
      ['Resultado de la verificación automática', 'Contrato y cliente coinciden'],
    ],
    [5200, 4154],
  ),
);

/* 2 ------------------------------------------------------------------------ */
BODY.push(h1('2. Alcance obligatorio y evidencia'));

BODY.push(
  table(
    ['Requisito de la consigna', 'Dónde se cumple', 'Estado'],
    [
      [
        'Swagger/OpenAPI describe los recursos principales, DTO y respuestas relevantes.',
        'Secciones 3, 4 y 5 de este documento; `src/main.ts`, controladores y DTO anotados con `@nestjs/swagger`.',
        'Cumplido',
      ],
      [
        'Las rutas protegidas documentan Bearer JWT y los errores 401 y 403.',
        'Sección 6; `@ApiBearerAuth(\'access-token\')`, `@ApiUnauthorizedResponse` y `@ApiForbiddenResponse` en los controladores.',
        'Cumplido',
      ],
      [
        'La API expone una versión explícita y la documentación coincide con sus rutas.',
        'Sección 3.2; `setGlobalPrefix(\'api/v1\')` y `setVersion(\'1.0\')`. Verificado: 12/12 rutas con el prefijo.',
        'Cumplido',
      ],
      [
        'El repositorio contiene una colección con variables seguras para el flujo principal.',
        'Sección 7; `semana-14/coursehub-postman.collection.json`.',
        'Cumplido',
      ],
      [
        'Una ejecución contra la API local demuestra que cliente y contrato coinciden.',
        'Sección 8 y 9; `evidencia-ejecucion.txt` y capturas de Swagger UI.',
        'Cumplido',
      ],
      [
        'Demostración: desde una colección nueva, registrar o iniciar sesión, leer un recurso y ejecutar una operación protegida, señalando dónde el contrato documenta cada paso.',
        'Sección 8.2 (tabla paso a paso con la referencia al contrato) y Anexo A (guion).',
        'Cumplido',
      ],
    ],
    [3200, 5254, 900],
  ),
);

/* 3 ------------------------------------------------------------------------ */
BODY.push(h1('3. El contrato publicado'));

BODY.push(h2('3.1. Dónde vive la documentación'));
BODY.push(
  table(
    ['Elemento', 'Ubicación', 'Para qué sirve'],
    [
      ['Swagger UI', '`http://localhost:3000/docs`', 'Lectura humana, exploración y botón “Try it out”.'],
      ['Contrato JSON', '`http://localhost:3000/docs/openapi.json`', 'Consumo por herramientas y verificación automática.'],
      ['Prefijo de versión', '`/api/v1`', 'Aísla la versión pública de la implementación.'],
      ['Esquema de seguridad', '`components.securitySchemes.access-token`', 'Indica cómo enviar el JWT en las rutas protegidas.'],
    ],
    [2000, 3600, 3754],
  ),
);

BODY.push(h2('3.2. Versión explícita'));
BODY.push(p(
  'La versión se declara en dos lugares que deben coincidir: el prefijo global de la aplicación y el campo `info.version` del documento. El prefijo se aplica en `main.ts` antes de generar el contrato, por lo que las rutas publicadas ya incluyen `/api/v1`; el cliente no tiene que adivinarlo.',
));
BODY.push(code(`// src/main.ts
app.setGlobalPrefix('api/v1');

const document = SwaggerModule.createDocument(
  app,
  new DocumentBuilder()
    .setTitle('CourseHub API')
    .setDescription('API REST para cursos, usuarios y matrículas.')
    .setVersion('1.0')
    .addServer('/')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .build(),
);

SwaggerModule.setup('docs', app, document, {
  jsonDocumentUrl: 'docs/openapi.json',
});`));
BODY.push(p(
  'El servidor se declara como ruta relativa (`/`), de modo que Swagger UI resuelve las peticiones contra el mismo origen donde se publica la documentación. Así el contrato funciona en local y en cualquier entorno sin reescribir una URL fija.',
));

BODY.push(h2('3.3. Cómo se declara el esquema Bearer'));
BODY.push(code(`"components": {
  "securitySchemes": {
    "access-token": {
      "type": "http",
      "scheme": "bearer",
      "bearerFormat": "JWT"
    }
  }
}`));
BODY.push(p(
  'Cada operación protegida referencia ese esquema con `security: [{ "access-token": [] }]`, que en Swagger UI se representa con el candado y habilita el botón **Authorize**. El token se envía como `Authorization: Bearer <jwt>`.',
));

/* 4 ------------------------------------------------------------------------ */
BODY.push(h1('4. Recursos y operaciones documentadas'));

BODY.push(p(
  'El contrato publica 12 rutas y 19 operaciones agrupadas por etiqueta. La columna “Seguridad” indica lo que el contrato promete; las rutas sin candado son públicas por decisión de alcance (ver sección 13).',
));

BODY.push(
  table(
    ['Método', 'Ruta', 'Resumen', 'Seguridad'],
    [
      ['GET', '`/api/v1`', 'Mensaje de bienvenida del servicio', 'Pública'],
      ['GET', '`/api/v1/welcome`', 'Mensaje de bienvenida', 'Pública'],
      ['GET', '`/api/v1/courses`', 'Lista cursos con filtros y paginación', 'Pública'],
      ['POST', '`/api/v1/courses`', 'Crea un curso como usuario autenticado', 'Bearer JWT'],
      ['GET', '`/api/v1/courses/{id}`', 'Obtiene un curso por identificador', 'Pública'],
      ['PATCH', '`/api/v1/courses/{id}`', 'Actualiza un curso propio o como administrador', 'Bearer JWT + rol'],
      ['DELETE', '`/api/v1/courses/{id}`', 'Elimina un curso como administrador', 'Bearer JWT + admin'],
      ['POST', '`/api/v1/auth/register`', 'Registra una cuenta con rol student', 'Pública'],
      ['POST', '`/api/v1/auth/login`', 'Inicia sesión y entrega un JWT', 'Pública · límite de intentos'],
      ['GET', '`/api/v1/auth/me`', 'Devuelve la identidad del JWT autenticado', 'Bearer JWT'],
      ['POST', '`/api/v1/enrollments`', 'Matricula a un estudiante en un curso', 'Pública'],
      ['GET', '`/api/v1/enrollments`', 'Lista matrículas', 'Pública'],
      ['DELETE', '`/api/v1/enrollments/{id}`', 'Elimina una matrícula', 'Pública'],
      ['GET', '`/api/v1/students`', 'Lista estudiantes con filtros', 'Pública'],
      ['POST', '`/api/v1/students`', 'Registra un estudiante', 'Pública'],
      ['GET', '`/api/v1/students/{id}`', 'Obtiene un estudiante por identificador', 'Pública'],
      ['PATCH', '`/api/v1/students/{id}`', 'Actualiza un estudiante', 'Pública'],
      ['DELETE', '`/api/v1/students/{id}`', 'Elimina un estudiante', 'Pública'],
      ['PATCH', '`/api/v1/students/{id}/status`', 'Alterna el estado activo del estudiante', 'Pública'],
    ],
    [900, 2900, 4054, 1500],
  ),
);

/* 5 ------------------------------------------------------------------------ */
BODY.push(h1('5. DTO y respuestas relevantes'));

BODY.push(h2('5.1. Cuerpos de entrada'));
BODY.push(
  table(
    ['DTO', 'Campo', 'Tipo', 'Obligatorio', 'Reglas'],
    [
      ['CreateCourseDto', '`title`', 'string', 'Sí', 'No vacío. Ejemplo: `NestJS`.'],
      ['CreateCourseDto', '`level`', 'string', 'Sí', '`beginner` · `intermediate` · `advanced`.'],
      ['UpdateCourseDto', '`title`', 'string', 'No', 'Actualización parcial (`PartialType`).'],
      ['UpdateCourseDto', '`level`', 'string', 'No', 'Actualización parcial (`PartialType`).'],
      ['CoursesQueryDto', '`level`', 'string', 'No', 'Filtro por nivel.'],
      ['CoursesQueryDto', '`page`', 'integer', 'No', '≥ 1. Por defecto 1.'],
      ['CoursesQueryDto', '`limit`', 'integer', 'No', 'Entre 1 y 50. Por defecto 10.'],
      ['CoursesQueryDto', '`sortBy`', 'string', 'No', '`id` · `title` · `level`. Por defecto `id`.'],
      ['CoursesQueryDto', '`order`', 'string', 'No', '`ASC` · `DESC`. Por defecto `ASC`.'],
      ['CreateUserDto (registro)', '`email`', 'string', 'Sí', 'Correo válido, máximo 150; se normaliza a minúsculas.'],
      ['CreateUserDto (registro)', '`password`', 'string', 'Sí', 'Entre 8 y 72 caracteres y bytes.'],
      ['LoginDto', '`email`', 'string', 'Sí', 'Mismo formato que el registro.'],
      ['LoginDto', '`password`', 'string', 'Sí', 'Mismo rango que el registro.'],
    ],
    [2500, 1500, 1100, 1254, 3000],
  ),
);

BODY.push(h2('5.2. Cuerpos de respuesta'));
BODY.push(
  table(
    ['DTO', 'Campo', 'Tipo', 'Observación'],
    [
      ['CourseResponseDto', '`id`', 'number', 'Identificador del curso.'],
      ['CourseResponseDto', '`title`', 'string', 'Título del curso.'],
      ['CourseResponseDto', '`level`', 'string', 'Nivel del curso.'],
      ['CourseResponseDto', '`createdByUserId`', 'number · null', 'Propietario; `null` si no se registró.'],
      ['CoursePageResponseDto', '`items`', 'CourseResponseDto[]', 'Página de resultados.'],
      ['CoursePageResponseDto', '`meta`', 'object', '`total`, `page`, `limit`, `totalPages`.'],
      ['RegisteredUserResponseDto', '`id`, `email`, `role`, `createdAt`', 'varios', 'Sin contraseña ni hash.'],
      ['LoginResponseDto', '`accessToken`', 'string', 'JWT firmado; el ejemplo está truncado.'],
      ['LoginResponseDto', '`user`', 'RegisteredUserResponseDto', 'Datos públicos de la cuenta.'],
      ['AuthenticatedUserResponseDto', '`id`, `email`, `role`', 'varios', 'Identidad derivada del token.'],
    ],
    [2900, 2500, 1900, 2054],
  ),
);

BODY.push(h2('5.3. Ejemplo de respuesta paginada'));
BODY.push(code(`{
  "items": [
    { "id": 5, "title": "NestJS", "level": "beginner", "createdByUserId": 2 }
  ],
  "meta": { "total": 25, "page": 1, "limit": 10, "totalPages": 3 }
}`));
BODY.push(p(
  'Los ejemplos del contrato usan datos sintéticos (`student@example.test`, `NestJS`, ids pequeños). No reproducen correos, tokens ni credenciales reales.',
));

/* 6 ------------------------------------------------------------------------ */
BODY.push(h1('6. Seguridad: rutas protegidas, 401 y 403'));

BODY.push(h2('6.1. Declaración en el código'));
BODY.push(code(`// src/courses/courses.controller.ts
@Patch(':id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.TEACHER)
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Falta un JWT válido.' })
@ApiForbiddenResponse({
  description: 'El rol o la propiedad no autorizan la operación.',
})
@ApiNotFoundResponse({ description: 'El curso no existe.' })
update(...) { ... }`));
BODY.push(p(
  'La anotación `@ApiBearerAuth` y las respuestas de error se declaran junto al guard que realmente las produce. El contrato no describe una protección que el código no aplique, ni al revés.',
));

BODY.push(h2('6.2. Rutas protegidas y regla de autorización'));
BODY.push(
  table(
    ['Operación', 'Autenticación', 'Autorización', 'Errores documentados'],
    [
      ['POST `/courses`', 'JWT válido', 'Cualquier rol autenticado', '400, 401'],
      ['PATCH `/courses/{id}`', 'JWT válido', '`admin`, o `teacher` propietario', '400, 401, 403, 404'],
      ['DELETE `/courses/{id}`', 'JWT válido', 'Solo `admin`', '400, 401, 403, 404'],
      ['GET `/auth/me`', 'JWT válido', 'El propio token', '401'],
    ],
    [2400, 1900, 2754, 2300],
  ),
);

BODY.push(h2('6.3. Diferencia entre 401 y 403'));
BODY.push(
  table(
    ['Código', 'Significado', 'Cuándo lo devuelve la API', 'Cómo se comprobó'],
    [
      [
        '401 Unauthorized',
        'No hay identidad válida.',
        'Falta la cabecera `Authorization`, el token está vencido o su firma no es válida.',
        '`GET /auth/me` sin token → 401.',
      ],
      [
        '403 Forbidden',
        'La identidad es válida, pero no tiene permiso.',
        'El rol no está autorizado o el docente no es propietario del curso.',
        '`PATCH /courses/{id}` con token de `student` → 403.',
      ],
    ],
    [1700, 2100, 3554, 2000],
  ),
);
BODY.push(p(
  'Separar ambos códigos importa: el cliente sabe si debe volver a autenticarse (401) o si simplemente no puede hacer esa operación (403).',
));

BODY.push(h2('6.4. Formato uniforme de error'));
BODY.push(p(
  'Todas las excepciones pasan por un filtro global que devuelve la misma forma y añade un identificador de petición. Los errores 5xx se registran en el servidor, pero al cliente solo le llega un mensaje genérico.',
));
BODY.push(code(`{
  "statusCode": 401,
  "error": "Unauthorized",
  "message": "Falta un JWT válido.",
  "path": "/api/v1/auth/me",
  "timestamp": "2026-11-30T09:15:42.130Z",
  "requestId": "0f0c8c1e-5c1a-4d7f-9f0e-2b6a1f0f0d21"
}`));
BODY.push(
  table(
    ['Campo', 'Contenido'],
    [
      ['`statusCode`', 'Código HTTP real de la respuesta.'],
      ['`error`', 'Etiqueta legible derivada del código.'],
      ['`message`', 'Mensaje de negocio o de validación; nunca una traza.'],
      ['`path`', 'Ruta solicitada, útil para soporte.'],
      ['`timestamp`', 'Momento del error en ISO 8601.'],
      ['`requestId`', 'Correlación con los registros del servidor; también viaja en `x-request-id`.'],
    ],
    [2100, 7254],
  ),
);

BODY.push(h2('6.5. Qué no se revela'));
BODY.push(bullets([
  'El registro devuelve `id`, `email`, `role` y `createdAt`; **nunca** la contraseña ni su hash.',
  'Un inicio de sesión fallido responde `401` con el mensaje genérico `Invalid credentials`, sin indicar si el correo existe.',
  'Los errores 5xx se registran con traza en el servidor y se responden como `Internal server error`.',
  'El contrato no incluye valores reales de `JWT_SECRET`, cadenas de conexión ni rutas del sistema de archivos.',
  'La colección no precarga tokens: el `accessToken` se llena en tiempo de ejecución y no se exporta.',
]));

/* 7 ------------------------------------------------------------------------ */
BODY.push(h1('7. La colección de Postman'));

BODY.push(p(
  'El archivo `semana-14/coursehub-postman.collection.json` (formato v2.1.0) reproduce el flujo principal con cuatro peticiones encadenadas. Se importa con **Import → File** y se ejecuta con el Collection Runner o petición por petición.',
));

BODY.push(h2('7.1. Variables de la colección'));
BODY.push(
  table(
    ['Variable', 'Valor', 'Función'],
    [
      ['`baseUrl`', '`http://localhost:3000/api/v1`', 'Origen y prefijo de versión; se cambia en un solo lugar.'],
      ['`email`', 'vacío', 'Se genera como `student-<marca de tiempo>@example.test` antes del registro.'],
      ['`password`', '`Practice-Password-2026`', 'Contraseña sintética de práctica; no es una credencial real.'],
      ['`accessToken`', 'vacío', 'Se guarda automáticamente desde la respuesta del login.'],
    ],
    [1800, 3400, 4154],
  ),
);
BODY.push(p(
  'Ninguna variable contiene un secreto real. La contraseña es un valor de práctica declarado en el propio repositorio y el token nunca se escribe a mano: lo captura un script de prueba y vive solo en la sesión de Postman.',
));

BODY.push(h2('7.2. Pasos y comprobaciones automáticas'));
BODY.push(
  table(
    ['#', 'Petición', 'Qué comprueba el script', 'Operación del contrato'],
    [
      [
        '1',
        'POST `{{baseUrl}}/auth/register`',
        'Genera el correo si falta; exige `201`; verifica que la respuesta **no** tenga `password` ni `passwordHash`.',
        '`POST /api/v1/auth/register` → 201',
      ],
      [
        '2',
        'POST `{{baseUrl}}/auth/login`',
        'Exige `200`, comprueba que exista `accessToken` y lo guarda en `{{accessToken}}`.',
        '`POST /api/v1/auth/login` → 200',
      ],
      [
        '3',
        'GET `{{baseUrl}}/courses`',
        'Exige `200`: el catálogo es público.',
        '`GET /api/v1/courses` → 200',
      ],
      [
        '4',
        'GET `{{baseUrl}}/auth/me` con Bearer',
        'Exige `200` y que el `email` devuelto coincida con el registrado.',
        '`GET /api/v1/auth/me` → 200 · 401',
      ],
    ],
    [600, 2900, 4154, 1700],
  ),
);

BODY.push(h2('7.3. Por qué la colección es segura de publicar'));
BODY.push(bullets([
  'No contiene tokens, cookies ni credenciales de un entorno real.',
  'El correo se genera en cada ejecución, así que no identifica a una persona.',
  'El script de prueba falla si la respuesta del registro incluyera la contraseña o su hash: la seguridad se verifica, no se supone.',
  'Si se vuelve a ejecutar, basta con borrar la variable `email` para que se cree una cuenta nueva y se evite el `409` por correo duplicado.',
]));

/* 8 ------------------------------------------------------------------------ */
BODY.push(h1('8. Demostración ejecutada contra la API local'));

BODY.push(h2('8.1. Preparación'));
BODY.push(code(`cd C:\\Users\\anco_\\OneDrive\\Documentos\\Universidad\\ServidorWeb\\coursehub-api
npm run build
node dist/main.js            # API en http://localhost:3000

# En otra terminal, desde la carpeta de la entrega:
cd ..\\semana-14
node verificar-contrato.mjs  # verifica contrato y ejecuta el flujo`));

BODY.push(h2('8.2. Paso a paso y referencia en el contrato'));
BODY.push(
  table(
    ['#', 'Acción', 'Petición real', 'Resultado', 'Dónde lo documenta el contrato'],
    [
      ['1', 'Registrar cuenta', 'POST `/api/v1/auth/register`', '201', 'Etiqueta **Autenticación** → `POST /auth/register`, respuesta 201 `RegisteredUserResponseDto`, 400 y 409.'],
      ['2', 'Iniciar sesión', 'POST `/api/v1/auth/login`', '200', 'Etiqueta **Autenticación** → `POST /auth/login`, 200 `LoginResponseDto.accessToken`, 401 y 429.'],
      ['3', 'Leer el catálogo', 'GET `/api/v1/courses?page=1&limit=5`', '200', 'Etiqueta **Cursos** → `GET /courses`, 200 `CoursePageResponseDto`, 400 por consulta inválida.'],
      ['4', 'Operación protegida: crear', 'POST `/api/v1/courses` + Bearer', '201', 'Etiqueta **Cursos** → `POST /courses`, candado y `security: access-token`, 201 `CourseResponseDto`, 401.'],
      ['5', 'Leer el recurso creado', 'GET `/api/v1/courses/6`', '200', 'Etiqueta **Cursos** → `GET /courses/{id}`, 200 `CourseResponseDto`, 400 y 404.'],
      ['6', 'Operación protegida: identidad', 'GET `/api/v1/auth/me` + Bearer', '200', 'Etiqueta **Autenticación** → `GET /auth/me`, candado, 200 `AuthenticatedUserResponseDto`, 401.'],
      ['7', 'Error de autenticación', 'GET `/api/v1/auth/me` sin token', '401', 'Misma operación → 401 “Falta un JWT válido.”.'],
      ['8', 'Error de autorización', 'PATCH `/api/v1/courses/6` con rol `student`', '403', 'Etiqueta **Cursos** → `PATCH /courses/{id}` → 403 “El rol o la propiedad no autorizan la operación.”.'],
      ['9', 'Recurso inexistente', 'GET `/api/v1/courses/999999`', '404', 'Etiqueta **Cursos** → `GET /courses/{id}` → 404 “El curso no existe.”.'],
    ],
    [500, 2000, 2700, 900, 3254],
  ),
);

BODY.push(h2('8.3. Salida real de la ejecución'));
BODY.push(p('Salida íntegra de `semana-14/evidencia-ejecucion.txt`, generada por el script de verificación. Este bloque se inserta desde el archivo, no se copia a mano:'));
BODY.push(code((await readFile(new URL('./evidencia-ejecucion.txt', import.meta.url), 'utf8')).trimEnd()));

BODY.push(h2('8.4. Capturas del contrato publicado'));
BODY.push(p(
  'Vista general de Swagger UI. Los candados marcan exactamente las cuatro operaciones que declaran Bearer JWT; el selector de servidor muestra `/` y la versión `1.0` aparece junto al título.',
));
BODY.push(image(
  await loadImage('capturas/contrato-vista-general.png'),
  'Figura 1. Swagger UI en /docs: versión 1.0, servidor y candados en las rutas protegidas.',
  8800,
));
BODY.push(p(
  'Detalle de una operación protegida. Además del candado, el contrato enumera las respuestas `400`, `401`, `403` y `404`, y el cuerpo de ejemplo usa datos sintéticos.',
));
BODY.push(image(
  await loadImage('capturas/contrato-operacion-protegida.png'),
  'Figura 2. PATCH /api/v1/courses/{id}: seguridad declarada y errores documentados.',
  8800,
));

BODY.push(h2('8.5. Qué demuestra la ejecución'));
BODY.push(bullets([
  '**El cliente y el contrato coinciden:** las cuatro peticiones de la colección existen en el documento con el mismo método y ruta.',
  '**La protección es real, no decorativa:** sin token la API responde 401; con un token de estudiante, la operación reservada responde 403.',
  '**Los errores son estables:** el cuerpo siempre tiene los mismos seis campos y no incluye trazas ni detalles internos.',
  '**El flujo es reproducible:** los datos son sintéticos y el correo se genera en cada ejecución.',
]));

/* 9 ------------------------------------------------------------------------ */
BODY.push(h1('9. Verificación automática contrato ↔ colección'));

BODY.push(p(
  'El script `verificar-contrato.mjs` convierte la comprobación en algo repetible: descarga el contrato publicado, recorre la colección y compara método, ruta, protección y variables antes de ejecutar el flujo. Termina con código de salida distinto de cero si algo no coincide, por lo que puede integrarse en CI.',
));
BODY.push(
  table(
    ['Comprobación', 'Resultado'],
    [
      ['Todas las rutas usan el prefijo de versión', '12 / 12'],
      ['El documento declara `servers`', 'Sí (`/`)'],
      ['El esquema `access-token` es HTTP Bearer JWT', 'Sí'],
      ['Cada petición de la colección existe en el contrato', '4 / 4'],
      ['La protección declarada coincide con el uso de token en la colección', '4 / 4'],
      ['La colección no precarga secretos', '0 tokens'],
      ['El flujo principal responde 2xx', '6 / 6'],
      ['Los errores 401, 403 y 404 se comportan como se documenta', '3 / 3'],
      ['El cuerpo de error tiene los seis campos y ninguna traza', 'Sí'],
    ],
    [7100, 2254],
  ),
);
BODY.push(p(
  'La verificación se apoya en el contrato que la API sirve en ejecución, no en una copia manual. Si alguien renombra una ruta o retira una anotación de Swagger, la comprobación falla.',
));

/* 10 ----------------------------------------------------------------------- */
BODY.push(h1('10. Correcciones aplicadas durante la revisión'));

BODY.push(p(
  'Al contrastar el contrato con la ejecución real aparecieron dos desajustes. Ambos se corrigieron y se volvió a generar el documento antes de tomar la evidencia de la sección 8.',
));
BODY.push(
  table(
    ['Hallazgo', 'Corrección', 'Archivo'],
    [
      [
        '`page` y `limit` se publicaban como `type: object`, aunque la API acepta enteros. Un cliente generado desde el contrato habría enviado un tipo incorrecto.',
        'Se declaró `type: Number`; el contrato ahora publica `integer` con mínimo y máximo.',
        '`src/courses/dto/courses-query.dto.ts`',
      ],
      [
        'El documento no declaraba servidor, así que Swagger UI no tenía una base clara para “Try it out”.',
        'Se añadió `addServer(\'/\')`, que resuelve contra el mismo origen.',
        '`src/main.ts`',
      ],
    ],
    [4200, 3400, 1754],
  ),
);
BODY.push(p(
  'Estos ajustes ejemplifican el criterio de la etapa: el contrato es útil solo si un cliente puede confiar en él. Documentar `object` donde se espera un número habría sido una promesa incumplida.',
));

/* 11 ----------------------------------------------------------------------- */
BODY.push(h1('11. Reproducción desde cero'));

BODY.push(p('Requisitos: Node.js ≥ 24.20, PostgreSQL local con la base configurada en `.env` y dependencias instaladas.'));
BODY.push(code(`# 1. API
cd C:\\Users\\anco_\\OneDrive\\Documentos\\Universidad\\ServidorWeb\\coursehub-api
npm install
npm run build
node dist/main.js

# 2. Contrato
#    Navegador:  http://localhost:3000/docs
#    JSON:       http://localhost:3000/docs/openapi.json

# 3. Verificación automática y flujo real
cd ..\\semana-14
node verificar-contrato.mjs

# 4. Postman
#    Import → File → coursehub-postman.collection.json
#    Ejecutar la colección con baseUrl = http://localhost:3000/api/v1`));
BODY.push(p(
  'Si se repite la ejecución, borrar la variable `email` de la colección para que el registro genere una cuenta nueva y no choque con el `409` por correo duplicado.',
));

/* 12 ----------------------------------------------------------------------- */
BODY.push(h1('12. Lista de evidencia para entregar'));

const checks = [
  'Contrato OpenAPI 3.0.0 publicado en `/docs` y en `/docs/openapi.json`.',
  '12 rutas y 19 operaciones con DTO y respuestas relevantes.',
  'Bearer JWT declarado en las cuatro operaciones protegidas.',
  'Errores `401` y `403` documentados y verificados en ejecución.',
  'Versión explícita `1.0` coherente con el prefijo real `/api/v1`.',
  'Colección de Postman con variables y sin secretos; 4/4 peticiones coinciden.',
  'Ejecución real contra la API local: 6 pasos 2xx y 3 errores controlados.',
  'Capturas de Swagger UI incluidas en este documento.',
  'Script reproducible de verificación (`verificar-contrato.mjs`).',
];
BODY.push(bullets(checks.map((item) => `☑  ${item}`)));

/* 13 ----------------------------------------------------------------------- */
BODY.push(h1('13. Limitaciones y decisiones de alcance'));

BODY.push(bullets([
  '`/students` y `/enrollments` siguen sin autorización; se documentan como públicas para no prometer una protección que el código no aplica. Su endurecimiento corresponde a una etapa posterior y ya está anotado en el README del proyecto.',
  'El canal WebSocket de notificaciones no forma parte del contrato HTTP de esta entrega.',
  'El JWT es stateless: no hay revocación individual; la vigencia se controla por configuración (`JWT_EXPIRES_IN`).',
  'El límite de intentos se documenta de forma explícita en `/auth/login` (`429`). El límite global de 100 peticiones por minuto no se repite en cada operación para no duplicar la misma regla 19 veces.',
  'La colección valida el flujo principal y los errores de autorización; no cubre pruebas de carga, concurrencia ni migraciones.',
  'Los datos de la demostración son sintéticos y la base local es descartable.',
]));

/* Anexos ------------------------------------------------------------------- */
BODY.push(pageBreak());
BODY.push(h1('Anexo A. Guion de demostración (5 minutos)'));

BODY.push(
  table(
    ['Tiempo', 'Acción', 'Mensaje clave'],
    [
      ['0:00–0:45', 'Abrir `/docs`', '“La versión 1.0 y el servidor están declarados; los candados marcan las rutas que exigen JWT.”'],
      ['0:45–1:30', 'Abrir `/docs/openapi.json`', '“El mismo contrato, legible por máquina: `info.version`, `servers` y `securitySchemes`.”'],
      ['1:30–2:30', 'Expandir `POST /auth/register` y `POST /auth/login`', '“Los DTO y las respuestas están tipados; el registro nunca devuelve la contraseña.”'],
      ['2:30–3:30', 'Ejecutar la colección: registro, login y `GET /courses`', '“El token se guarda solo y el catálogo es público.”'],
      ['3:30–4:20', '`GET /auth/me` con Bearer; luego sin token; luego `PATCH` como estudiante', '“200 con token, 401 sin token y 403 cuando el rol no alcanza: cada código está documentado.”'],
      ['4:20–5:00', 'Mostrar la tabla de coincidencia 4/4', '“El cliente y el contrato no solo se parecen: se comprueban.”'],
    ],
    [1400, 3500, 4454],
  ),
);

BODY.push(h1('Anexo B. Archivos de la entrega'));

BODY.push(
  table(
    ['Archivo', 'Contenido'],
    [
      ['`semana-14/coursehub-postman.collection.json`', 'Colección v2.1.0 con variables y scripts de prueba.'],
      ['`semana-14/verificar-contrato.mjs`', 'Verificación automática contrato ↔ colección y ejecución del flujo.'],
      ['`semana-14/evidencia-ejecucion.txt`', 'Salida real de la verificación.'],
      ['`semana-14/capturas/contrato-vista-general.png`', 'Swagger UI completa.'],
      ['`semana-14/capturas/contrato-operacion-protegida.png`', 'Detalle de una operación protegida.'],
      ['`semana-14/README.md`', 'Instrucciones breves de la entrega.'],
      ['`coursehub-api/src/main.ts`', 'Prefijo de versión, documento OpenAPI y servidor.'],
      ['`coursehub-api/src/auth/auth.controller.ts`', 'Registro, login y `/auth/me` documentados.'],
      ['`coursehub-api/src/courses/courses.controller.ts`', 'CRUD de cursos con Bearer, roles y errores.'],
      ['`coursehub-api/src/courses/dto/courses-query.dto.ts`', 'Tipos corregidos de `page` y `limit`.'],
    ],
    [4300, 5054],
  ),
);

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
  footerRun('CourseHub API · Etapa 4 · Semana 14 · Página ') +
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
  '<dc:subject>Contrato publicado e integración verificable</dc:subject>' +
  '<dc:creator>Servidor Web</dc:creator>' +
  '<cp:keywords>OpenAPI, Swagger, Postman, NestJS, JWT, contrato</cp:keywords>' +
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

const output = new URL('./CourseHub-API-Etapa-4-Semana-14.docx', import.meta.url);
await writeFile(output, zip(entries));
console.log(`Documento generado: ${output.pathname}`);
console.log(`Tablas, bloques de código e imágenes incluidos: ${IMAGES.length} imágenes.`);

/* ------------------------------------------------------------------- helpers */

async function loadImage(relativePath) {
  const data = await readFile(new URL(relativePath, import.meta.url));
  const name = relativePath.split('/').pop();
  return { name, data };
}
