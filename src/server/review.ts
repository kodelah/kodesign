import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseReview } from '../review/parse';
import { addNote, setStatus, setNoteOpen } from '../review/write';
import { frameHash } from '../snap/hash';
import type { ViewerData } from './types';

export function readReview(root: string): string {
  const path = join(root, 'review.md');
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}
export function writeReview(root: string, text: string) {
  const path = join(root, 'review.md'); const temp = `${path}.${crypto.randomUUID()}.tmp`;
  try { writeFileSync(temp, text); renameSync(temp, path); } finally { rmSync(temp, { force: true }); }
}
const validLine = (s: unknown): s is string => typeof s === 'string' && !!s.trim() && !/[\r\n\u0000-\u001f\u007f]/.test(s);
export class ReviewError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function mutateReview(root: string, data: ViewerData, method: string, body: any) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ReviewError('invalid body');
  let text = readReview(root);
  if (body.action === 'reopen' && method === 'PATCH') {
    if (!Number.isSafeInteger(body.id) || body.id < 1) throw new ReviewError('invalid id');
    if (!parseReview(text).screens.some(s => s.notes.some(n => n.id === body.id))) throw new ReviewError('unknown note', 404);
    text = setNoteOpen(text, body.id, true);
  } else {
    const frame = data.layout.frames.find(f => f.id === body.frame);
    if (!frame) throw new ReviewError('unknown frame', 404);
    if (!validLine(frame.id) || !validLine(frame.name) || /\s/.test(frame.id)) throw new ReviewError('invalid frame heading');
    if (body.action === 'note' && method === 'POST') {
      if (!validLine(body.text) || body.text.length > 4000) throw new ReviewError('invalid text');
      if (body.pin !== undefined && (!body.pin || typeof body.pin !== 'object' || !['x', 'y'].every(k => typeof body.pin[k] === 'number' && Number.isFinite(body.pin[k]) && body.pin[k] >= 0 && body.pin[k] <= 100))) throw new ReviewError('invalid pin');
      text = addNote(text, frame.id, frame.name, { text: body.text, pin: body.pin }).text;
    } else if (body.action === 'status' && method === 'PATCH') {
      if (!['draft', 'review', 'approved'].includes(body.status)) throw new ReviewError('invalid status');
      const snap = data.snapshots[frame.id];
      const flow = data.config.groups.flatMap(g => g.flows).find(f => f.key === frame.flow)!;
      if (body.status === 'approved' && (!snap?.available || !snap.hash || snap.error || frameHash(root, flow, data.config) !== snap.hash || existsSync(join(root, '.kodesign/snaps', frame.flow, frame.view + '.lock')))) throw new ReviewError('snapshot unavailable or stale', 409);
      text = setStatus(text, frame.id, frame.name, body.status, snap?.hash);
    } else throw new ReviewError('invalid action');
  }
  writeReview(root, text);
  return parseReview(text);
}
export function invalidateApprovals(root: string, data: ViewerData): boolean {
  let text = readReview(root); const initial = text;
  const hashes = new Map(data.config.groups.flatMap(g => g.flows).map(f => [f.key, frameHash(root, f, data.config)]));
  for (const screen of parseReview(text).screens) {
    const frame = data.layout.frames.find(f => f.id === screen.frame);
    if (!frame || screen.status !== 'approved') continue;
    const snap = data.snapshots[screen.frame];
    if (!snap?.available || snap.error || !snap.hash || snap.hash !== screen.hash || hashes.get(frame.flow) !== screen.hash) text = setStatus(text, screen.frame, screen.name, 'review');
  }
  if (text !== initial) writeReview(root, text);
  return text !== initial;
}
