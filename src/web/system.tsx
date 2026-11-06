import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { Config, SystemCategory } from '../config/types';
import { Icon } from './icons';
import { parseTokens, type Token } from '../tokens/parse';
import { loadStyle, projectUrl, rebaseHtml } from './system-style';

type Resource = { text: string; error?: string };
const hostCss = (css: string) => css.replace(/:root\b/g, ':host');

function Fragment({ html, css }: { html: string; css: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!.shadowRoot || ref.current!.attachShadow({ mode: 'open' });
    root.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = hostCss(css);
    root.append(style);
    const content = document.createElement('div');
    content.innerHTML = html;
    root.append(content);
  }, [html, css]);
  return <div ref={ref} />;
}

function TokenGroup({ name, tokens, values }: { name: string; tokens: Token[]; values: Record<string, string> }) {
  return tokens.length === 0 ? <p class="system-empty">No {name.toLowerCase()} tokens found.</p> : <div class="system-tokens">{tokens.map(token => {
    const value = values[token.name] || token.value;
    return <div class="system-token" key={token.name}>
      {name === 'Colour' && <span class="system-swatch" style={{ background: value }} />}
      {name === 'Spacing' && <span class="system-bar" style={{ width: value }} />}
      {name === 'Radius' && <span class="system-radius" style={{ borderRadius: value }} />}
      {name === 'Type' && <span class="system-sample" style={token.name.startsWith('font-') ? { fontFamily: value } : { fontSize: value }}>Aa</span>}
      <span class="system-token-label"><code>--{token.name}</code><span>{value}</span></span>
    </div>;
  })}</div>;
}

function useTokenValues(css: string, groups: [string, Token[]][]) {
  const ref = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const host = ref.current!;
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.innerHTML = '';
    const style = document.createElement('style'); style.textContent = hostCss(css); root.append(style);
    const computed = getComputedStyle(host);
    const result: Record<string, string> = {};
    for (const [, tokens] of groups) for (const token of tokens) result[token.name] = computed.getPropertyValue(`--${token.name}`).trim() || token.value;
    setValues(result);
  }, [css]);
  return { probe: <div ref={ref} class="system-probe" />, values };
}

type Category = 'foundations' | SystemCategory;
interface Item { id: string; name: string; file?: string; category: Category; count?: number; render(): JSX.Element }
const CATEGORIES: [Category, string][] = [['foundations', 'Foundations'], ['components', 'Components'], ['patterns', 'Patterns'], ['states', 'States']];

