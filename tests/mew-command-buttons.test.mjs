import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const { commands } = JSON.parse(readFileSync(new URL('.mew/cmd-button.json', root), 'utf8'));
const { scripts } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

test('Mew buttons have unique names and run existing npm scripts', () => {
  assert.ok(commands.length > 0 && commands.length <= 50);
  assert.equal(new Set(commands.map(({ name }) => name)).size, commands.length);
  for (const { name, command, oneShot } of commands) {
    assert.ok(name.trim().length > 0 && name.length <= 80);
    const match = /^npm run (dev|build|lint|deploy)$/.exec(command);
    assert.ok(match, `Unexpected command: ${command}`);
    assert.ok(scripts[match[1]], `Missing npm script: ${match[1]}`);
    assert.notEqual(oneShot, true, 'Keep server and diagnostic output available');
  }
  assert.ok(commands.some(({ command }) => command === 'npm run dev'));
});

test('Workers deployment button runs the build-and-deploy script and preserves output', () => {
  const button = commands.find(({ name }) => name === 'Workers 배포');
  assert.ok(button, 'Missing Workers deployment button');
  assert.equal(button.command, 'npm run deploy');
  assert.notEqual(button.oneShot, true);
  assert.equal(scripts.deploy, 'opennextjs-cloudflare build && opennextjs-cloudflare deploy');
});
