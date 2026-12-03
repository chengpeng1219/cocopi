const AUTH_TIMEOUT_CODE = 'adb-auth-timeout';
const ENDPOINT_TIMEOUT_CODE = 'usb-endpoint-timeout';
const DEVICE_BUSY_CODE = 'device-busy';

export function classifyAdbConnectionError(error) {
  const message = String(error?.message || error || '').trim();
  const name = String(error?.name || '');
  let code = error?.code || 'unknown';

  if (
    name === 'DeviceBusyError' ||
    /already in use|already in used|interface.*claim|设备.*占用|接口.*占用/i.test(
      message
    )
  ) {
    code = DEVICE_BUSY_CODE;
  } else if (/ADB 认证超时|authentication.*timed? ?out|authenticate.*timeout/i.test(message)) {
    code = AUTH_TIMEOUT_CODE;
  } else if (/USB 接口超时|USB endpoint.*timeout|device\.connect.*timeout/i.test(message)) {
    code = ENDPOINT_TIMEOUT_CODE;
  } else if (name === 'NotFoundError' || /未选择|No device selected|cancelled/i.test(message)) {
    code = 'user-cancelled';
  } else if (name === 'NetworkError' || /USB.*disconnect|device.*disconnected/i.test(message)) {
    code = 'usb-disconnected';
  } else if (/HTTPS|secure context|安全上下文/i.test(message)) {
    code = 'insecure-context';
  } else if (/WebUSB|not support|不支持/i.test(message)) {
    code = 'webusb-unsupported';
  }

  return {
    code,
    message,
    at: Date.now()
  };
}

function statusForAdbCheck({
  connStatus,
  connType,
  adbIssue
}) {
  if (connStatus === 'connected' && connType === 'usb-webusb') {
    return {
      status: 'pass',
      detailKey: 'diagnostics.adbPass'
    };
  }
  if (adbIssue?.code === AUTH_TIMEOUT_CODE) {
    return {
      status: 'fail',
      detailKey: 'diagnostics.adbTimeout',
      recoveryKey: 'diagnostics.recoveryAuth'
    };
  }
  if (adbIssue?.code === ENDPOINT_TIMEOUT_CODE) {
    return {
      status: 'fail',
      detailKey: 'diagnostics.adbEndpointTimeout',
      recoveryKey: 'diagnostics.recoveryEndpoint'
    };
  }
  if (connStatus === 'connected' && connType === 'ssh-real') {
    return {
      status: 'pass',
      detailKey: 'diagnostics.adbNotInUse'
    };
  }
  return {
    status: 'unknown',
    detailKey: 'diagnostics.adbUnknown'
  };
}

function statusForUsbBusyCheck({
  connStatus,
  connType,
  adbIssue,
  usbDeviceCount
}) {
  if (connStatus === 'connected' && connType === 'usb-webusb') {
    return {
      status: 'pass',
      detailKey: 'diagnostics.usbBusyPass'
    };
  }
  if (adbIssue?.code === DEVICE_BUSY_CODE) {
    return {
      status: 'fail',
      detailKey: 'diagnostics.usbBusyFail',
      recoveryKey: 'diagnostics.recoveryBusy'
    };
  }
  if (usbDeviceCount > 0) {
    return {
      status: 'warn',
      detailKey: 'diagnostics.usbBusyWarn',
      recoveryKey: 'diagnostics.recoveryBusy'
    };
  }
  return {
    status: 'unknown',
    detailKey: 'diagnostics.usbBusyUnknown'
  };
}

export function buildConnectionDiagnostics({
  secureContext = false,
  hasWebUsb = false,
  usbDeviceCount = 0,
  connStatus = 'disconnected',
  connType = null,
  adbIssue = null,
  online = true,
  sshCheck = null
}) {
  const adb = statusForAdbCheck({ connStatus, connType, adbIssue });
  const usbBusy = statusForUsbBusyCheck({
    connStatus,
    connType,
    adbIssue,
    usbDeviceCount
  });
  const sshStatus = sshCheck
    ? {
        status: sshCheck.status,
        detailKey: sshCheck.detailKey,
        recoveryKey: sshCheck.recoveryKey,
        error: sshCheck.error || ''
      }
    : !online
      ? {
          status: 'warn',
          detailKey: 'diagnostics.sshOffline',
          recoveryKey: 'diagnostics.recoveryOffline'
        }
      : {
          status: 'pending',
          detailKey: 'diagnostics.sshChecking'
        };

  const connectionContext =
    connStatus === 'connected' && connType === 'usb-webusb'
      ? 'local'
      : connStatus === 'connected' && connType === 'ssh-real'
        ? 'cloud'
        : 'none';

  return {
    connectionContext,
    checks: [
      {
        id: 'secure-context',
        labelKey: 'diagnostics.secure',
        status: secureContext ? 'pass' : 'fail',
        detailKey: secureContext
          ? 'diagnostics.securePass'
          : 'diagnostics.secureFail',
        recoveryKey: secureContext ? '' : 'diagnostics.recoverySecure'
      },
      {
        id: 'webusb',
        labelKey: 'diagnostics.webusb',
        status: hasWebUsb ? 'pass' : 'fail',
        detailKey: hasWebUsb
          ? 'diagnostics.webusbPass'
          : 'diagnostics.webusbFail',
        recoveryKey: hasWebUsb ? '' : 'diagnostics.recoveryWebusb'
      },
      {
        id: 'usb-busy',
        labelKey: 'diagnostics.usbBusy',
        ...usbBusy
      },
      {
        id: 'adb-auth',
        labelKey: 'diagnostics.adbAuth',
        ...adb
      },
      {
        id: 'ssh-reachability',
        labelKey: 'diagnostics.sshReach',
        ...sshStatus
      }
    ]
  };
}

export function summarizeDiagnostics(checks = []) {
  return checks.reduce(
    (summary, check) => {
      if (check.status === 'fail') summary.failed += 1;
      else if (check.status === 'warn') summary.warnings += 1;
      else if (check.status === 'unknown' || check.status === 'pending') {
        summary.unknown += 1;
      } else if (check.status === 'pass') {
        summary.passed += 1;
      }
      return summary;
    },
    { passed: 0, warnings: 0, failed: 0, unknown: 0 }
  );
}
