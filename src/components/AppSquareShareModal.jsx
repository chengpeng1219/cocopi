import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Blocks,
  CheckCircle2,
  Code2,
  Globe2,
  ShieldCheck,
  Sparkles,
  UserRound,
  X
} from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';
import {
  createSuggestedAppTitle,
  getAppSquarePreviewImage,
  publishAnonymousAppSquareProject
} from '../lib/appSquare.js';
import { buttonStyles, cx, inputStyles } from './ui.jsx';

const COPY = {
  'zh-hans': {
    title: '分享到应用广场',
    subtitle: '匿名发布，无需账号。发布后其他人可以查看、下载和二次编辑。',
    anonymous: '匿名分享',
    approved: '提交后进入审核',
    name: '应用名称',
    description: '一句话介绍',
    category: '分类',
    tags: '标签',
    tagsHint: '用逗号分隔，最多 4 个',
    promptNotice: '提示词不会公开。',
    preview: '当前程序',
    cancel: '取消',
    publish: '发布到广场',
    publishing: '正在审核…',
    successTitle: '已提交审核',
    approvedTitle: '审核已通过',
    successHint: '管理员审核通过后，你的程序会出现在应用广场。',
    successApprovedHint: '自动检查已通过，程序现在已出现在应用广场。',
    viewSquare: '查看应用广场',
    done: '完成',
    continueEdit: '继续编辑',
    noProgram: '当前没有可分享的积木或 Python 程序。',
    failed: '发布失败',
    categories: {
      ai: 'AI 视觉',
      screen: '屏幕显示',
      hardware: '硬件控制',
      voice: '语音',
      bluetooth: '蓝牙',
      other: '其它'
    }
  },
  'zh-hant': {
    title: '分享到應用廣場',
    subtitle: '匿名發布，無需帳號。發布後其他人可以查看、下載和二次編輯。',
    anonymous: '匿名分享',
    approved: '提交後進入審核',
    name: '應用名稱',
    description: '一句話介紹',
    category: '分類',
    tags: '標籤',
    tagsHint: '用逗號分隔，最多 4 個',
    promptNotice: '提示詞不會公開。',
    preview: '目前程式',
    cancel: '取消',
    publish: '發布到廣場',
    publishing: '正在審核…',
    successTitle: '已提交審核',
    approvedTitle: '審核已通過',
    successHint: '管理員審核通過後，你的程式會出現在應用廣場。',
    successApprovedHint: '自動檢查已通過，程式現在已出現在應用廣場。',
    viewSquare: '查看應用廣場',
    done: '完成',
    continueEdit: '繼續編輯',
    noProgram: '目前沒有可分享的積木或 Python 程式。',
    failed: '發布失敗',
    categories: {
      ai: 'AI 視覺',
      screen: '螢幕顯示',
      hardware: '硬體控制',
      voice: '語音',
      bluetooth: '藍牙',
      other: '其它'
    }
  },
  en: {
    title: 'Share to App Square',
    subtitle: 'Publish anonymously without an account. Others can view, download and remix it.',
    anonymous: 'Anonymous share',
    approved: 'Queued for review',
    name: 'App name',
    description: 'Short description',
    category: 'Category',
    tags: 'Tags',
    tagsHint: 'Comma separated, up to 4',
    promptNotice: 'Your prompt will not be public.',
    preview: 'Current program',
    cancel: 'Cancel',
    publish: 'Publish to square',
    publishing: 'Reviewing…',
    successTitle: 'Submitted for review',
    approvedTitle: 'Approved',
    successHint: 'Your program will appear in the App Square after administrator approval.',
    successApprovedHint: 'Automated checks passed. Your program is now in the App Square.',
    viewSquare: 'Open App Square',
    done: 'Done',
    continueEdit: 'Keep editing',
    noProgram: 'There is no block or Python program to share.',
    failed: 'Publish failed',
    categories: {
      ai: 'AI vision',
      screen: 'Screen',
      hardware: 'Hardware',
      voice: 'Voice',
      bluetooth: 'Bluetooth',
      other: 'Other'
    }
  }
};

