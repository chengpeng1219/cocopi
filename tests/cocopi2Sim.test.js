import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Cocopi2 simulation pauses when its iframe or tab is hidden', () => {
  const source = fs.readFileSync('public/cocopi2-sim.html', 'utf8');
  assert.match(source, /cocopi2-sim-visibility/);
  assert.match(source, /document\.visibilityState !== 'hidden'/);
  assert.match(source, /cancelAnimationFrame\(animationFrame\)/);
  assert.match(source, /cocopi2-sim-ready/);
  assert.match(source, /scheduleAnimationFrame/);
  assert.doesNotMatch(source, /var t = clock\.elapsedTime/);
  assert.match(
    source,
    /animationFrame = requestAnimationFrame\(animate\);\s*var dt/
  );
});

test('Cocopi2 workbench waits for viewport entry before creating the iframe', () => {
  const source = fs.readFileSync(
    'src/components/Cocopi2Workbench.jsx',
    'utf8'
  );
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /setShouldLoad\(true\)/);
  assert.match(source, /postMessage/);
  assert.match(source, /cocopi2-sim-visibility/);
});
