import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionDiagnostics,
  classifyAdbConnectionError,
  summarizeDiagnostics
} from '../src/lib/connectionDiagnostics.js';

test('ADB failures are classified into actionable diagnostic codes', () => {
  assert.equal(
    classifyAdbConnectionError(
      new Error('CocoPi 的 ADB 接口已被其他程序占用。')
    ).code,
    'device-busy'
  );
  const authError = new Error('设备 ADB 认证超时，请重新插拔数据线后重试');
  authError.code = 'adb-auth-timeout';
  assert.equal(classifyAdbConnectionError(authError).code, 'adb-auth-timeout');
  assert.equal(
    classifyAdbConnectionError(new Error('连接设备 USB 接口超时')).code,
    'usb-endpoint-timeout'
  );
});

test('diagnostics identify local USB, busy interfaces and cloud SSH state', () => {
  const local = buildConnectionDiagnostics({
    secureContext: true,
    hasWebUsb: true,
    usbDeviceCount: 1,
    connStatus: 'connected',
    connType: 'usb-webusb',
    sshCheck: { status: 'pass', detailKey: 'diagnostics.sshPass' }
  });
  assert.equal(local.connectionContext, 'local');
  assert.equal(local.checks.find((item) => item.id === 'usb-busy').status, 'pass');
  assert.equal(local.checks.find((item) => item.id === 'adb-auth').status, 'pass');

  const busy = buildConnectionDiagnostics({
    secureContext: true,
    hasWebUsb: true,
    adbIssue: { code: 'device-busy' }
  });
  assert.equal(busy.connectionContext, 'none');
  assert.equal(busy.checks.find((item) => item.id === 'usb-busy').status, 'fail');

  const cloud = buildConnectionDiagnostics({
    secureContext: true,
    hasWebUsb: true,
    connStatus: 'connected',
    connType: 'ssh-real',
    sshCheck: { status: 'pass', detailKey: 'diagnostics.sshPass' }
  });
  assert.equal(cloud.connectionContext, 'cloud');
  assert.equal(cloud.checks.find((item) => item.id === 'adb-auth').status, 'pass');
});

test('diagnostics summarize recovery work without counting unknowns as failures', () => {
  const diagnostics = buildConnectionDiagnostics({
    secureContext: false,
    hasWebUsb: false,
    online: false
  });
  const summary = summarizeDiagnostics(diagnostics.checks);
  assert.equal(summary.failed, 2);
  assert.equal(summary.warnings, 1);
  assert.ok(summary.unknown >= 1);
});
