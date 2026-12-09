import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOrigin = corsOrigins.includes('*') ? true : corsOrigins;

interface SocketUser {
  id: string;
  clinicId: string;
  role: string;
}

@WebSocketGateway({
  namespace: '/queue',
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
})
export class QueueGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(QueueGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    const authToken = client.handshake.auth?.token;
    const header = client.handshake.headers.authorization;
    const rawToken =
      typeof authToken === 'string'
        ? authToken
        : typeof header === 'string' && header.startsWith('Bearer ')
          ? header.slice(7)
          : undefined;

    if (!rawToken) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        clinicId: string;
        role: string;
      }>(rawToken, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
      });

      if (!payload.sub || !payload.clinicId) {
        throw new Error('Token sin usuario o clínica');
      }

      client.data.user = {
        id: payload.sub,
        clinicId: payload.clinicId,
        role: payload.role,
      } satisfies SocketUser;
    } catch (error) {
      this.logger.warn(
        `WebSocket rechazado: ${error instanceof Error ? error.message : 'token inválido'}`,
      );
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    client.data.user = undefined;
  }

  @SubscribeMessage('queue:subscribe')
  handleSubscribe(client: Socket, payload: { specialtyId?: unknown }) {
    const user = client.data.user as SocketUser | undefined;
    if (!user) {
      client.disconnect(true);
      return { event: 'queue:error', data: { message: 'No autenticado' } };
    }

    // El cliente no puede elegir la clínica: siempre se usa la del JWT.
    const specialtyId =
      typeof payload?.specialtyId === 'string' && payload.specialtyId.trim()
        ? payload.specialtyId.trim()
        : 'all';
    const room = `queue:${user.clinicId}:${specialtyId}`;
    client.join(room);

    return { event: 'queue:subscribed', data: { room } };
  }

  emitQueueUpdate(clinicId: string, specialtyId: string) {
    const payload = {
      clinicId,
      specialtyId,
      at: new Date().toISOString(),
    };

    this.server
      .to(`queue:${clinicId}:${specialtyId}`)
      .to(`queue:${clinicId}:all`)
      .emit('queue:updated', payload);
  }
}
