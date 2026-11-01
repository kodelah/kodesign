import { expect, test } from 'bun:test';
import { addNote, setNoteOpen, setStatus } from './write';

const text = await Bun.file('test/fixtures/review.md').text();
const lines = (s: string) => s.split('\n');

test('addNote appends to an existing section and returns the next id', () => {
  const r = addNote(text, 'K-02', 'Menu', { text: 'Make the search bar sticky' });
  expect(r.id).toBe(4);
  const out = lines(r.text);
  const before = lines(text);
  const at = before.indexOf('- [ ] 3 · Scroll feels off, too much padding between rows') + 1;
  expect(out[at]).toBe('- [ ] 4 · Make the search bar sticky');
  expect([...out.slice(0, at), ...out.slice(at + 1)]).toEqual(before);
});

test('addNote creates a section for a new screen', () => {
  const r = addNote(text, 'K-07', 'Reward', { text: 'Confetti is too much' });
  expect(r.text.endsWith('\n## K-07 Reward · review\n\n- [ ] 4 · Confetti is too much\n')).toBe(true);
  expect(r.text.startsWith(text.trimEnd())).toBe(true);
});

test('addNote on empty text writes the header', () => {
  const r = addNote('', 'K-01', 'Splash', { text: 'Logo too small' });
  expect(r.text).toBe('# Review\n\n## K-01 Splash · review\n\n- [ ] 1 · Logo too small\n');
});

test('addNote formats the pin', () => {
  const r = addNote('', 'K-01', 'Splash', { text: 'Here', pin: { x: 62.25, y: 40 } });
  expect(r.text).toContain('- [ ] 1 · 62.3%,40% · Here');
});

test('addNote on a draft screen sets it to review', () => {
  const r = addNote(text, 'K-09', 'Old', { text: 'Still needed?' });
  expect(r.text).toContain('## K-09 Old · review\n\n- [ ] 4 · Still needed?');
});

test('setStatus approved writes the hash', () => {
  expect(lines(setStatus(text, 'K-02', 'Menu', 'approved', 'abc123'))[8]).toBe('## K-02 Menu · approved abc123');
});

test('setStatus review drops the hash', () => {
  expect(lines(setStatus(text, 'K-04', 'Pay', 'review'))[2]).toBe('## K-04 Pay · review');
});

test('setStatus on a missing screen appends a section', () => {
  const out = setStatus(text, 'K-08', 'Reward', 'approved', 'abc123');
  expect(out.endsWith('\n## K-08 Reward · approved abc123\n')).toBe(true);
});

test('setNoteOpen reopens a resolved note', () => {
  expect(lines(setNoteOpen(text, 1, true))[4]).toBe('- [ ] 1 · 62%,40% · Button should say "Pay RM 12", not "Pay"');
  expect(lines(setNoteOpen(text, 2, false))[6]).toBe('- [x] 2 · 20%,88% · Footer overlaps the home indicator on iPhone');
});

test('crlf is preserved', () => {
  const crlf = text.replaceAll('\n', '\r\n');
  const out = addNote(crlf, 'K-02', 'Menu', { text: 'x' }).text;
  expect(out.split('\r\n').length).toBe(out.split('\n').length);
  expect(out).toContain('- [ ] 4 · x\r\n');
});

test('prose lines survive every write', () => {
  let t = addNote(text, 'K-02', 'Menu', { text: 'a' }).text;
  t = setStatus(t, 'K-02', 'Menu', 'approved', 'ffffff');
  t = setNoteOpen(t, 3, false);
  expect(t).toContain('Reviewed on the phone.');
});

test('mixed line endings do not crash the writer', () => {
  const mixed = '# Review\n\n## K-04 Pay · review\r\n\r\n- [ ] 1 · a\n';
  expect(setNoteOpen(mixed, 1, false)).toContain('- [x] 1 · a');
  const r = addNote(mixed, 'K-04', 'Pay', { text: 'b' });
  expect(r.text.split(/\r?\n/)).toEqual(['# Review', '', '## K-04 Pay · review', '', '- [ ] 1 · a', '- [ ] 2 · b', '']);
});

test('unpinned coordinate-shaped note text roundtrips without inventing pins', async () => {
  const { parseReview } = await import('./parse');
  for (const value of ['20%,30% · hello', '20.1%,30.2% · hello', '\\20%,30% · hello', '\\\\path', 'ordinary text']) {
    const result = addNote('', 'A', 'A', { text: value });
    const note = parseReview(result.text).screens[0].notes[0];
    expect(note.text).toBe(value); expect(note.pin).toBeUndefined();
  }
  const pinned = parseReview(addNote('', 'A', 'A', { text: '20%,30% · hello', pin: { x: 1, y: 2 } }).text).screens[0].notes[0];
  expect(pinned.text).toBe('20%,30% · hello'); expect(pinned.pin).toEqual({ x: 1, y: 2 });
});
