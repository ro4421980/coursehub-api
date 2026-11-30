/**
 * Verifica que la colección de Postman y el contrato OpenAPI publicado
 * coincidan, y ejecuta el flujo principal contra la API local.
 *
 * Uso:
 *   node verificar-contrato.mjs [http://localhost:3000]
 *
 * No imprime tokens ni contraseñas: solo códigos de estado y campos públicos.
 */
import { readFile } from 'node:fs/promises';

const origin = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const collectionPath = new URL(
  './coursehub-postman.collection.json',
  import.meta.url,
);

const lines = [];
const log = (text = '') => {
  lines.push(text);
  console.log(text);
};

const fail = (message) => {
  log(`FALLO  ${message}`);
  process.exitCode = 1;
};

const collection = JSON.parse(await readFile(collectionPath, 'utf8'));
const contractResponse = await fetch(`${origin}/docs/openapi.json`);
if (!contractResponse.ok) {
  throw new Error(
    `El contrato no está disponible: HTTP ${contractResponse.status}`,
  );
}
const contract = await contractResponse.json();

log('CourseHub API · verificación contrato ↔ colección');
log(`Origen: ${origin}`);
log(`Contrato: OpenAPI ${contract.openapi} · ${contract.info.title} v${contract.info.version}`);
log();

/* ---------------------------------------------------------------- 1. Contrato */

log('1. El contrato describe la versión explícita');
const versionPrefix = '/api/v1';
const paths = Object.keys(contract.paths);
const outsidePrefix = paths.filter((path) => !path.startsWith(versionPrefix));
log(`   Rutas publicadas: ${paths.length}`);
log(`   Prefijo ${versionPrefix}: ${paths.length - outsidePrefix.length}/${paths.length}`);
if (outsidePrefix.length > 0) {
  fail(`rutas fuera de ${versionPrefix}: ${outsidePrefix.join(', ')}`);
}
const servers = (contract.servers ?? []).map((server) => server.url);
log(`   servers: ${servers.length > 0 ? servers.join(', ') : '(no declarado)'}`);
if (servers.length === 0) {
  fail('el contrato no declara servers');
}

log();
log('2. Esquema de seguridad Bearer JWT');
const scheme = contract.components?.securitySchemes?.['access-token'];
log(`   access-token: ${scheme?.type} / ${scheme?.scheme} / ${scheme?.bearerFormat}`);
if (scheme?.scheme !== 'bearer' || scheme?.type !== 'http') {
  fail('el esquema access-token no es HTTP Bearer');
}

/* ------------------------------------------------------------- 2. Colección */

log();
log('3. Cada petición de la colección existe en el contrato');
const variables = Object.fromEntries(
  (collection.variable ?? []).map((item) => [item.key, item.value]),
);
const baseUrl = variables.baseUrl ?? '';
const basePath = new URL(baseUrl).pathname.replace(/\/$/, '');
log(`   baseUrl: ${baseUrl}`);

const requests = [];
for (const item of collection.item ?? []) {
  const rawUrl = typeof item.request.url === 'string'
    ? item.request.url
    : item.request.url.raw;
  const path = rawUrl.replace('{{baseUrl}}', basePath).split('?')[0];
  const method = item.request.method.toLowerCase();
  requests.push({ name: item.name, method, path, auth: item.request.auth });
}

let contractMatches = 0;
for (const request of requests) {
  const operation = contract.paths[request.path]?.[request.method];
  const label = `${request.method.toUpperCase()} ${request.path}`;
  if (!operation) {
    fail(`${request.name}: ${label} no existe en el contrato`);
    continue;
  }
  contractMatches += 1;
  const protectedByContract = Boolean(operation.security?.length);
  const usesToken = request.auth?.type === 'bearer';
  const flag = protectedByContract === usesToken ? 'OK   ' : 'AVISO';
  log(`   ${flag} ${label} · ${protectedByContract ? 'protegida' : 'pública'}`);
}
log(`   Coincidencias: ${contractMatches}/${requests.length}`);

