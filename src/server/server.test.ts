import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDev } from './server';

test('serves validated config, project files and review mutations', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kodesign-server-'));
  mkdirSync(join(root, 'screens'));
  writeFileSync(join(root, 'screens/index.html'), 'hello');
  writeFileSync(join(root, 'kodesign.config.js'), `export default {name:'Test', frame:{w:100,h:100}, groups:[{id:'g',title:'G',flows:[{key:'f',title:'F',app:'screens',frames:[{id:'A',name:'A',view:'a'}]}]}]}`);
  const server = await startDev(root, { port: 0, watch: false, snapshots: false });
  try {
    expect((await (await fetch(server.url + '/api/config')).json()).layout.frames).toHaveLength(1);
    expect(await (await fetch(server.url + '/project/screens/index.html')).text()).toBe('hello');
    const res = await fetch(server.url + '/api/review', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({action:'note',frame:'A',text:'Hello'})});
    expect(res.status).toBe(201);
    expect((await res.json()).screens[0].notes[0].text).toBe('Hello');
  } finally { await server.close(); rmSync(root, {recursive:true,force:true}); }
});

test('serves 12 frame config and assets while denying unsafe paths and foreign origins', async () => {
  const { cpSync, symlinkSync } = await import('node:fs');
  const root = mkdtempSync(join(tmpdir(), 'kd-http-security-'));
  cpSync('test/fixtures/kopitiam', root, { recursive: true });
  writeFileSync(join(root, '.secret'), 'secret');
  symlinkSync('/etc/passwd', join(root, 'public.txt'));
  mkdirSync(join(root, '.kodesign/snaps/order'), { recursive: true });
  writeFileSync(join(root, '.kodesign/snaps/order/menu.webp'), 'image-bytes');
  const server = await startDev(root, { port: 0, watch: false, snapshots: false });
  try {
    const data = await (await fetch(server.url + '/api/config')).json();
    expect(data.layout.frames).toHaveLength(12); expect(data.edges.length).toBeGreaterThan(0);
    expect((await fetch(server.url + '/project/tokens.css')).status).toBe(200);
    expect(await (await fetch(server.url + '/snaps/order/menu.webp')).text()).toBe('image-bytes');
    for (const path of ['/project/.secret', '/project/public.txt', '/project/screens%2fkopitiam/index.html', '/project/nope', '/snaps/order/../../.secret']) expect((await fetch(server.url + path)).status).toBe(404);
    expect((await fetch(server.url + '/ws', { headers: { origin: 'https://foreign.test' } })).status).toBe(403);
    expect((await fetch(server.url + '/api/review', { method: 'POST', body: '{}' })).status).toBe(400);
    expect((await fetch(server.url + '/favicon.ico')).status).toBe(204);
    const manifest = await (await fetch(server.url + '/manifest.webmanifest')).json();
    expect(manifest.display).toBe('standalone');
    for (const icon of manifest.icons) expect((await fetch(server.url + icon.src)).headers.get('content-type')).toBe('image/png');
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
});

test('snapshot cache symlink cannot expose an external directory', async () => {
  const { cpSync, symlinkSync } = await import('node:fs');
  const root = mkdtempSync(join(tmpdir(), 'kd-cache-escape-'));
  const outside = mkdtempSync(join(tmpdir(), 'kd-external-'));
  cpSync('test/fixtures/kopitiam', root, { recursive: true });
  mkdirSync(join(outside, 'order')); writeFileSync(join(outside, 'order/menu.webp'), 'external secret');
  mkdirSync(join(root, '.kodesign')); symlinkSync(outside, join(root, '.kodesign/snaps'));
  const server = await startDev(root, { port: 0, watch: false, out: () => {} });
  try {
    await server.idle();
    expect((await fetch(server.url + '/snaps/order/menu.webp')).status).toBe(404);
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(join(outside, 'order'))).toEqual(['menu.webp']);
  }
  finally { await server.close(); rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); }
});

test('rejects requests whose Host is a DNS name, the shape of a rebinding attack', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-host-'));
  mkdirSync(join(root, 'screens'));
  writeFileSync(join(root, 'screens/index.html'), 'hello');
  writeFileSync(join(root, 'kodesign.config.js'), `export default {name:'T', groups:[{id:'g',title:'G',flows:[{key:'f',title:'F',app:'screens',frames:[{id:'A',name:'A',view:'a'}]}]}]}`);
  const server = await startDev(root, { port: 0, watch: false, snapshots: false });
  try {
    const port = new URL(server.url).port;
    const evil = { host: `evil.example:${port}`, origin: `http://evil.example:${port}` };
    expect((await fetch(server.url + '/api/config', { headers: { host: evil.host } })).status).toBe(403);
    expect((await fetch(server.url + '/api/review', { method: 'POST', headers: { ...evil, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'note', frame: 'A', text: 'x' }) })).status).toBe(403);
    expect((await fetch(server.url + '/api/config', { headers: { host: `localhost:${port}` } })).status).toBe(200);
    expect((await fetch(server.url + '/api/config')).status).toBe(200);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
});

test('an allowed host works behind an https proxy, whether or not the proxy keeps Host', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-allow-'));
  mkdirSync(join(root, 'screens'));
  writeFileSync(join(root, 'screens/index.html'), 'hello');
  writeFileSync(join(root, 'kodesign.config.js'), `export default {name:'T', groups:[{id:'g',title:'G',flows:[{key:'f',title:'F',app:'screens',frames:[{id:'A',name:'A',view:'a'}]}]}]}`);
  const server = await startDev(root, { port: 0, watch: false, snapshots: false, allowedHosts: ['box.tail.ts.net'] });
  try {
    const note = (headers: Record<string, string>) => fetch(server.url + '/api/review', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ action: 'note', frame: 'A', text: 'x' }) });
    const origin = 'https://box.tail.ts.net:8443';
    expect((await fetch(server.url + '/api/config', { headers: { host: 'box.tail.ts.net:8443' } })).status).toBe(200);
    expect((await note({ host: 'box.tail.ts.net:8443', origin })).status).toBe(201);
    expect((await note({ origin })).status).toBe(201);
    expect((await fetch(server.url + '/api/config', { headers: { host: 'evil.example' } })).status).toBe(403);
    expect((await note({ origin: 'https://evil.example' })).status).toBe(403);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
});
