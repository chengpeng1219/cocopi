import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('device drawer mounts diagnostics only after the user opens it', () => {
  const source = fs.readFileSync('src/components/DeviceDrawer.jsx', 'utf8');
  assert.match(source, /useState\(false\)/);
  assert.match(source, /setShowDiagnostics\(true\)/);
  assert.match(
    source,
    /showDiagnostics && \([\s\S]*<ConnectionDiagnostics/
  );
  assert.match(source, /onClose=\{\(\) => setShowDiagnostics\(false\)\}/);
});

test('diagnostic checks render immediate results and cancel stale runs', () => {
  const source = fs.readFileSync(
    'src/components/ConnectionDiagnostics.jsx',
    'utf8'
  );
  assert.match(source, /useEffect\(\(\) => \{[\s\S]*runDiagnostics/);
  assert.match(source, /const provisional = buildConnectionDiagnostics/);
  assert.match(source, /detailKey: 'diagnostics\.sshChecking'/);
  assert.match(source, /abortRef\.current\?\.abort\(\)/);
  assert.match(source, /runId !== runIdRef\.current/);
});