log();
log('4. La colección no contiene secretos reales');
const suspicious = Object.entries(variables).filter(([key, value]) =>
  key.toLowerCase().includes('token') && String(value).trim() !== '',
);
for (const [key, value] of Object.entries(variables)) {
  const shown = /token|password|secret/i.test(key)
    ? (String(value).trim() === '' ? '(vacío)' : '(valor de práctica)')
    : value;
  log(`   ${key} = ${shown}`);
}
if (suspicious.length > 0) {
  fail(`variables con token precargado: ${suspicious.map(([key]) => key).join(', ')}`);
}

/* ---------------------------------------------------------------- 3. Flujo */

log();
log('5. Ejecución real del flujo contra la API local');

const email = `student-${Date.now()}@example.test`;
const password = variables.password || 'Practice-Password-2026';

const call = async (label, method, path, { token, body } = {}) => {
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  log(`   ${String(response.status).padEnd(3)} ${method.padEnd(6)} ${path}  ← ${label}`);
  return { status: response.status, json };
};

const register = await call('registro de cuenta de práctica', 'POST', `${basePath}/auth/register`, {
  body: { email, password },
});
if (register.status !== 201) fail(`el registro devolvió ${register.status}`);
if (register.json && ('password' in register.json || 'passwordHash' in register.json)) {
  fail('el registro devuelve la contraseña o su hash');
}

const login = await call('inicio de sesión', 'POST', `${basePath}/auth/login`, {
  body: { email, password },
});
const token = login.json?.accessToken;
if (login.status !== 200 || typeof token !== 'string') {
  fail('el login no devolvió accessToken');
  log();
  log('No se puede continuar sin token.');
  process.exit(process.exitCode ?? 0);
}
log(`       accessToken recibido: sí (${token.split('.').length} segmentos JWT, valor no mostrado)`);

const list = await call('lectura pública del catálogo', 'GET', `${basePath}/courses?page=1&limit=5`);
if (list.status !== 200) fail(`el listado devolvió ${list.status}`);
if (list.json?.meta?.page !== 1 || list.json?.meta?.limit !== 5) {
  fail('meta.page/meta.limit no reflejan los parámetros enviados');
}

const created = await call('operación protegida: crear curso', 'POST', `${basePath}/courses`, {
  token,
  body: { title: 'Curso de verificación Semana 14', level: 'beginner' },
});
if (created.status !== 201) fail(`la creación devolvió ${created.status}`);
const courseId = created.json?.id;

const readOne = await call('lectura de un recurso por id', 'GET', `${basePath}/courses/${courseId}`);
if (readOne.status !== 200) fail(`la lectura por id devolvió ${readOne.status}`);

const me = await call('operación protegida: identidad del JWT', 'GET', `${basePath}/auth/me`, { token });
if (me.status !== 200) fail(`/auth/me devolvió ${me.status}`);
if (me.json?.email !== email) fail('/auth/me no devuelve el correo autenticado');

log();
log('6. Comportamiento de los errores documentados');

const noToken = await call('401 sin token', 'GET', `${basePath}/auth/me`);
if (noToken.status !== 401) fail(`se esperaba 401 y llegó ${noToken.status}`);

const forbidden = await call('403 rol insuficiente (student en PATCH)', 'PATCH', `${basePath}/courses/${courseId}`, {
  token,
  body: { title: 'Intento de estudiante' },
});
if (forbidden.status !== 403) fail(`se esperaba 403 y llegó ${forbidden.status}`);

const missing = await call('404 recurso inexistente', 'GET', `${basePath}/courses/999999`);
if (missing.status !== 404) fail(`se esperaba 404 y llegó ${missing.status}`);

log();
log('7. Forma del cuerpo de error');
const sample = noToken.json ?? {};
const errorFields = ['statusCode', 'error', 'message', 'path', 'timestamp', 'requestId'];
const present = errorFields.filter((field) => field in sample);
log(`   Campos presentes: ${present.join(', ')}`);
if (present.length !== errorFields.length) {
  fail(`faltan campos de error: ${errorFields.filter((field) => !(field in sample)).join(', ')}`);
}
if (/at .*\.(ts|js):\d+/.test(JSON.stringify(sample))) {
  fail('el error expone una traza interna');
}

log();
log(process.exitCode ? 'RESULTADO: hay fallos' : 'RESULTADO: contrato y cliente coinciden');

await import('node:fs/promises').then(({ writeFile }) =>
  writeFile(new URL('./evidencia-ejecucion.txt', import.meta.url), `${lines.join('\n')}\n`),
);
