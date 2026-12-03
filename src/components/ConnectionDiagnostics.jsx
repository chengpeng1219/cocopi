import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CircleHelp,
  Loader2,
  RefreshCw,
  WifiOff,
  X
} from 'lucide-react';
import {
  buildConnectionDiagnostics,
  summarizeDiagnostics
} from '../lib/connectionDiagnostics.js';
import { useI18n } from '../lib/i18n.jsx';
import { buttonStyles, cx } from './ui.jsx';

const STATUS_STYLES = {
  pass: 'border-ok-line bg-ok-soft text-ok',
  warn: 'border-warn-line bg-warn-soft text-warn',
  fail: 'border-danger-line bg-danger-soft text-danger',
  unknown: 'border-line bg-surface-sunken text-ink-dim',
  pending: 'border-accent-line bg-accent-soft text-accent'
};

const STATUS_LABEL_KEYS = {
  pass: 'diagnostics.pass',
  warn: 'diagnostics.warn',
  fail: 'diagnostics.fail',
  unknown: 'diagnostics.unknown',
  pending: 'diagnostics.pending'
};

function isValidPrivateIpv4(host) {
  const match = String(host || '').trim().match(
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/
  );
  if (!match) return false;
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(String(host || '').trim());
}

async function checkSshReachability({
  host,
  online,
  connStatus,
  connType,
  signal
}) {
  if (connStatus === 'connected' && connType === 'ssh-real') {
    return {
      status: 'pass',
      detailKey: 'diagnostics.sshPassCurrent'
    };
  }
  if (!online) {
    return {
      status: 'warn',
      detailKey: 'diagnostics.sshOffline',
      recoveryKey: 'diagnostics.recoveryOffline'
    };
  }
  if (!isValidPrivateIpv4(host)) {
    return {
      status: 'fail',
      detailKey: 'diagnostics.sshInvalidHost',
      recoveryKey: 'diagnostics.recoverySshHost'
    };
  }

  try {
    const response = await fetch('/api/device/ssh/health', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        host: String(host).trim(),
        port: 22,
        username: 'root',
        password: 'sipeed',
        timeoutMs: 12_000
      }),
      signal
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch (_) {
      payload = null;
    }
    if (response.ok && payload?.ok) {
      return {
        status: 'pass',
        detailKey: 'diagnostics.sshPass'
      };
    }
    return {
      status: 'fail',
      detailKey: 'diagnostics.sshFail',
      recoveryKey: 'diagnostics.recoverySsh',
      error: payload?.error || `HTTP ${response.status}`
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      return {
        status: 'fail',
        detailKey: 'diagnostics.sshFail',
        recoveryKey: 'diagnostics.recoverySsh',
        error: 'SSH health check timed out'
      };
    }
    return {
      status: 'fail',
      detailKey: 'diagnostics.sshFail',
      recoveryKey: 'diagnostics.recoverySsh',
      error: error?.message || String(error)
    };
  }
}

function StatusIcon({ status }) {
  if (status === 'pending') {
    return <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />;
  }
  if (status === 'pass') {
    return <CheckCircle2 aria-hidden="true" className="h-4 w-4" />;
  }
  if (status === 'fail' || status === 'warn') {
    return <AlertCircle aria-hidden="true" className="h-4 w-4" />;
  }
  return <CircleHelp aria-hidden="true" className="h-4 w-4" />;
}

