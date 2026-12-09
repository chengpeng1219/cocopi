import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Blocks,
  Bluetooth,
  Bot,
  Clock3,
  Code2,
  Download,
  FileCode2,
  Globe2,
  Mic2,
  Monitor,
  PencilRuler,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
  X
} from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';
import {
  getAppSquarePreviewImage,
  getAppSquareProject,
  listAppSquareProjects,
  queueAppSquareImport,
  subscribeAppSquareProjects
} from '../lib/appSquare.js';
import { SQUARE_FEATURED_APPS } from '../data/squareApps.js';
import {
  StatusPill,
  buttonStyles,
  cx,
  inputStyles
} from './ui.jsx';

const COPY = {
  'zh-hans': {
    eyebrow: '匿名分享 · 无需登录',
    title: '应用广场',
    summary: '浏览社区作品，下载项目文件，或直接载入积木编辑区继续创作。',
    create: '去创作台',
    share: '分享我的程序',
    search: '搜索应用、标签或作者',
    all: '全部',
    latest: '最新发布',
    open: '查看应用',
    apply: '应用到积木区',
    downloadXml: '下载项目',
    downloadPy: '下载 Python',
    blocks: '块积木',
    featured: '精选',
    community: '匿名分享',
    approved: '审核通过',
    empty: '没有找到匹配的应用',
    emptyHint: '换个关键词或选择其它分类。',
    prototype: '匿名分享会先经过自动检查和人工审核，批准后才会公开。',
    detailTitle: '应用详情',
    author: '分享者',
    published: '发布时间',
    tags: '标签',
    review: '审核状态',
    close: '关闭',
    noCode: '这个示例只提供积木项目文件，应用后可生成 Python。',
    downloads: '下载项目',
    totalApps: '个应用',
    anonymousApps: '个匿名分享',
    safeNote: '公开内容经过审核，不会自动在你的设备上运行。'
  },
  'zh-hant': {
    eyebrow: '匿名分享 · 無需登入',
    title: '應用廣場',
    summary: '瀏覽社群作品，下載專案檔，或直接載入積木編輯區繼續創作。',
    create: '去創作台',
    share: '分享我的程式',
    search: '搜尋應用、標籤或作者',
    all: '全部',
    latest: '最新發布',
    open: '查看應用',
    apply: '套用到積木區',
    downloadXml: '下載專案',
    downloadPy: '下載 Python',
    blocks: '塊積木',
    featured: '精選',
    community: '匿名分享',
    approved: '審核通過',
    empty: '找不到符合的應用',
    emptyHint: '換個關鍵字或選擇其它分類。',
    prototype: '匿名分享會先經過自動檢查和人工審核，批准後才會公開。',
    detailTitle: '應用詳情',
    author: '分享者',
    published: '發布時間',
    tags: '標籤',
    review: '審核狀態',
    close: '關閉',
    noCode: '這個範例只提供積木專案檔，套用後可產生 Python。',
    totalApps: '個應用',
    anonymousApps: '個匿名分享',
    safeNote: '公開內容經過審核，不會自動在你的裝置上執行。'
  },
  en: {
    eyebrow: 'Anonymous sharing · No sign-in',
    title: 'App Square',
    summary: 'Browse community projects, download files, or open them in the block editor.',
    create: 'Open studio',
    share: 'Share my program',
    search: 'Search apps, tags or authors',
    all: 'All',
    latest: 'Latest',
    open: 'View app',
    apply: 'Use in block editor',
    downloadXml: 'Download project',
    downloadPy: 'Download Python',
    blocks: 'blocks',
    featured: 'Featured',
    community: 'Anonymous',
    approved: 'Approved',
    empty: 'No matching apps',
    emptyHint: 'Try another keyword or category.',
    prototype: 'Anonymous submissions are automatically checked and manually reviewed before publication.',
    detailTitle: 'App details',
    author: 'Shared by',
    published: 'Published',
    tags: 'Tags',
    review: 'Review',
    close: 'Close',
    noCode: 'This featured app provides a block project. Python is generated after applying it.',
    totalApps: 'apps',
    anonymousApps: 'anonymous shares',
    safeNote: 'Public content is reviewed and never runs automatically on your device.'
  }
};

const CATEGORY_META = {
  all: { icon: Store, label: { 'zh-hans': '全部', 'zh-hant': '全部', en: 'All' } },
  ai: { icon: Bot, label: { 'zh-hans': 'AI 视觉', 'zh-hant': 'AI 視覺', en: 'AI vision' } },
  screen: { icon: Monitor, label: { 'zh-hans': '屏幕', 'zh-hant': '螢幕', en: 'Screen' } },
  hardware: { icon: PencilRuler, label: { 'zh-hans': '硬件', 'zh-hant': '硬體', en: 'Hardware' } },
  voice: { icon: Mic2, label: { 'zh-hans': '语音', 'zh-hant': '語音', en: 'Voice' } },
  bluetooth: { icon: Bluetooth, label: { 'zh-hans': '蓝牙', 'zh-hant': '藍牙', en: 'Bluetooth' } },
  other: { icon: Globe2, label: { 'zh-hans': '其它', 'zh-hant': '其它', en: 'Other' } }
};

