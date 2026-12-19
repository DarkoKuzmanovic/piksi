import os from 'os';
import { describe, expect, it } from 'vitest';
import { buildServer } from '../../backend/src/server.js';

describe('GET /healthz', () => {
  it('returns 200 { ok: true }', async () => {
    const { server } = await buildServer({ logger: false, frontendDist: os.tmpdir() });
    try {
      const response = await server.inject({ method: 'GET', url: '/healthz' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ ok: true });
    } finally {
      await server.close();
    }
  });
});
