import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractPythonCode } from '../src/lib/aiClient.js';

test('extractPythonCode reads fenced Python content', () => {
  assert.equal(
    extractPythonCode('说明\n```python\nprint("hello")\n```\n'),
    'print("hello")'
  );
});

test('extractPythonCode keeps plain code intact', () => {
  assert.equal(extractPythonCode('  print(123)  '), 'print(123)');
});

test('AI API middleware is available in dev and preview servers', () => {
  const viteConfig = fs.readFileSync('vite.config.js', 'utf8');
  const client = fs.readFileSync('src/lib/aiClient.js', 'utf8');
  assert.match(viteConfig, /configureServer:\s*registerApiMiddleware/);
  assert.match(
    viteConfig,
    /configurePreviewServer:\s*registerApiMiddleware/
  );
  assert.match(client, /import\.meta\.env\.BASE_URL/);
});

