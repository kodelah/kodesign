import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startDev } from './server';
import { loadConfig } from '../config/load';
import { frameHash } from '../snap/hash';

test('review validates mutations, preserves external edits and rejects stale approval', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-review-api-'));
  cpSync('test/fixtures/kopitiam', root, { recursive: true });
  const config = await loadConfig(root);
  const flow = config.groups[0].flows[0];
  const hash = frameHash(root, flow, config);
  const base = join(root, '.kodesign/snaps/order/menu'); mkdirSync(join(base, '..'), { recursive: true });
  for (const ext of ['.webp', '.thumb.webp']) writeFileSync(base + ext, 'image');
  writeFileSync(base + '.hash', hash);
  const server = await startDev(root, { port: 0, watch: false, snapshots: false });
  const request = (body: unknown, method = 'PATCH', origin?: string) => fetch(server.url + '/api/review', { method, headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });
  try {
    const note = await request({ action: 'note', frame: 'K-02', text: '<b>literal</b>', pin: { x: 62, y: 40 } }, 'POST');
    expect(note.status).toBe(201);
    expect((await note.json()).screens[0].notes[0].pin).toEqual({ x: 62, y: 40 });
    appendFileSync(join(root, 'review.md'), '\nUnrecognised prose stays.\n');
    let text = readFileSync(join(root, 'review.md'), 'utf8').replace('- [ ] 1', '- [x] 1').replace('<b>literal</b>', '<b>literal</b>\n  - agent 2026-11-01 · Fixed it.');
    writeFileSync(join(root, 'review.md'), text);
    expect((await request({ action: 'reopen', id: 1 })).status).toBe(200);
    const saved = readFileSync(join(root, 'review.md'), 'utf8');
    expect(saved).toContain('Unrecognised prose stays.'); expect(saved).toContain('Fixed it.'); expect(saved).toContain('- [ ] 1');
    expect((await request({ action: 'status', frame: 'K-02', status: 'approved' })).status).toBe(200);
    expect(readFileSync(join(root, 'review.md'), 'utf8')).toContain('approved ' + hash);
    appendFileSync(join(root, flow.app, 'index.html'), '<!-- edit before watcher -->');
    expect((await request({ action: 'status', frame: 'K-02', status: 'approved' })).status).toBe(409);
    const before = readFileSync(join(root, 'review.md'), 'utf8');
    for (const [body, method, status] of [
      [{ action: 'note', frame: 'K-02', text: 'a\n## injected' }, 'POST', 400],
      [{ action: 'note', frame: 'K-02', text: 'ok', pin: { x: 101, y: 0 } }, 'POST', 400],
      [{ action: 'note', frame: 'K-02', text: 'ok', pin: { x: null, y: 0 } }, 'POST', 400],
      [{ action: 'status', frame: 'K-02', status: 'bad' }, 'PATCH', 400],
      [{ action: 'status', frame: 'unknown', status: 'draft' }, 'PATCH', 404],
      [{ action: 'reopen', id: 999 }, 'PATCH', 404],
      [{ action: 'reopen', id: '1' }, 'PATCH', 400],
      [{ action: 'note', frame: 'K-02', text: 'ok' }, 'PATCH', 400],
    ] as const) expect((await request(body, method)).status).toBe(status);
    expect((await request({ action: 'status', frame: 'K-02', status: 'draft' }, 'PATCH', 'https://foreign.test')).status).toBe(403);
    expect(readFileSync(join(root, 'review.md'), 'utf8')).toBe(before);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
});
