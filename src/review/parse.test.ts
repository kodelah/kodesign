import { expect, test } from 'bun:test';
import { parseReview } from './parse';

const text = await Bun.file('test/fixtures/review.md').text();

test('parses screens, statuses and hash', () => {
  const r = parseReview(text);
  expect(r.screens.map(s => [s.frame, s.name, s.status, s.hash])).toEqual([
    ['K-04', 'Pay', 'approved', '3f9a1c'],
    ['K-02', 'Menu', 'review', undefined],
    ['K-09', 'Old', 'draft', undefined],
  ]);
  expect(r.screens[0].line).toBe(2);
});

test('parses notes with pins and replies', () => {
  const [pay, menu] = parseReview(text).screens;
  expect(pay.notes.length).toBe(2);
  expect(pay.notes[0]).toMatchObject({ id: 1, open: false, pin: { x: 62, y: 40 }, text: 'Button should say "Pay RM 12", not "Pay"', line: 4 });
  expect(pay.notes[0].replies).toEqual([{ date: '2026-11-01', text: 'Changed the label. Also fixed the total.' }]);
  expect(pay.notes[1]).toMatchObject({ id: 2, open: true, pin: { x: 20, y: 88 } });
  expect(menu.notes[0]).toMatchObject({ id: 3, open: true, text: 'Scroll feels off, too much padding between rows' });
  expect(menu.notes[0].pin).toBeUndefined();
});

test('nextId is max plus one', () => {
  expect(parseReview(text).nextId).toBe(4);
});

test('empty text gives no screens and nextId 1', () => {
  expect(parseReview('')).toEqual({ screens: [], nextId: 1 });
});

test('note text keeps separators', () => {
  const r = parseReview('## K-01 A · review\n\n- [ ] 5 · 10%,10% · Use "RM 1 · 2" at 50%\n');
  expect(r.screens[0].notes[0].text).toBe('Use "RM 1 · 2" at 50%');
});

test('crlf input parses the same', () => {
  expect(parseReview(text.replaceAll('\n', '\r\n'))).toEqual(parseReview(text));
});

test('unknown lines are skipped', () => {
  const menu = parseReview(text).screens[1];
  expect(menu.notes.length).toBe(1);
});
