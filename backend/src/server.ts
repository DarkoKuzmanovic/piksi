import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import cors from '@fastify/cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { RoomManager } from './room-manager.js';
import { handleMessage } from './ws-handler.js';
import type { ClientMessage } from '../../shared/protocol.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function buildServer(options: { logger?: boolean; frontendDist?: string } = {}) {
  const server = Fastify({ logger: options.logger ?? true });
  const roomManager = new RoomManager();

  await server.register(cors);
  await server.register(websocket);

  // Serve frontend static files
  // In Docker: /app/frontend/dist. In dev: ../frontend/dist relative to backend/
  const frontendDist =
    options.frontendDist ?? (process.env.FRONTEND_DIST || path.join(__dirname, '../../frontend/dist'));
  await server.register(fastifyStatic, {
    root: frontendDist,
    prefix: '/',
    wildcard: false,
  });

  // Healthcheck endpoint
  server.get('/healthz', { logLevel: 'silent' }, async () => ({ ok: true }));

  // WebSocket endpoint
  server.get('/ws', { websocket: true }, (socket, _req) => {
    socket.on('message', (raw: Buffer) => {
      try {
        const message: ClientMessage = JSON.parse(raw.toString());
        handleMessage(socket, message, roomManager);
      } catch {
        socket.send(JSON.stringify({ type: 'error', message: 'Invalid message' }));
      }
    });

    socket.on('close', () => {
      roomManager.handleDisconnect(socket);
    });
  });

  // SPA fallback for client-side routing
  server.setNotFoundHandler((_req, reply) => {
    return reply.sendFile('index.html');
  });

  return { server, roomManager };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { server, roomManager } = await buildServer();

  // Cleanup stale rooms every 5 minutes
  setInterval(() => roomManager.cleanupStaleRooms(), 5 * 60 * 1000);

  const port = parseInt(process.env.PORT || '3000');
  await server.listen({ port, host: '0.0.0.0' });
}