function localized(value, language) {
  if (typeof value === 'string') return value;
  return value?.[language] || value?.['zh-hans'] || value?.en || '';
}

function formatDate(value, language) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'en' ? 'en' : 'zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date);
}

function downloadText(content, filename, type) {
  if (!content) return;
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function safeFilename(value) {
  return String(value || 'cocopi-app')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 60);
}

function AppCard({ app, copy, language, onOpen, onApply, onDownload }) {
  const CategoryIcon = CATEGORY_META[app.category]?.icon || Globe2;
  return (
    <article className="group overflow-hidden rounded-[8px] border border-line bg-surface transition hover:-translate-y-0.5 hover:border-accent-line hover:shadow-[0_12px_28px_rgba(37,71,135,0.12)]">
      <button
        type="button"
        onClick={() => onOpen(app)}
        className="relative block aspect-[16/9] w-full overflow-hidden bg-surface-sunken text-left"
        aria-label={`${copy.open}: ${localized(app.title, language)}`}
      >
        <img
          src={app.image || getAppSquarePreviewImage(app.category)}
          alt=""
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,17,31,0.02),rgba(8,17,31,0.56))]" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-surface/92 px-2 py-1 text-[10px] font-bold text-ink shadow-sm">
          <CategoryIcon className="h-3 w-3 text-accent" />
          {localized(CATEGORY_META[app.category]?.label, language)}
        </span>
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-700/92 px-2 py-1 text-[10px] font-bold text-white">
          <ShieldCheck className="h-3 w-3" />
          {copy.approved}
        </span>
      </button>

      <div className="space-y-3 p-4">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 text-[16px] font-semibold leading-snug text-ink">
              {localized(app.title, language)}
            </h3>
            {app.source === 'featured' ? (
              <StatusPill tone="accent">{copy.featured}</StatusPill>
            ) : (
              <StatusPill tone="ok">{copy.community}</StatusPill>
            )}
          </div>
          <p className="mt-2 line-clamp-2 min-h-9 text-[12px] leading-relaxed text-ink-dim">
            {localized(app.description, language)}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(app.tags || []).slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-surface-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-dim"
            >
              {tag}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink-dim">
          <span className="inline-flex items-center gap-1.5">
            <UserRound className="h-3.5 w-3.5" />
            {app.author}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Blocks className="h-3.5 w-3.5" />
            {app.blockCount} {copy.blocks}
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button
            type="button"
            onClick={() => onApply(app)}
            className={buttonStyles.primary}
          >
            <PuzzleIcon />
            {copy.apply}
          </button>
          <button
            type="button"
            onClick={() => onDownload(app)}
            className="rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-ink-soft hover:bg-surface-sunken"
            aria-label={copy.downloadXml}
            title={copy.downloadXml}
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

function PuzzleIcon() {
  return <Blocks className="h-4 w-4" aria-hidden="true" />;
}

