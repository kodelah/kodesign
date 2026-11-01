import { expect, test } from 'bun:test';
import { rebaseCss } from './system-style';

test('rebases CSS resources without changing comments, fragments or data', () => {
  const css = `/* url(fake.png) */ @import "../base.css?x=1#top" layer(theme) screen; @font-face { src: url('../font/a.woff2?v=1#x') } .a { background:url(./img.png); mask:url(#icon); background-image:url(data:image/png;base64,abc) }`;
  const out = rebaseCss(css, 'https://example.test/project/css/main.css');
  expect(out).toContain('/* url(fake.png) */');
  expect(out).toContain('https://example.test/project/base.css?x=1#top');
  expect(out).toContain('layer(theme) screen');
  expect(out).toContain('https://example.test/project/font/a.woff2?v=1#x');
  expect(out).toContain('https://example.test/project/css/img.png');
  expect(out).toContain('url(#icon)');
  expect(out).toContain('url(data:image/png;base64,abc)');
});

test('expands nested imports relative to each file, preserves conditions and stops cycles', async () => {
  const { loadStyle } = await import('./system-style');
  const original = globalThis.fetch;
  const files: Record<string, string> = {
    'https://example.test/project/main.css': '@import "nested/a.css" layer(theme) screen; .main{background:url(main.png)}',
    'https://example.test/project/nested/a.css': '@import url("../main.css"); @font-face{src:url(font.woff2)}',
  };
  globalThis.fetch = (async (input: RequestInfo | URL) => new Response(files[String(input)] ?? '', { status: files[String(input)] ? 200 : 404 })) as typeof fetch;
  try {
    const css = await loadStyle('https://example.test/project/main.css');
    expect(css).toContain('@layer theme{@media screen{');
    expect(css).toContain('https://example.test/project/nested/font.woff2');
    expect(css).toContain('https://example.test/project/main.png');
    expect(css.match(/\.main/g)).toHaveLength(1);
  } finally { globalThis.fetch = original; }
});

import { rebaseHtml } from './system-style';

test('rebases fragment resources against the fragment file, keeping anchors and absolute urls', () => {
  const html = `<img src="../assets/a.png" srcset="../assets/a.png 1x"><a href="#top">x</a><svg><use href="#i-home"/></svg><img src="https://cdn.test/b.png"><img src="data:image/png;base64,abc"><div style="background:url(../assets/c.png)"></div>`;
  const out = rebaseHtml(html, 'https://example.test/project/system/button.html');
  expect(out).toContain('src="https://example.test/project/assets/a.png"');
  expect(out).toContain('href="#top"');
  expect(out).toContain('href="#i-home"');
  expect(out).toContain('src="https://cdn.test/b.png"');
  expect(out).toContain('src="data:image/png;base64,abc"');
  expect(out).toContain('url(https://example.test/project/assets/c.png)');
});
