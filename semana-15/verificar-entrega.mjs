/**
 * Verificación de la entrega de la Semana 15.
 *
 * Comprueba, contra una API en ejecución, el flujo principal y los errores
 * controlados; abre un WebSocket local para probar la extensión ping/pong y
 * revisa estáticamente la imagen y el Compose para confirmar que no exponen
 * secretos. No necesita Docker para las comprobaciones estáticas.
 *
 * Uso:
 *   node semana-15/verificar-entrega.mjs
 *   API_URL=http://127.0.0.1:3000 node semana-15/verificar-entrega.mjs
 */
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const apiRoot = join(here, '..');
const { io } = createRequire(join(apiRoot, 'package.json'))('socket.io-client');
const apiBase = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const apiV1 = `${apiBase}/api/v1`;
const password = 'Practice-Password-2026';
const email = `practice-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;

const checks = [];
let token = '';
let courseId = null;

function record(name, passed, detail) {
  checks.push({ name, passed, detail });
  const mark = passed ? 'OK  ' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` · ${detail}` : ''}`);
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${apiV1}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  return { status: response.status, body: payload };
}

function expectStatus(name, result, status) {
  record(name, result.status === status, `HTTP ${result.status} (esperado ${status})`);
  return result;
}

function assert(condition, name, detail) {
  record(name, Boolean(condition), detail);
}

/* ------------------------------------------------------- revisión estática */

const dockerfile = await readFile(join(here, 'Dockerfile'), 'utf8');
const compose = await readFile(join(here, 'compose.yaml'), 'utf8');
const dockerignore = await readFile(join(apiRoot, '.dockerignore'), 'utf8');