export default function AppSquarePage({ onOpenStudio }) {
  const { language } = useI18n();
  const copy = COPY[language] || COPY['zh-hans'];
  const [storedApps, setStoredApps] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const projects = await listAppSquareProjects();
        if (!cancelled) {
          setStoredApps(projects);
          setNotice('');
        }
      } catch (error) {
        if (!cancelled) setNotice(error.message || '应用广场加载失败');
      }
    };
    refresh();
    const unsubscribe = subscribeAppSquareProjects(refresh);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelected(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [selected]);

  const apps = useMemo(
    () =>
      [...storedApps, ...SQUARE_FEATURED_APPS].sort(
        (a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)
      ),
    [storedApps]
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (category !== 'all' && app.category !== category) return false;
      if (!term) return true;
      return [
        localized(app.title, language),
        localized(app.description, language),
        app.author,
        ...(app.tags || [])
      ]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [apps, category, language, query]);

  const anonymousCount = storedApps.length;

  const loadProjectDetail = async (app) => {
    if (app.blocklyXml || app.code) return app;
    return getAppSquareProject(app.id);
  };

  const openApp = async (app) => {
    setNotice('');
    try {
      setSelected(await loadProjectDetail(app));
    } catch (error) {
      setNotice(error.message || '应用详情加载失败');
    }
  };

  const applyApp = async (app) => {
    try {
      const detail = await loadProjectDetail(app);
      queueAppSquareImport({
        ...detail,
        title: localized(detail.title, language)
      });
      setSelected(null);
      onOpenStudio();
    } catch (error) {
      setNotice(error.message || '载入应用失败');
    }
  };

  const downloadXml = (app) => {
    downloadText(
      app.blocklyXml,
      `${safeFilename(localized(app.title, language))}.xml`,
      'application/xml'
    );
  };

  const downloadPython = (app) => {
    downloadText(
      app.code,
      `${safeFilename(localized(app.title, language))}.py`,
      'text/x-python'
    );
  };

  const downloadApp = async (app) => {
    try {
      const detail = await loadProjectDetail(app);
      if (detail.blocklyXml) downloadXml(detail);
      else downloadPython(detail);
    } catch (error) {
      setNotice(error.message || '应用下载失败');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-5 pb-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            {copy.eyebrow}
          </div>
          <h1 className="mt-2 text-[30px] font-semibold tracking-tight text-ink sm:text-[34px]">
            {copy.title}
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-ink-dim">
            {copy.summary}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenStudio}
            className={buttonStyles.secondary}
          >
            <Code2 className="h-4 w-4" />
            {copy.create}
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            className={buttonStyles.primary}
          >
            <Sparkles className="h-4 w-4" />
            {copy.share}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-3 rounded-[8px] border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative block flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={cx(inputStyles, 'pl-9')}
              placeholder={copy.search}
              aria-label={copy.search}
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CATEGORY_META)
              .filter((key) => key === 'all' || apps.some((app) => app.category === key))
              .map((key) => {
                const Icon = CATEGORY_META[key].icon;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    className={cx(
                      'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold',
                      category === key
                        ? 'border-accent-line bg-accent-soft text-accent'
                        : 'border-line bg-surface text-ink-soft hover:bg-surface-sunken'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {localized(CATEGORY_META[key].label, language)}
                  </button>
                );
              }))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink-dim">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Store className="h-3.5 w-3.5" />
              {apps.length} {copy.totalApps}
            </span>
            <span className="inline-flex items-center gap-1">
              <UserRound className="h-3.5 w-3.5" />
              {anonymousCount} {copy.anonymousApps}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3.5 w-3.5" />
              {copy.latest}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-ok" />
            {copy.safeNote}
          </span>
        </div>
        <p className="text-[10px] text-ink-dim">{copy.prototype}</p>
      </div>

      {notice && (
        <div className="rounded-[8px] border border-danger-line bg-danger-soft px-4 py-3 text-[12px] text-danger">
          {notice}
        </div>
      )}

      {filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              copy={copy}
              language={language}
              onOpen={openApp}
              onApply={applyApp}
              onDownload={downloadApp}
            />
          ))}
        </div>
      ) : (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-[8px] border border-dashed border-line bg-surface px-6 text-center">
          <Search className="h-8 w-8 text-ink-dim" />
          <h2 className="mt-3 text-[16px] font-semibold text-ink">{copy.empty}</h2>
          <p className="mt-1 text-[12px] text-ink-dim">{copy.emptyHint}</p>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgba(8,17,31,0.54)] p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="square-app-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[12px] border border-line bg-surface shadow-[0_24px_80px_rgba(8,17,31,0.30)] sm:rounded-[8px]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-dim">
                {copy.detailTitle}
              </span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-[6px] p-1.5 text-ink-soft hover:bg-surface-sunken"
                aria-label={copy.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.08fr_0.92fr]">
              <div className="relative min-h-64 overflow-hidden bg-surface-sunken lg:min-h-[520px]">
                <img
                  src={selected.image}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,17,31,0.04),rgba(8,17,31,0.66))]" />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2">
                  {(selected.tags || []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex min-h-0 flex-col p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="ok">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {selected.reviewLabel || copy.approved}
                  </StatusPill>
                  <StatusPill tone="accent">
                    <Blocks className="h-3.5 w-3.5" />
                    {selected.blockCount} {copy.blocks}
                  </StatusPill>
                </div>
                <h2
                  id="square-app-title"
                  className="mt-4 text-[24px] font-semibold tracking-tight text-ink"
                >
                  {localized(selected.title, language)}
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-ink-dim">
                  {localized(selected.description, language)}
                </p>

                <dl className="mt-5 grid grid-cols-2 gap-3 rounded-[8px] border border-line bg-surface-sunken p-3 text-[11px]">
                  <div>
                    <dt className="text-ink-dim">{copy.author}</dt>
                    <dd className="mt-1 font-semibold text-ink">{selected.author}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-dim">{copy.published}</dt>
                    <dd className="mt-1 font-semibold text-ink">
                      {formatDate(selected.publishedAt, language)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 rounded-[8px] border border-line bg-console-deep p-3">
                  <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-console-info">
                    <FileCode2 className="h-3.5 w-3.5" />
                    Python
                  </div>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-console-text">
                    {selected.code || copy.noCode}
                  </pre>
                </div>

                <div className="mt-auto grid gap-2 pt-5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => applyApp(selected)}
                    className={buttonStyles.primary}
                  >
                    <PuzzleIcon />
                    {copy.apply}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadXml(selected)}
                    className={buttonStyles.secondary}
                  >
                    <Download className="h-4 w-4" />
                    {copy.downloadXml}
                  </button>
                  {selected.code && (
                    <button
                      type="button"
                      onClick={() => downloadPython(selected)}
                      className={buttonStyles.secondary}
                    >
                      <FileCode2 className="h-4 w-4" />
                      {copy.downloadPy}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
