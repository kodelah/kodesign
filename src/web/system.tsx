import { useEffect, useRef, useState } from 'preact/hooks';
import type { Config } from '../config/types';
import { parseTokens, type Token } from '../tokens/parse';
import { loadStyle, projectUrl, rebaseHtml } from './system-style';

type Resource = { text: string; error?: string };
const empty: Resource = { text: '' };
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

function Foundations({ css, groups }: { css: string; groups: [string, Token[]][] }) {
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
  return <><div ref={ref} class="system-probe" />{groups.map(([name, tokens], index) => <section class="system-card" id={`system-foundation-${index}`} key={name}>
    <h2>{name}</h2>{tokens.length === 0 ? <p class="system-empty">No {name.toLowerCase()} tokens found.</p> : <div class="system-tokens">{tokens.map(token => {
      const value = values[token.name] || token.value;
      return <div class="system-token" key={token.name}>
        {name === 'Colour' && <span class="system-swatch" style={{ background: value }} />}
        {name === 'Spacing' && <span class="system-bar" style={{ width: value }} />}
        {name === 'Radius' && <span class="system-radius" style={{ borderRadius: value }} />}
        {name === 'Type' && <span class="system-sample" style={token.name.startsWith('font-') ? { fontFamily: value } : { fontSize: value }}>Aa</span>}
        <span class="system-token-label"><code>--{token.name}</code><span>{value}</span></span>
      </div>;
    })}</div>}
  </section>)}</>;
}

export function System({ config, revision }: { config: Config; revision?: number | string }) {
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
  const sections = [...groups.map(([name], i) => ({ name, id: `system-foundation-${i}` })), ...config.system.map((item, i) => ({ name: item.name, id: `system-component-${i}` }))];
  return <div class="system-page">
    <nav class="system-rail" aria-label="System sections">{sections.map(s => <a href={`#${s.id}`}>{s.name}</a>)}</nav>
    <label class="system-picker">Section <select aria-label="System section" onChange={e => document.getElementById(e.currentTarget.value)?.scrollIntoView()}><option value="">Choose a section</option>{sections.map(s => <option value={s.id}>{s.name}</option>)}</select></label>
    <main class="system-content"><h1>System</h1>
      {styles.length < config.styles.length && <p>Loading project styles…</p>}
      {styles.map((s, i) => s.error && <p class="system-error" role="alert" key={i}>{s.error}</p>)}
      <Foundations css={css} groups={groups} />
      {config.system.map((item, i) => <section class="system-card" id={`system-component-${i}`} key={i}><h2>{item.name}</h2>{!fragments[i] ? <p>Loading component…</p> : fragments[i].error ? <p class="system-error" role="alert">{fragments[i].error}</p> : <Fragment html={(fragments[i] || empty).text} css={css} />}</section>)}
    </main>
  </div>;
}
