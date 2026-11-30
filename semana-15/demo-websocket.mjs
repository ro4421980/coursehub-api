/**
 * Demostración mínima de la extensión WebSocket.
 * Conecta al namespace /notifications, envía `ping` y muestra el `pong`.
 *
 * Uso: node semana-15/demo-websocket.mjs
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const apiRoot = join(here, '..');
const { io } = createRequire(join(apiRoot, 'package.json'))('socket.io-client');
const apiBase = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const endpoint = `${apiBase}/notifications`;

console.log(`WebSocket: ${endpoint}`);
console.log('Transporte: websocket (sin polling)');

const socket = io(endpoint, {
  transports: ['websocket'],
  reconnection: false,
  timeout: 5_000,
});

const timer = setTimeout(() => {
  console.error('ERROR: no se recibió pong en 5 s');
  socket.close();
  process.exit(1);
}, 5_000);

socket.on('connect', () => {
  console.log(`Conectado: id=${socket.id}`);
  console.log('→ ping');
  socket.emit('ping');
});

socket.on('pong', (payload) => {
  clearTimeout(timer);
  console.log(`← pong ${JSON.stringify(payload)}`);
  socket.close();
  console.log('Conexión cerrada. Prueba superada.');
});

socket.on('connect_error', (error) => {
  clearTimeout(timer);
  console.error(`ERROR de conexión: ${error.message}`);
  socket.close();
  process.exit(1);
});

socket.on('disconnect', (reason) => {
  console.log(`Desconectado: ${reason}`);
});