export default function AppSquareShareModal({
  open,
  code,
  aiPrompt,
  getWorkspaceXml,
  onClose,
  onOpenSquare
}) {
  const { language } = useI18n();
  const copy = COPY[language] || COPY['zh-hans'];
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('ai');
  const [tags, setTags] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [published, setPublished] = useState(null);

  useEffect(() => {
    if (!open) return;
    setTitle(createSuggestedAppTitle(aiPrompt));
    setDescription('');
    setCategory('ai');
    setTags('');
    setBusy(false);
    setError('');
    setPublished(null);
  }, [aiPrompt, open]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [busy, onClose, open]);

  if (!open) return null;

  const publish = async () => {
    setBusy(true);
    setError('');
    try {
      const blocklyXml = getWorkspaceXml?.() || '';
      if (!String(blocklyXml).includes('<block') && !String(code || '').trim()) {
        throw new Error(copy.noProgram);
      }
      const result = await publishAnonymousAppSquareProject({
        title,
        description,
        category,
        tags,
        blocklyXml,
        code
      });
      setPublished(result.project);
    } catch (publishError) {
      const reviewNote = publishError.payload?.review?.note;
      setError(reviewNote || publishError.message || copy.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[rgba(8,17,31,0.58)] p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="square-share-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-[12px] border border-line bg-surface shadow-[0_24px_80px_rgba(8,17,31,0.30)] sm:rounded-[8px]">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2
              id="square-share-title"
              className="flex items-center gap-2 text-[18px] font-semibold text-ink"
            >
              <Globe2 className="h-5 w-5 text-accent" />
              {copy.title}
            </h2>
            <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-ink-dim">
              {copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-[6px] p-2 text-ink-soft hover:bg-surface-sunken disabled:opacity-40"
            aria-label={copy.cancel}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {published ? (
          <div className="flex min-h-80 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok-soft text-ok">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <h3 className="mt-4 text-[23px] font-semibold text-ink">
              {published.status === 'approved'
                ? copy.approvedTitle
                : copy.successTitle}
            </h3>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-dim">
              {published.status === 'approved'
                ? copy.successApprovedHint
                : copy.successHint}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-[11px] font-semibold text-ok">
                <ShieldCheck className="h-3.5 w-3.5" />
                {published.reviewLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-sunken px-3 py-1 text-[11px] font-semibold text-ink-soft">
                <UserRound className="h-3.5 w-3.5" />
                {published.author}
              </span>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={
                  published.status === 'approved' ? onOpenSquare : onClose
                }
                className={buttonStyles.primary}
              >
                {published.status === 'approved'
                  ? copy.viewSquare
                  : copy.done}
                <ArrowRight className="h-4 w-4" />
              </button>
              {published.status === 'approved' && (
                <button
                  type="button"
                  onClick={onClose}
                  className={buttonStyles.secondary}
                >
                  {copy.continueEdit}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-5 p-5 sm:grid-cols-[1fr_230px] sm:p-6">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[10px] font-bold text-accent">
                  <UserRound className="h-3 w-3" />
                  {copy.anonymous}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-1 text-[10px] font-bold text-ok">
                  <ShieldCheck className="h-3 w-3" />
                  {copy.approved}
                </span>
              </div>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-ink-soft">
                  {copy.name}
                </span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={80}
                  className={inputStyles}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-ink-soft">
                  {copy.description}
                </span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={360}
                  className={cx(inputStyles, 'min-h-24 resize-y')}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-ink-soft">
                    {copy.category}
                  </span>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className={inputStyles}
                  >
                    {Object.entries(copy.categories).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-ink-soft">
                    {copy.tags}
                  </span>
                  <input
                    value={tags}
                    onChange={(event) => setTags(event.target.value)}
                    className={inputStyles}
                    placeholder={copy.tagsHint}
                  />
                </label>
              </div>

              {error && (
                <div className="rounded-[8px] border border-danger-line bg-danger-soft px-3 py-2 text-[12px] text-danger">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={publish}
                  disabled={busy}
                  className={buttonStyles.primary}
                >
                  <Sparkles className="h-4 w-4" />
                  {busy ? copy.publishing : copy.publish}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className={buttonStyles.secondary}
                >
                  {copy.cancel}
                </button>
              </div>
              <p className="text-[10px] text-ink-dim">{copy.promptNotice}</p>
            </div>

            <aside className="space-y-3">
              <div className="overflow-hidden rounded-[8px] border border-line">
                <img
                  src={getAppSquarePreviewImage(category)}
                  alt=""
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="space-y-2 bg-surface p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                    <Blocks className="h-3.5 w-3.5 text-accent" />
                    {title || createSuggestedAppTitle(aiPrompt)}
                  </div>
                  <p className="line-clamp-3 text-[10px] leading-relaxed text-ink-dim">
                    {description || copy.subtitle}
                  </p>
                </div>
              </div>
              <div className="rounded-[8px] border border-line bg-console-deep p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold text-console-info">
                  <Code2 className="h-3.5 w-3.5" />
                  Python
                </div>
                <pre className="max-h-44 overflow-hidden whitespace-pre-wrap break-words font-mono text-[9px] leading-relaxed text-console-text">
                  {String(code || '').slice(0, 900) || copy.noProgram}
                </pre>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
