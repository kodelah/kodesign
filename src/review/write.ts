import { parseReview, REPLY_RE, UNPINNED_ESCAPE_RE } from './parse';
import type { Status } from './types';

const HEADER = '# Review';

function lines(text: string): { ls: string[]; nl: string } {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  // split on either ending so a hand-edited file with mixed endings keeps one index space with parseReview
  return { ls: text ? text.split(/\r?\n/) : [HEADER, ''], nl };
}

function heading(frame: string, name: string, status: Status, hash?: string): string {
  return `## ${frame} ${name} · ${status}${status === 'approved' && hash ? ` ${hash}` : ''}`;
}

function pct(n: number): string {
  return String(Math.round(n * 10) / 10);
}

function endWithBlank(ls: string[]) {
  if (ls[ls.length - 1] !== '') ls.push('');
}

export function addNote(text: string, frame: string, name: string, note: { text: string; pin?: { x: number; y: number } }): { text: string; id: number } {
  const { ls, nl } = lines(text);
  const review = parseReview(ls.join('\n'));
  const id = review.nextId;
  const pin = note.pin ? `${pct(note.pin.x)}%,${pct(note.pin.y)}% · ` : '';
  const value = !note.pin && UNPINNED_ESCAPE_RE.test(note.text) ? '\\' + note.text : note.text;
  const line = `- [ ] ${id} · ${pin}${value}`;
  const screen = review.screens.find(s => s.frame === frame);
  if (!screen) {
    endWithBlank(ls);
    ls.push(heading(frame, name, 'review'), '', line, '');
    return { text: ls.join(nl), id };
  }
  if (screen.status === 'draft') ls[screen.line] = heading(frame, screen.name, 'review');
  let at: number;
  if (screen.notes.length) {
    at = screen.notes[screen.notes.length - 1].line + 1;
    while (at < ls.length && REPLY_RE.test(ls[at])) at++;
  } else {
    at = screen.line + 1;
    if (ls[at] === '') at++;
  }
  ls.splice(at, 0, line);
  if (ls[at + 1] !== '') ls.splice(at + 1, 0, '');
  return { text: ls.join(nl), id };
}

export function setStatus(text: string, frame: string, name: string, status: Status, hash?: string): string {
  const { ls, nl } = lines(text);
  const screen = parseReview(ls.join('\n')).screens.find(s => s.frame === frame);
  if (screen) ls[screen.line] = heading(frame, screen.name, status, hash);
  else {
    endWithBlank(ls);
    ls.push(heading(frame, name, status, hash), '');
  }
  return ls.join(nl);
}

export function setNoteOpen(text: string, id: number, open: boolean): string {
  const { ls, nl } = lines(text);
  const note = parseReview(ls.join('\n')).screens.flatMap(s => s.notes).find(n => n.id === id);
  if (note) ls[note.line] = ls[note.line].replace(/^- \[[ x]\]/, open ? '- [ ]' : '- [x]');
  return ls.join(nl);
}