export default function ConnectionDiagnostics({
  connStatus,
  connType,
  isSecureContext,
  sshHost,
  adbIssue,
  onClose
}) {
  const { t } = useI18n();
  const [running, setRunning] = useState(false);
  const [diagnostics, setDiagnostics] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const abortRef = useRef(null);
  const runIdRef = useRef(0);

  const runDiagnostics = useCallback(
    async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const runId = ++runIdRef.current;
      const startedAt = new Date();
      setRunning(true);
      setCheckedAt(startedAt);
      const webUsb = typeof navigator !== 'undefined' && 'usb' in navigator;
      let usbDeviceCount = 0;
      if (webUsb && navigator.usb?.getDevices) {
        try {
          usbDeviceCount = (await navigator.usb.getDevices()).length;
        } catch (_) {
          usbDeviceCount = 0;
        }
      }
      const online =
        typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      const provisional = buildConnectionDiagnostics({
        secureContext: isSecureContext,
        hasWebUsb: webUsb,
        usbDeviceCount,
        connStatus,
        connType,
        adbIssue,
        online,
        sshCheck: {
          status: 'pending',
          detailKey: 'diagnostics.sshChecking'
        }
      });
      if (!controller.signal.aborted && runId === runIdRef.current) {
        setDiagnostics(provisional);
      }
      const sshCheck = await checkSshReachability({
        host: sshHost,
        online,
        connStatus,
        connType,
        signal: controller.signal
      });
      if (controller.signal.aborted || runId !== runIdRef.current) return;
      const next = buildConnectionDiagnostics({
        secureContext: isSecureContext,
        hasWebUsb: webUsb,
        usbDeviceCount,
        connStatus,
        connType,
        adbIssue,
        online,
        sshCheck
      });
      setDiagnostics(next);
      setCheckedAt(new Date());
      setRunning(false);
    },
    [adbIssue, connStatus, connType, isSecureContext, sshHost]
  );

  useEffect(() => {
    void runDiagnostics();
    return () => {
      abortRef.current?.abort();
    };
  }, [runDiagnostics]);

  const checks = diagnostics?.checks || [];
  const summary = summarizeDiagnostics(checks);
  const contextKey =
    diagnostics?.connectionContext === 'local'
      ? 'diagnostics.contextLocal'
      : diagnostics?.connectionContext === 'cloud'
        ? 'diagnostics.contextCloud'
        : 'diagnostics.contextNone';
  const online =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  return (
    <section
      aria-labelledby="connection-diagnostics-title"
      className="space-y-3 rounded-[var(--radius-box)] border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id="connection-diagnostics-title"
            className="flex items-center gap-2 text-[14px] font-semibold text-ink"
          >
            <Activity aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
            {t('diagnostics.title')}
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">
            {t('diagnostics.summary')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => runDiagnostics()}
            disabled={running}
            className={cx(
              buttonStyles.quiet,
              'min-h-8 shrink-0 px-2 text-[11px]'
            )}
            title={t('diagnostics.run')}
          >
            {running ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            {running ? t('diagnostics.running') : t('diagnostics.run')}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] p-2 text-ink-dim hover:bg-surface-sunken hover:text-ink"
              aria-label={t('diagnostics.close')}
              title={t('diagnostics.close')}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="rounded-[var(--radius-control)] border border-line bg-surface-sunken px-3 py-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-ink-dim">
            {t('diagnostics.context')}
          </span>
          <span className="truncate text-[12px] font-semibold text-ink">
            {t(contextKey)}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-ink-dim">
          <span>{t('diagnostics.checkedAt', {
            time: checkedAt?.toLocaleTimeString() || '--:--:--'
          })}</span>
          <span>
            {t('diagnostics.counts', {
              passed: summary.passed,
              failed: summary.failed,
              warnings: summary.warnings
            })}
          </span>
        </div>
      </div>

      {!online && (
        <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-warn-line bg-warn-soft px-3 py-2 text-[11px] leading-relaxed text-warn">
          <WifiOff aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t('diagnostics.offline')}</span>
        </div>
      )}

      <div className="space-y-2">
        {(running && checks.length === 0
          ? [
              {
                id: 'checking',
                labelKey: 'diagnostics.checking',
                status: 'pending',
                detailKey: 'diagnostics.checkingDetail'
              }
            ]
          : checks
        ).map((check) => (
          <div
            key={check.id}
            className="rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2.5"
          >
            <div className="flex items-start gap-2">
              <span
                className={cx(
                  'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                  STATUS_STYLES[check.status] || STATUS_STYLES.unknown
                )}
              >
                <StatusIcon status={check.status} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[12px] font-semibold text-ink">
                    {t(check.labelKey)}
                  </span>
                  <span
                    className={cx(
                      'rounded-full border px-1.5 py-0.5 text-[10px] font-semibold',
                      STATUS_STYLES[check.status] || STATUS_STYLES.unknown
                    )}
                  >
                    {t(STATUS_LABEL_KEYS[check.status] || STATUS_LABEL_KEYS.unknown)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">
                  {t(check.detailKey)}
                </p>
                {check.recoveryKey && (
                  <p className="mt-1.5 rounded-[5px] bg-surface-sunken px-2 py-1.5 text-[10px] leading-relaxed text-ink-dim">
                    {t(check.recoveryKey)}
                  </p>
                )}
                {check.error && (
                  <p
                    className="mt-1 truncate font-mono text-[10px] text-danger"
                    title={check.error}
                  >
                    {t('diagnostics.errorDetail', { error: check.error })}
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
