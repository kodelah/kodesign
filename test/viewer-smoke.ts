import { cpSync, mkdtempSync, mkdirSync, writeFileSync, appendFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { startDev } from '../src/server/server';
import { launchChromium, findChromium } from '../src/snap/chromium';
import { Cdp } from '../src/snap/cdp';

const root = mkdtempSync(join(tmpdir(), 'kd-viewer-project-'));
const artifacts = mkdtempSync(join(tmpdir(), 'kd-viewer-artifacts-'));
cpSync('test/fixtures/kopitiam', root, { recursive: true });
mkdirSync(join(root, 'fonts'), { recursive: true });
cpSync('src/web/assets/geist.woff2', join(root, 'fonts/project.woff2'));
const cssFile = join(root, 'tokens.css');
writeFileSync(cssFile, readFileSync(cssFile, 'utf8').replace('../fonts/bricolage-grotesque-800-latin.woff2', 'fonts/project.woff2') + '\n:root { --color-alias: var(--color-accent); } body { background: red; } .btn { background: var(--color-accent); color: white; }');
const server = await startDev(root, { port: 0 });
await server.idle();
const browser = await launchChromium(findChromium()!);
const cdp = await Cdp.connect(browser.wsUrl);
const errors: string[] = [];
const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
const send = <T = any>(method: string, params: object = {}) => cdp.send<T>(method, params, sessionId);
cdp.on('Runtime.exceptionThrown', (p, s) => { if (s === sessionId) errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text); });
cdp.on('Runtime.consoleAPICalled', (p, s) => { if (s === sessionId && p.type === 'error') errors.push(p.args.map((a: any) => a.value ?? a.description).join(' ')); });
cdp.on('Log.entryAdded', (p, s) => { if (s === sessionId && p.entry.level === 'error') errors.push(p.entry.text + ' ' + (p.entry.url || '')); });
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
async function evaluate<T = any>(expression: string): Promise<T> {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function wait(expression: string, message: string) {
  const end = Date.now() + 12000;
  while (Date.now() < end) { if (await evaluate(expression)) return; await Bun.sleep(60); }
  throw new Error(message);
}
async function navigate(path: string, width: number, height: number) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  let loaded!: () => void;
  const load = new Promise<void>(r => { loaded = r; });
  const off = cdp.on('Page.loadEventFired', (_, s) => { if (s === sessionId) loaded(); });
  try { await send('Page.navigate', { url: server.url + path }); await load; } finally { off(); }
  await wait('document.querySelector(".app") && document.readyState === "complete"', 'app did not load');
}
async function screenshot(name: string) {
  await evaluate('document.fonts.ready');
  await evaluate('Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))');
  await Bun.sleep(50);
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(artifacts, name + '.png'), Buffer.from(r.data, 'base64'));
}
async function clickButton(label: string) {
  const ok = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)} || b.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  assert(ok, 'missing button: ' + label);
}
const { identifier: fetchHook } = await send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => {
  const original = window.fetch; let configRequests = 0;
  window.fetch = async (...args) => {
    const response = await original(...args);
    if (args[0] === '/api/config' && ++configRequests === 1) {
      const data = await response.json(); data.config.name = 'Stale response';
      await new Promise(r => setTimeout(r, 400));
      return new Response(JSON.stringify(data), {headers:{'content-type':'application/json'}});
    }
    return response;
  };
})()`});
try {
  await navigate('/flow?frame=K-02', 1440, 1000);
  await wait('document.querySelectorAll("[data-frame]").length === 12 && [...document.querySelectorAll(".frame img")].every(i => i.complete && i.naturalWidth > 0)', 'frames did not load');
  assert.equal(await evaluate('document.querySelectorAll(".world svg").length'), 1);
  assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
  await Bun.sleep(500);
  assert.equal(await evaluate('document.querySelector("header .project span:last-child").textContent'), 'Kopitiam Demo', 'late API response replaced newer state');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark', 'dark is not the default theme');
  assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--page').trim()`), '#101012');
  assert(await evaluate(`document.querySelector('.sidebar .sub .row.selected')?.textContent.includes('Kopitiam · Order')`), 'index does not mark the deep-linked flow');
  await send('Page.removeScriptToEvaluateOnNewDocument', {identifier: fetchHook});
  const desktopTransform = await evaluate('document.querySelector(".world").style.transform'); assert(desktopTransform.includes('scale('));
  await screenshot('flow-desktop');
  await navigate('/flow?frame=K-02', 390, 844);
  await wait('document.querySelectorAll(".tile").length === 9', 'phone grid did not show the customer group');
  assert(await evaluate(`document.querySelector('.where').textContent.includes('Customer App')`), 'phone group button missing');
  assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone grid overflows');
  await screenshot('grid-phone');
  await evaluate(`document.querySelector('.where').click()`);
  await wait(`document.querySelector('.index-sheet input') === document.activeElement`, 'index sheet did not focus its filter');
  await evaluate(`(() => { const input = document.querySelector('.index-sheet input'); input.value = 'b-02'; input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await wait(`[...document.querySelectorAll('.index-sheet .row')].some(r => r.textContent.includes('B-02'))`, 'index search did not find a screen by id');
  await evaluate(`document.querySelector('.index-sheet input').dispatchEvent(new KeyboardEvent('keydown', {key:'Enter',bubbles:true}))`);
  await wait('document.querySelectorAll("iframe").length === 1 && document.querySelector("iframe").src.endsWith("?start=brew")', 'search result did not open the screen');
  assert.equal(await evaluate('document.querySelectorAll(".index-sheet").length'), 0, 'index sheet stayed open');
  await clickButton('Close preview');
  await wait('document.querySelectorAll("iframe").length === 0', 'search sheet did not close');
  await navigate('/flow', 390, 844);
  await wait('document.querySelectorAll(".tile").length > 0', 'phone grid did not load');
  await evaluate(`document.querySelector('.where').click()`);
  await wait(`document.querySelector('.index-sheet')`, 'index sheet did not open');
  await evaluate(`[...document.querySelectorAll('.index-sheet .group-row')].find(b => b.textContent.includes('Customer App')).click()`);
  await wait(`[...document.querySelectorAll('.index-sheet .sub .row')].some(b => b.textContent.includes('Kopitiam · Loyalty'))`, 'group did not expand in the index sheet');
  await evaluate(`[...document.querySelectorAll('.index-sheet .sub .row')].find(b => b.textContent.includes('Kopitiam · Loyalty')).click()`);
  await wait(`!document.querySelector('.index-sheet') && document.querySelectorAll('.tile').length === 9`, 'picking a flow did not show its group');
  const toggleX = `document.querySelector('[aria-label="Grid view"]').getBoundingClientRect().left`;
  const gridToggle = await evaluate(toggleX);
  await clickButton('Canvas view');
  await wait('document.querySelector(".world").style.transform.includes("scale(")', 'canvas did not open');
  assert.equal(await evaluate(toggleX), gridToggle, 'view toggle moved when the zoom button appeared');
  await Bun.sleep(300);
  assert(await evaluate(`document.querySelector('.where').textContent.includes('Customer App')`), 'switching to canvas reset the chosen group');
  await navigate('/flow?page=barista&view=grid', 390, 844);
  await wait('document.querySelectorAll(".tile").length === 3 && document.querySelector(".where").textContent.includes("Barista App")', 'page and view params did not open the barista grid');
  await navigate('/flow?screen=K-08&view=grid', 1440, 1000);
  await wait(`(() => { const t = document.querySelector('[data-tile="K-08"]'); if (!t) return false; const r = t.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`, 'screen param did not scroll its tile into view');
  await navigate('/flow?page=barista&screen=B-02&view=free', 1440, 1000);
  await wait('document.querySelector(".world")?.style.transform.includes("scale(") && !document.querySelector(".grid")', 'view=free did not open the canvas');
  assert(await evaluate(`(() => { const r = document.querySelector('[data-frame="B-02"]').getBoundingClientRect(); return Math.abs((r.left + r.width/2) - (document.querySelector('.viewport').getBoundingClientRect().left + document.querySelector('.viewport').clientWidth/2)) < 2; })()`), 'screen param did not center its frame');
  await navigate('/flow?frame=K-02', 390, 844);
  await wait('document.querySelectorAll("[data-frame]").length === 12', 'phone frames missing');
  assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone chrome overflows');
  await wait('document.querySelector(".world").style.transform.includes("scale(")', 'phone camera did not initialize');
  assert(await evaluate(`(() => { const r = document.querySelector('[data-frame="K-02"]').getBoundingClientRect(); return Math.abs((r.left + r.width/2) - innerWidth/2) < 2; })()`), 'phone deep link is not centered');
  await screenshot('flow-phone');
  const target = await evaluate(`(() => { const r = document.querySelector('[data-frame="K-02"]').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, ...target, button:'left', clickCount:1});
  await send('Input.dispatchMouseEvent', {type:'mousePressed', ...target, button:'left', clickCount:1});
  await send('Input.dispatchMouseEvent', {type:'mouseMoved', x:target.x+30,y:target.y+30,button:'left',buttons:1});
  await send('Input.dispatchMouseEvent', {type:'mouseReleased', x:target.x+30,y:target.y+30,button:'left',clickCount:1});
  await Bun.sleep(450);
  assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0, 'tap followed by drag opened a sheet');
  await evaluate(`(() => { const f = document.querySelector('[data-frame="K-02"]'); f.focus(); f.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter',bubbles:true})); })()`);
  await wait('document.querySelectorAll("iframe").length === 1', 'live sheet did not open');
  assert((await evaluate('document.querySelector("iframe").src')).endsWith('?start=menu'));
  assert(await evaluate(`document.querySelector('.sheet-heading small').textContent.includes('2 of 6')`), 'sheet position missing');
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].filter(b => /Approve/.test(b.textContent)).length`), 0, 'approve button still shown');
  await clickButton('Next screen');
  await wait('document.querySelector("iframe")?.src.endsWith("?start=cart")', 'next screen did not open');
  await clickButton('Previous screen');
  await wait('document.querySelector("iframe")?.src.endsWith("?start=menu")', 'previous screen did not open');
  await screenshot('sheet-phone');
  await clickButton('Comment');
  await evaluate(`(() => { const el = document.querySelector('.pin-overlay'); const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('click', {bubbles:true, clientX:r.left+r.width*.62, clientY:r.top+r.height*.4})); })()`);
  await wait('document.querySelector("#sheet-note-input")', 'note form missing');
  const noteText = '20%,30% · <img src=x onerror=window.bad=1>';
  await evaluate(`(() => { const input = document.querySelector('#sheet-note-input'); input.scrollIntoView({block:'center'}); input.value = ${JSON.stringify(noteText)}; input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await wait(`[...document.querySelectorAll('button')].some(b => b.textContent === 'Save note' && !b.disabled)`, 'save note disabled');
  await clickButton('Save note');
  await wait(`document.querySelector('.sheet-notes').textContent.includes(${JSON.stringify(noteText)})`, 'note not displayed');
  assert.equal(await evaluate('document.querySelectorAll(".sheet-notes img").length'), 0);
  let review = await (await fetch(server.url + '/api/review')).json();
  assert.deepEqual(review.screens[0].notes[0].pin, {x:62,y:40});
  assert.equal(review.screens[0].notes[0].text, noteText);
  const reviewFile = join(root, 'review.md');
  writeFileSync(reviewFile, readFileSync(reviewFile, 'utf8').replace('- [ ] 1', '- [x] 1').replace(noteText, noteText + '\n  - agent 2026-11-02 · Updated from a new session.'));
  await wait(`document.querySelector('.sheet-notes').textContent.includes('Updated from a new session.')`, 'agent reply not updated over websocket');
  await clickButton('Reopen');
  await wait(`fetch('/api/review').then(r=>r.json()).then(r=>r.screens[0].notes[0].open)`, 'note did not reopen');
  assert(await evaluate(`document.querySelector('.sheet-header').getBoundingClientRect().top >= 0`), 'sheet close controls scrolled out of view');
  await screenshot('sheet-notes-phone');
  await evaluate(`Object.defineProperty(navigator, 'clipboard', {value:undefined,configurable:true}); window.copyCommandUsed=false; const originalCopy = document.execCommand.bind(document); document.execCommand = command => {window.copyCommandUsed = command === 'copy'; return originalCopy(command);}; document.querySelector('.sheet-more').open=true;`);
  await clickButton('Copy deep link');
  await wait('window.copyCommandUsed', 'HTTP clipboard fallback did not run');
  assert.equal(await evaluate('document.querySelectorAll(".sheet-error").length'), 0);
  await evaluate(`document.querySelector('header .fit').focus()`);
  assert(await evaluate(`document.querySelector('.sheet').contains(document.activeElement)`), 'modal focus escaped to background');
  assert(await evaluate(`document.querySelector('.sheet-pin').getBoundingClientRect().width >= 44`), 'note pin touch target is too small');
  await clickButton('Done commenting');
  await evaluate(`(() => { const doc = document.querySelector('iframe').contentDocument; doc.querySelector('[data-view="menu"] button').click(); })()`);
  assert(await evaluate(`!document.querySelector('iframe').contentDocument.querySelector('[data-view="cart"]').hidden`), 'interactive screen navigation failed');
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('[data-view="cart"] button').focus()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait('document.querySelectorAll("iframe").length === 0', 'sheet close left an iframe behind');
  const retainedCamera = await evaluate('document.querySelector(".world").style.transform');
  await clickButton('System');
  await wait(`document.querySelector('#system-component-0 .system-body > div')?.shadowRoot?.querySelector('button')`, 'navigation to system failed');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {key:'f'}))`);
  assert.equal(await evaluate('document.querySelector(".world").style.transform'), retainedCamera);
  await clickButton('Flow');
  assert.equal(await evaluate('document.querySelector(".world").style.transform'), retainedCamera);
  await navigate('/system', 1440, 1000);
  await wait(`document.querySelector('#system-component-0 .system-body > div')?.shadowRoot?.querySelector('button')`, 'component did not render inside shadow root');
  assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
  assert(await evaluate(`(() => { const host = document.querySelector('#system-component-0 .system-body > div'); return getComputedStyle(host.shadowRoot.querySelector('button')).backgroundColor === 'rgb(139, 124, 246)'; })()`), 'component tokens did not apply');
  assert(await evaluate(`getComputedStyle(document.body).backgroundColor !== 'rgb(255, 0, 0)'`), 'project CSS leaked into viewer');
  await evaluate('document.fonts.ready');
  assert(await evaluate(`document.fonts.load('16px "Bricolage Grotesque"').then(f => f.length > 0)`), 'project font did not load');
  await screenshot('system-desktop');
  await navigate('/system', 390, 844);
  await wait(`document.querySelector('#system-component-0 .system-body > div')?.shadowRoot?.querySelector('button')`, 'phone component missing');
  assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone system overflows');
  await evaluate(`document.querySelector('#system-component-0 summary').click()`);
  await wait(`document.querySelector('#system-component-0').open`, 'phone component row did not open');
  await screenshot('system-phone');
  appendFileSync(join(root, 'system/button.html'), '<p>Updated component</p>');
  await wait(`document.querySelector('#system-component-0 .system-body > div')?.shadowRoot?.textContent.includes('Updated component')`, 'component did not reload after edit');
  await clickButton('Switch to light theme');
  await wait(`getComputedStyle(document.documentElement).getPropertyValue('--page').trim() === '#fff'`, 'light theme did not apply');
  await screenshot('system-phone-light');
  await navigate('/system', 390, 844);
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'light', 'theme choice was not kept');
  await clickButton('Switch to dark theme');
  await wait(`getComputedStyle(document.documentElement).getPropertyValue('--page').trim() === '#101012'`, 'dark theme did not return');
  await navigate('/flow?frame=K-04', 1440, 1000);
  await wait(`document.querySelector('[data-frame="K-04"]')`, 'desktop frame missing');
  await evaluate(`(() => { const f = document.querySelector('[data-frame="K-04"]'); f.focus(); f.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter',bubbles:true})); })()`);
  await wait('document.querySelectorAll("iframe").length === 1', 'desktop sheet missing');
  assert(await evaluate(`document.querySelector('.sheet-header p').textContent.includes('Demo payment always succeeds')`), 'frame caption missing');
  await screenshot('sheet-desktop');
  await clickButton('Close preview');
  await wait('document.querySelectorAll("iframe").length === 0', 'desktop close left iframe');
  assert.equal(await evaluate('document.activeElement.dataset.frame'), 'K-04');
  await navigate('/notes', 390, 844);
  await wait('document.querySelectorAll(".inbox-item").length === 1', 'open note missing from notes page');
  await evaluate(`document.querySelector('.inbox-item').click()`);
  await wait('document.querySelectorAll("iframe").length === 1 && document.querySelector("iframe").src.endsWith("?start=menu")', 'notes page did not open the screen');
  await screenshot('notes-phone');
  await clickButton('Close preview');
  const { loadConfig } = await import('../src/config/load');
  const { frameHash } = await import('../src/snap/hash');
  const config = await loadConfig(root);
  const large = { ...config, links: [], groups: [{ id: 'large', title: 'Scale check', flows: Array.from({length:10}, (_, lane) => ({
    key: 'large-' + lane, title: 'Flow ' + (lane + 1), app: 'screens/kopitiam',
    edges: Array.from({length:19}, (_, i) => ({from:'view-' + i, to:'view-' + (i+1)})),
    frames: Array.from({ length: 20 }, (_, i) => ({ id: 'L-' + (lane*20+i), name: 'Frame ' + (lane*20+i), view: 'view-' + i })),
  })) }] };
  for (const flow of large.groups[0].flows) {
    const hash = frameHash(root, flow, large);
    const destination = join(root, '.kodesign/snaps', flow.key); mkdirSync(destination, { recursive: true });
    for (const frame of flow.frames) {
      cpSync(join(root, '.kodesign/snaps/order/menu.webp'), join(destination, frame.view + '.webp'));
      cpSync(join(root, '.kodesign/snaps/order/menu.thumb.webp'), join(destination, frame.view + '.thumb.webp'));
      writeFileSync(join(destination, frame.view + '.hash'), hash);
    }
  }
  writeFileSync(join(root, 'kodesign.config.js'), 'export default ' + JSON.stringify(large));
  await server.refresh(); await server.idle();
  await navigate('/flow', 390, 844);
  await wait('document.querySelectorAll("[data-frame]").length === 200', 'large project frames missing');
  await wait('[...document.querySelectorAll(".frame img")].every(i => i.src.includes(".thumb.webp"))', 'fit-all did not select thumbnails');
  assert.equal(await evaluate('document.querySelectorAll(".world svg").length'), 1);
  assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
  assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'large project chrome overflows');
  const beforePan = await evaluate('document.querySelector(".world").style.transform');
  await evaluate(`window.canvasMutations = []; window.canvasObserver = new MutationObserver(records => window.canvasMutations.push(...records.map(r => ({world:r.target === document.querySelector('.world'), attribute:r.attributeName})))); window.canvasObserver.observe(document.querySelector('.world'), {attributes:true,subtree:true});`);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 180, y: 300, deltaX: 100, deltaY: 60 });
  await wait(`document.querySelector('.world').style.transform !== ${JSON.stringify(beforePan)}`, 'wheel did not pan');
  assert(await evaluate('window.canvasMutations.every(r => r.world && r.attribute === "style")'), 'pan mutated frame nodes');
  assert(await evaluate(`(() => { const t = document.querySelector('.world').style.transform.match(/translate\\(([-\\d.]+)px, ([-\\d.]+)px\\)/); const d = document.querySelector('.dots').style; const size = parseFloat(d.backgroundSize); const s = d.transform.match(/translate\\(([-\\d.]+)px, ([-\\d.]+)px\\)/); const off = (a, b) => { const r = ((a - b) % size + size) % size; return Math.min(r, size - r) < 0.01; }; return off(-60 + +s[1], +t[1]) && off(-60 + +s[2], +t[2]); })()`), 'dot grid did not move with the canvas');
  await evaluate('window.canvasObserver.disconnect()');
  await wait('[...document.querySelectorAll(".frame img")].every(i => i.complete && i.naturalWidth > 0)', 'large canvas images did not load');
  await screenshot('flow-200-phone');
  console.log(JSON.stringify({ artifacts, desktopTransform, errors }, null, 2));
  assert.deepEqual(errors, []);
} finally { cdp.close(); await browser.close(); await server.close(); rmSync(root, { recursive: true, force: true }); }
