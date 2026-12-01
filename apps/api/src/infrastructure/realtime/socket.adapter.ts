import { IoAdapter } from '@nestjs/platform-socket.io';
import type { INestApplicationContext } from '@nestjs/common';
import type { ServerOptions } from 'socket.io';

/**
 * Socket.IO CORS follows the validated API origins (ADR 0009). Development and
 * the web e2e run the API on a separate loopback origin; production is same-origin
 * through the edge, where this list simply never matches a foreign origin.
 */
export class ConfiguredIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly origins: readonly string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: [...this.origins], credentials: true },
    });
  }
}
