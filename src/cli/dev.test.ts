import { expect, test } from 'bun:test';
import { parseDevArgs } from './dev';
test('dev arguments default, select directory and validate host/port', () => {
  expect(parseDevArgs([])).toEqual({ dir: process.cwd(), hostname: '127.0.0.1', port: 4321 });
  expect(parseDevArgs(['sample', '--host', '--port', '5000'])).toEqual({ dir: 'sample', hostname: '0.0.0.0', port: 5000 });
  for (const args of [['--port'], ['--port', 'no'], ['--port', '0'], ['--port', '99999'], ['a', 'b'], ['--bad']]) expect(() => parseDevArgs(args)).toThrow();
});
