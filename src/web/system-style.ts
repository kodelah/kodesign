const resource = (value: string, base: string) => /^(?:data:|blob:|#)/i.test(value) ? value : new URL(value, base).href;

export function rebaseCss(css: string, base: string): string {
  return css.replace(/\/\*[\s\S]*?\*\/|@import\s+(?:url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)|"[^"]*"|'[^']*')|url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/gi, part => {
    if (part.startsWith('/*')) return part;
    return part.replace(/(url\(\s*|@import\s+)(["']?)([^"')]*?)\2(\s*\))?$/i, (_, prefix, quote, value, close = '') => `${prefix}${quote}${resource(value.trim(), base)}${quote}${close}`);
  });
}

export async function loadStyle(url: string, ancestors = new Set<string>()): Promise<string> {
  if (ancestors.has(url)) return '';
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status}). Check the file path.`);
  const css = rebaseCss(await response.text(), url);
  const next = new Set(ancestors).add(url);
  const imports = [...css.matchAll(/\/\*[\s\S]*?\*\/|@import\s+(?:url\(\s*["']?([^"')]+)["']?\s*\)|["']([^"']+)["'])\s*([^;]*);/gi)].filter(m => !m[0].startsWith('/*'));
  let result = '', position = 0;
  for (const m of imports) {
    result += css.slice(position, m.index);
    let imported = await loadStyle(m[1] || m[2], next);
    let condition = m[3].trim();
    const layer = /^layer(?:\(([^)]*)\))?\s*/i.exec(condition);
    if (layer) condition = condition.slice(layer[0].length);
    const supports = /^supports\(([^)]*)\)\s*/i.exec(condition);
    if (supports) condition = condition.slice(supports[0].length);
    if (condition) imported = `@media ${condition}{${imported}}`;
    if (supports) imported = `@supports (${supports[1]}){${imported}}`;
    if (layer) imported = `@layer${layer[1] ? ` ${layer[1]}` : ''}{${imported}}`;
    result += imported;
    position = m.index! + m[0].length;
  }
  return result + css.slice(position);
}

export const projectUrl = (path: string) => new URL('/project/' + path.split('/').map(encodeURIComponent).join('/'), location.origin).href;

export function rebaseHtml(html: string, base: string): string {
  const abs = (url: string) => /^(#|[a-z][a-z0-9+.-]*:)/i.test(url) ? url : new URL(url, base).href;
  return html
    .replace(/\b(src|href|poster)="([^"]*)"/g, (_m, attr, url) => `${attr}="${abs(url)}"`)
    .replace(/\bstyle="([^"]*)"/g, (_m, style) => `style="${rebaseCss(style, base)}"`);
}
