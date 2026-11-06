import { render } from 'preact';
import { App } from './app';
try { document.documentElement.dataset.theme = localStorage.getItem('kodesign-theme') || 'dark'; } catch { document.documentElement.dataset.theme = 'dark'; }
render(<App />, document.getElementById('app')!);
