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