const fromLines = dockerfile.match(/^FROM\s+\S+/gm) ?? [];
assert(
  fromLines.length >= 2,
  'Dockerfile multietapa',
  `${fromLines.length} etapas FROM detectadas`,
);
assert(
  /^USER\s+node\s*$/m.test(dockerfile),
  'La imagen no se ejecuta como root',
  'USER node en la etapa final',
);
assert(
  /npm ci --omit=dev/.test(dockerfile),
  'La etapa final instala solo dependencias de producción',
  'npm ci --omit=dev',
);
assert(
  !/^\s*(COPY|ADD)\s+.*(\.env|tokens)/m.test(dockerfile),
  'El Dockerfile no copia .env ni tokens',
  'sin COPY de .env o tokens',
);
assert(
  /HEALTHCHECK[\s\S]*fetch\('http:\/\/127\.0\.0\.1:\d+\/api\/v1\/'\)/.test(dockerfile),
  'La imagen declara un healthcheck real',
  'GET /api/v1/ desde 127.0.0.1',
);
assert(
  !/(JWT_SECRET|DB_PASSWORD)\s*=/.test(dockerfile),
  'El Dockerfile no contiene secretos embebidos',
  'sin JWT_SECRET ni DB_PASSWORD',
);
assert(
  /(\.env|tokens|\*\*\/\.env)/.test(dockerignore),
  '.dockerignore excluye secretos del contexto de build',
  '.env y tokens excluidos',
);
assert(
  /\$\{DB_PASSWORD:\?/.test(compose) && /\$\{JWT_SECRET:\?/.test(compose),
  'Compose exige los secretos desde el entorno',
  '${DB_PASSWORD:?...} y ${JWT_SECRET:?...}',
);
assert(
  !/^\s*(POSTGRES_PASSWORD|DB_PASSWORD|JWT_SECRET):[ \t]*(?!\$\{)\S/m.test(compose),
  'Compose no contiene contraseñas literales',
  'los valores se resuelven desde el entorno',
);
assert(
  /'3000:3000'/.test(compose) && /depends_on:[\s\S]*service_healthy/.test(compose),
  'Compose publica la API y espera a PostgreSQL saludable',
  'puerto 3000 + depends_on healthcheck',
);

/* ------------------------------------------------------------ flujo HTTP */

const welcome = await request('/');
expectStatus('La API responde en /api/v1', welcome, 200);

const register = await request('/auth/register', {
  method: 'POST',
  body: { email, password },
});
expectStatus('Registro de una cuenta de práctica', register, 201);
assert(
  register.body && !('password' in register.body) && !('passwordHash' in register.body),
  'El registro no devuelve contraseña ni hash',
  'solo id, email, role y createdAt',
);

const login = await request('/auth/login', {
  method: 'POST',
  body: { email, password },
});
expectStatus('Inicio de sesión', login, 200);
token = login.body?.accessToken ?? '';
assert(
  typeof token === 'string' && token.split('.').length === 3,
  'El login entrega un JWT',
  token ? `${token.slice(0, 12)}… (truncado)` : 'sin token',
);

const list = await request('/courses?page=1&limit=3');
expectStatus('Catálogo público paginado', list, 200);
assert(
  Array.isArray(list.body?.items) && list.body?.meta,
  'La respuesta paginada tiene items y meta',
  `total=${list.body?.meta?.total ?? '?'}`,
);

const created = await request('/courses', {
  method: 'POST',
  auth: true,
  body: { title: `Curso de práctica ${Date.now()}`, level: 'beginner' },
});
expectStatus('Operación protegida: crear curso con Bearer', created, 201);
courseId = created.body?.id ?? null;
assert(Number.isInteger(courseId), 'El curso creado tiene identificador', `id=${courseId}`);

if (courseId !== null) {
  const read = await request(`/courses/${courseId}`);
  expectStatus('Lectura del curso creado', read, 200);
  assert(read.body?.id === courseId, 'El recurso leído coincide con el creado', `id=${courseId}`);
}

const me = await request('/auth/me', { auth: true });
expectStatus('Identidad del token en /auth/me', me, 200);
assert(me.body?.email === email, 'La identidad corresponde a la cuenta registrada', me.body?.email);

const withoutToken = await request('/auth/me');
expectStatus('Error 401 sin token', withoutToken, 401);
assert(
  withoutToken.body?.requestId && withoutToken.body?.path,
  'El error conserva el formato uniforme',
  'statusCode, error, message, path, timestamp, requestId',
);

if (courseId !== null) {
  const forbidden = await request(`/courses/${courseId}`, {
    method: 'PATCH',
    auth: true,
    body: { title: 'Intento no autorizado' },
  });
  expectStatus('Error 403 con rol student', forbidden, 403);
}

const missing = await request('/courses/999999');
expectStatus('Error 404 de recurso inexistente', missing, 404);

/* --------------------------------------------------------------- WebSocket */

const socketUrl = `${apiBase}/notifications`;
const socketResult = await new Promise((resolve) => {
  const socket = io(socketUrl, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 5_000,
  });
  const done = (payload) => {
    socket.close();
    resolve(payload);
  };
  const timer = setTimeout(() => done({ error: 'timeout de 5 s' }), 5_000);
  socket.once('connect_error', (error) => {
    clearTimeout(timer);
    done({ error: error.message });
  });
  socket.once('connect', () => {
    socket.once('pong', (payload) => {
      clearTimeout(timer);
      done({ payload });
    });
    socket.emit('ping');
  });
});
assert(
  socketResult.payload?.message === 'CourseHub realtime is available',
  'WebSocket /notifications responde ping → pong',
  socketResult.error ?? JSON.stringify(socketResult.payload),
);

/* --------------------------------------------------------------- resumen */

const passed = checks.filter((check) => check.passed).length;
console.log('');
console.log(
  JSON.stringify(
    {
      api: apiBase,
      timestamp: new Date().toISOString(),
      checks: checks.length,
      passed,
      failed: checks.length - passed,
      courseId,
      websocket: socketResult.payload ?? { error: socketResult.error },
    },
    null,
    2,
  ),
);

if (passed !== checks.length) {
  process.exitCode = 1;
}
