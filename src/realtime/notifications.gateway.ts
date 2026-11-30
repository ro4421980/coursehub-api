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
}
