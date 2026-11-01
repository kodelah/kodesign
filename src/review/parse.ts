import type { Note, Review, Screen, Status } from './types';

export const SCREEN_RE = /^## (\S+) (.*?) · (draft|review|approved)(?: ([0-9a-f]{6,}))?$/;
export const NOTE_RE = /^- \[( |x)\] (\d+) · (?:(\d+(?:\.\d)?)%,(\d+(?:\.\d)?)% · )?(.*)$/;
export const UNPINNED_ESCAPE_RE = /^(?:\\|\d+(?:\.\d)?%,\d+(?:\.\d)?% · )/;
export const REPLY_RE = /^  - agent (\S+) · (.*)$/;

export function parseReview(text: string): Review {
  const screens: Screen[] = [];
  let screen: Screen | undefined;
  let note: Note | undefined;
  let maxId = 0;
  text.split('\n').forEach((raw, line) => {
    const l = raw.replace(/\r$/, '');
    let m = SCREEN_RE.exec(l);
    if (m) {
      screen = { frame: m[1], name: m[2], status: m[3] as Status, hash: m[4], notes: [], line };
      screens.push(screen);
      note = undefined;
      return;
    }
    m = NOTE_RE.exec(l);
    if (m && screen) {
      note = { id: Number(m[2]), open: m[1] === ' ', pin: m[3] ? { x: Number(m[3]), y: Number(m[4]) } : undefined, text: !m[3] && m[5].startsWith('\\') && UNPINNED_ESCAPE_RE.test(m[5].slice(1)) ? m[5].slice(1) : m[5], replies: [], line };
      screen.notes.push(note);
      maxId = Math.max(maxId, note.id);
      return;
    }
    m = REPLY_RE.exec(l);
    if (m && note) note.replies.push({ date: m[1], text: m[2] });
  });
  return { screens, nextId: maxId + 1 };
}
