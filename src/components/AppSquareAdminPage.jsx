import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';
import {
  StatusPill,
  buttonStyles,
  cx,
  inputStyles
} from './ui.jsx';

const ADMIN_TOKEN_KEY = 'cocopi-app-square-admin-token';
const COPY = {
  'zh-hans': {
    title: '应用广场审核',
    hint: '管理员入口。批准后项目才会出现在应用广场。',
    token: '管理员令牌',
    load: '加载审核队列',
    pending: '待审核',
    approved: '已通过',
    rejected: '已拒绝',
    empty: '当前没有项目',
    approve: '批准',
    reject: '拒绝',
    flags: '自动检查标记',
    none: '无',
    reviewNote: '审核备注',
    notePlaceholder: '可选，记录拒绝原因或审核说明',
    unauthorized: '令牌无效或没有审核权限',
    loading: '加载中…',
    blocks: '积木',
    anonymous: '匿名项目'
  },
  'zh-hant': {
    title: '應用廣場審核',
    hint: '管理員入口。批准後項目才會出現在應用廣場。',
    token: '管理員權杖',
    load: '載入審核佇列',
    pending: '待審核',
    approved: '已通過',
    rejected: '已拒絕',
    empty: '目前沒有項目',
    approve: '批准',
    reject: '拒絕',
    flags: '自動檢查標記',
    none: '無',
    reviewNote: '審核備註',
    notePlaceholder: '可選，記錄拒絕原因或審核說明',
    unauthorized: '權杖無效或沒有審核權限',
    loading: '載入中…',
    blocks: '積木',
    anonymous: '匿名項目'
  },
  en: {
    title: 'App Square Review',
    hint: 'Administrator entry. Projects become public only after approval.',
    token: 'Administrator token',
    load: 'Load review queue',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    empty: 'No projects in this queue',
    approve: 'Approve',
    reject: 'Reject',
    flags: 'Automated flags',
    none: 'None',
    reviewNote: 'Review note',
    notePlaceholder: 'Optional rejection reason or reviewer note',
    unauthorized: 'Invalid token or no review permission',
    loading: 'Loading…',
    blocks: 'blocks',
    anonymous: 'Anonymous project'
  }
};

async function adminRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch (_) {
    payload = {};
  }
  if (!response.ok) {
    const error = new Error(payload.error || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export default function AppSquareAdminPage() {
  const { language } = useI18n();
  const copy = COPY[language] || COPY['zh-hans'];
  const [token, setToken] = useState(
    () =>
      sessionStorage.getItem(ADMIN_TOKEN_KEY) ||
      (import.meta.env.DEV ? 'cocopi-local-review' : '')
  );
  const [status, setStatus] = useState('pending');
  const [projects, setProjects] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadQueue = async (nextStatus = status) => {
    if (!token.trim()) {
      setError(copy.unauthorized);
      return;
    }
    setLoading(true);
    setError('');
    try {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token.trim());
      const payload = await adminRequest(
        `/api/app-square/admin/queue?status=${nextStatus}`,
        token.trim()
      );
      setProjects(payload.projects || []);
    } catch (requestError) {
      setProjects([]);
      setError(
        requestError.status === 403
          ? copy.unauthorized
          : requestError.message
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) loadQueue(status);
    // The token is intentionally loaded once from session storage.
  }, []);

  const review = async (project, nextStatus) => {
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/api/app-square/${project.id}`, token.trim(), {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          reviewNote: notes[project.id] || ''
        })
      });
      setProjects((items) => items.filter((item) => item.id !== project.id));
    } catch (requestError) {
      setError(
        requestError.status === 403
          ? copy.unauthorized
          : requestError.message
      );
    } finally {
      setLoading(false);
    }
  };

  const tabs = useMemo(
    () => [
      ['pending', copy.pending],
      ['approved', copy.approved],
      ['rejected', copy.rejected]
    ],
    [copy.approved, copy.pending, copy.rejected]
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
      <header className="border-b border-line pb-4">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
          <ShieldCheck className="h-4 w-4" />
          CocoPi App Square
        </div>
        <h1 className="mt-2 text-[28px] font-semibold text-ink">{copy.title}</h1>
        <p className="mt-1 text-[12px] text-ink-dim">{copy.hint}</p>
      </header>

      <div className="rounded-[8px] border border-line bg-surface p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className={inputStyles}
            placeholder={copy.token}
            aria-label={copy.token}
          />
          <button
            type="button"
            onClick={() => loadQueue(status)}
            disabled={loading}
            className={buttonStyles.primary}
          >
            <RefreshCw className={cx('h-4 w-4', loading && 'animate-spin')} />
            {loading ? copy.loading : copy.load}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tabs.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setStatus(value);
                void loadQueue(value);
              }}
              className={cx(
                'rounded-full border px-3 py-1 text-[11px] font-semibold',
                status === value
                  ? 'border-accent-line bg-accent-soft text-accent'
                  : 'border-line text-ink-soft hover:bg-surface-sunken'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-[8px] border border-danger-line bg-danger-soft px-3 py-2 text-[12px] text-danger">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {!projects.length && !loading ? (
        <div className="rounded-[8px] border border-dashed border-line bg-surface px-6 py-16 text-center text-[13px] text-ink-dim">
          {copy.empty}
        </div>
      ) : (
        <div className="space-y-3">
          {projects.map((project) => (
            <article
              key={project.id}
              className="rounded-[8px] border border-line bg-surface p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={project.status === 'pending' ? 'warn' : 'neutral'}>
                      {project.reviewLabel || project.status}
                    </StatusPill>
                    <span className="text-[11px] text-ink-dim">
                      {project.author} · {project.blockCount} {copy.blocks}
                    </span>
                  </div>
                  <h2 className="mt-2 text-[18px] font-semibold text-ink">
                    {project.title}
                  </h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-dim">
                    {project.description || copy.anonymous}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {project.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => review(project, 'approved')}
                      disabled={loading}
                      className={cx(buttonStyles.primary, 'min-h-8 px-2 text-[11px]')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {copy.approve}
                    </button>
                  )}
                  {project.status !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => review(project, 'rejected')}
                      disabled={loading}
                      className={cx(buttonStyles.dangerSoft, 'min-h-8 px-2 text-[11px]')}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {copy.reject}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-dim">
                    {copy.flags}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(project.moderationFlags || []).length ? (
                      project.moderationFlags.map((flag) => (
                        <span
                          key={`${flag.code}-${flag.message}`}
                          className={cx(
                            'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                            flag.severity === 'high'
                              ? 'bg-danger-soft text-danger'
                              : 'bg-warn-soft text-warn'
                          )}
                        >
                          {flag.message}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-ink-dim">{copy.none}</span>
                    )}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.1em] text-ink-dim">
                    {copy.reviewNote}
                  </span>
                  <input
                    value={notes[project.id] || ''}
                    onChange={(event) =>
                      setNotes((current) => ({
                        ...current,
                        [project.id]: event.target.value
                      }))
                    }
                    placeholder={copy.notePlaceholder}
                    className={inputStyles}
                  />
                </label>
              </div>

              <pre className="mt-3 max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-[8px] bg-console-deep p-3 font-mono text-[10px] leading-relaxed text-console-text">
                {project.code || 'No Python code'}
              </pre>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
