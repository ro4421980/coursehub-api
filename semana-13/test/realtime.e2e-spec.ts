import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, Socket } from 'socket.io-client';
import { AddressInfo } from 'node:net';
import { NotificationsGateway } from '../src/realtime/notifications.gateway.js';

describe('NotificationsGateway (WebSocket e2e)', () => {
  let app: INestApplication;
  let socket: Socket | undefined;
  let endpoint: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [NotificationsGateway],
    }).compile();

    app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as AddressInfo;
    endpoint = `http://127.0.0.1:${address.port}/notifications`;
  });

  afterAll(async () => {
    socket?.close();
    await app.close();
  });

  it('answers ping with pong over a local WebSocket connection', async () => {
    socket = io(endpoint, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 3_000,
    });

    const reply = await new Promise<unknown>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('WebSocket pong timed out')),
        3_000,
      );
      socket?.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      socket?.once('connect', () => {
        socket?.once('pong', (data: unknown) => {
          clearTimeout(timeout);
          resolve(data);
        });
        socket?.emit('ping');
      });
    });

    expect(reply).toEqual({ message: 'CourseHub realtime is available' });
  });
});