export function System({ config, revision, narrow, onCrumb }: { config: Config; revision?: number | string; narrow?: boolean; onCrumb?(crumb: string[]): void }) {
  const [styles, setStyles] = useState<Resource[]>([]);
  const [fragments, setFragments] = useState<Resource[]>([]);
  useEffect(() => {
    let active = true;
    setStyles([]); setFragments([]);
    const load = async () => {
      const [s, f] = await Promise.all([
        Promise.all(config.styles.map(async path => { try { return { text: await loadStyle(projectUrl(path)) }; } catch (e) { return { text: '', error: String(e) }; } })),
        Promise.all(config.system.map(async ({ file }) => { try { const res = await fetch(projectUrl(file)); if (!res.ok) throw new Error(`Could not load ${file} (${res.status}). Check the file path.`); return { text: rebaseHtml(await res.text(), projectUrl(file)) }; } catch (e) { return { text: '', error: String(e) }; } })),
      ]);
      if (active) { setStyles(s); setFragments(f); }
    };
    void load();
    return () => { active = false; };
  }, [JSON.stringify(config), revision]);
  const css = styles.map(s => s.text).join('\n');
  useEffect(() => {
    const style = document.createElement('style');
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    const fonts = (rules: CSSRuleList): string => Array.from(rules).map(rule => {
      if (rule instanceof CSSFontFaceRule) return rule.cssText;
      if ('cssRules' in rule) {
        const nested = fonts((rule as CSSGroupingRule).cssRules);
        return nested ? `${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{${nested}}` : '';
      }
      return '';
    }).join('\n');
    style.textContent = fonts(sheet.cssRules);
    document.head.append(style);
    return () => style.remove();
  }, [css]);
  const tokens = parseTokens(css);
  const groups: [string, Token[]][] = [['Colour', tokens.color], ['Type', [...tokens.font, ...tokens.text]], ['Spacing', tokens.space], ['Radius', tokens.radius], ['Other', tokens.other]];
  const { probe, values } = useTokenValues(css, groups);
  const items: Item[] = [
    ...groups.flatMap(([name, list], i) => list.length ? [{ id: `system-foundation-${i}`, name, category: 'foundations' as const, count: list.length, render: () => <TokenGroup name={name} tokens={list} values={values} /> }] : []),
    ...config.system.map((item, i) => ({ id: `system-component-${i}`, name: item.name, file: item.file, category: item.category || 'components' as const, render: () => !fragments[i] ? <p>Loading component…</p> : fragments[i].error ? <p class="system-error" role="alert">{fragments[i].error}</p> : <Fragment html={fragments[i].text} css={css} /> })),
  ];
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => { const on = () => setHash(location.hash.slice(1)); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const current = items.find(i => i.id === hash) || items.find(i => i.category !== 'foundations') || items[0];
  const [category, setCategory] = useState<Category>(current?.category || 'components');
  const cats = CATEGORIES.filter(([id]) => items.some(i => i.category === id));
  useEffect(() => { onCrumb?.(current ? [CATEGORIES.find(([id]) => id === current.category)![1], current.name] : []); }, [current?.id]);
  const content = useRef<HTMLElement>(null);
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [current?.id]);
  const errors = styles.map((s, i) => s.error && <p class="system-error" role="alert" key={i}>{s.error}</p>);
  if (narrow) return <div class="system-page narrow">{probe}
    <div class="chips" role="tablist" aria-label="System categories">{cats.map(([id, label]) => <button role="tab" aria-selected={category === id} class={`chip${category === id ? ' on' : ''}`} onClick={() => setCategory(id)}>{label}<i>{items.filter(i => i.category === id).length}</i></button>)}</div>
    {styles.length < config.styles.length && <p class="system-note">Loading project styles…</p>}{errors}
    <div class="system-list">{items.filter(i => i.category === category).map(item => <details class="system-row" id={item.id} key={item.id} open={item.id === hash} onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) history.replaceState(null, '', `#${item.id}`); }}><summary><span class="row-title">{item.name}</span>{item.count !== undefined && <span class="counts">{item.count}</span>}<Icon name="right" size={14} /></summary><div class={`system-body${item.file ? ' preview' : ''}`}>{item.render()}</div></details>)}</div>
  </div>;
  return <div class="system-page">{probe}
    <nav class="system-rail" aria-label="System sections">{cats.map(([id, label]) => <div key={id}><div class="jump-head"><span>{label}</span><span>{items.filter(i => i.category === id).length}</span></div>{items.filter(i => i.category === id).map(item => <a class={`row${item === current ? ' selected' : ''}`} aria-current={item === current ? 'page' : undefined} href={`#${item.id}`}><span class="row-title">{item.name}</span>{item.count !== undefined && <span class="counts">{item.count}</span>}</a>)}</div>)}</nav>
    <main class="system-content" ref={content}>
      {styles.length < config.styles.length && <p class="system-note">Loading project styles…</p>}{errors}
      {current ? <section class="system-card" id={current.id} key={current.id}><div class="system-kicker">{CATEGORIES.find(([id]) => id === current.category)![1]}</div><h1>{current.name}</h1>{current.file && <code class="system-file">{current.file}</code>}<div class={`system-body${current.file ? ' preview' : ''}`}>{current.render()}</div></section> : <p class="system-empty">No tokens or components yet. Add files to <code>system</code> in kodesign.config.js.</p>}
    </main>
  </div>;
}
