import { expect, test } from 'bun:test';
import { json } from './api';

test('a failed request throws the server error message, not the raw body', async () => {
  const server = Bun.serve({ port: 0, fetch: () => Response.json({ error: 'snapshot unavailable or stale' }, { status: 409 }) });
  try {
    await expect(json(`http://127.0.0.1:${server.port}/`)).rejects.toThrow(/^snapshot unavailable or stale$/);
  } finally { server.stop(true); }
});
