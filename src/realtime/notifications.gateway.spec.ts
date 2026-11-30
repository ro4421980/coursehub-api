import { NotificationsGateway } from './notifications.gateway.js';

describe('NotificationsGateway', () => {
  it('acknowledges the ping event with a pong response', () => {
    expect(new NotificationsGateway().ping()).toEqual({
      event: 'pong',
      data: { message: 'CourseHub realtime is available' },
    });
  });
});
