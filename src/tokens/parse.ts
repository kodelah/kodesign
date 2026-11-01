export interface Token { name: string; value: string }
export interface Tokens { color: Token[]; font: Token[]; text: Token[]; space: Token[]; radius: Token[]; other: Token[]; fontFaces: string[] }

const GROUPS = ['color', 'font', 'text', 'space', 'radius'] as const;

// returns the text with every @media { ... } block removed, walking braces because they nest
function stripMedia(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf('@media', i);
    if (at < 0) { out += css.slice(i); break; }
    out += css.slice(i, at);
    let j = css.indexOf('{', at);
    if (j < 0) break;
    let depth = 1;
    while (depth && ++j < css.length) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
    }
    i = j + 1;
  }
  return out;
}

export function parseTokens(css: string): Tokens {
  const t: Tokens = { color: [], font: [], text: [], space: [], radius: [], other: [], fontFaces: [] };
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/@font-face\s*\{[^}]*\}/g)) t.fontFaces.push(m[0]);
  for (const block of stripMedia(css).matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const decl of block[1].split(';')) {
      const m = /^\s*--([\w-]+)\s*:\s*([\s\S]*?)\s*$/.exec(decl);
      if (!m) continue;
      const token = { name: m[1], value: m[2] };
      const group = GROUPS.find(g => token.name.startsWith(`${g}-`));
      (group ? t[group] : t.other).push(token);
    }
  }
  return t;
}
