import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  ListTree,
  X
} from 'lucide-react';
import guideMarkdown from '../../docs/cocopi-platform-complete-user-guide.md?raw';
import { USAGE_GUIDE_CONTENT } from '../data/usageGuideContent.js';
import {
  markdownHeadings,
  parseSimpleMarkdown
} from '../lib/simpleMarkdown.js';
import HardwareViewCarousel from './HardwareViewCarousel.jsx';

const HIDDEN_SECTIONS = new Set([
  '目录',
  '后续接入首页时的整理建议'
]);
const INLINE_PATTERN =
  /(!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*)/g;

function visibleBlocks(blocks) {
  let hidden = false;
  return blocks.filter((block) => {
    if (block.type === 'heading' && block.level <= 2) {
      hidden = HIDDEN_SECTIONS.has(block.text);
    }
    return !hidden;
  });
}

function assetUrl(source) {
  const value = String(source || '');
  const prefix = './assets/cocopi-platform-user-guide/';
  if (value.startsWith(prefix)) {
    return `${import.meta.env.BASE_URL}guide-assets/cocopi-platform-user-guide/${value.slice(prefix.length)}`;
  }
  return value;
}

function scrollToHeading(id) {
  document.getElementById(id)?.scrollIntoView({
    behavior: 'auto',
    block: 'start'
  });
}

function renderInline(text, keyPrefix = 'inline') {
  const parts = [];
  let cursor = 0;
  let match;
  const pattern = new RegExp(INLINE_PATTERN.source, 'g');
  while ((match = pattern.exec(String(text || '')))) {
    if (match.index > cursor) {
      parts.push(String(text).slice(cursor, match.index));
    }
    const key = `${keyPrefix}-${parts.length}`;
    if (match[1].startsWith('![')) {
      parts.push(
        <img
          key={key}
          src={assetUrl(match[3])}
          alt={match[2]}
          width="1440"
          height="980"
          loading="lazy"
          className="my-5 h-auto w-full rounded-[8px] border border-line bg-surface object-contain shadow-[0_4px_18px_rgba(30,55,90,0.08)]"
        />
      );
    } else if (match[1].startsWith('[')) {
      const href = match[5];
      const internal = href.startsWith('#');
      parts.push(
        <a
          key={key}
          href={href}
          target={internal ? undefined : '_blank'}
          rel={internal ? undefined : 'noreferrer'}
          onClick={
            internal
              ? (event) => {
                  event.preventDefault();
                  scrollToHeading(decodeURIComponent(href.slice(1)));
                }
              : undefined
          }
          className="font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
        >
          {renderInline(match[4], `${key}-link`)}
        </a>
      );
    } else if (match[6] !== undefined) {
      parts.push(
        <code
          key={key}
          className="rounded-[4px] border border-line bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.92em] text-ink"
        >
          {match[6]}
        </code>
      );
    } else {
      parts.push(
        <strong key={key} className="font-semibold text-ink">
          {renderInline(match[7], `${key}-strong`)}
        </strong>
      );
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < String(text || '').length) {
    parts.push(String(text).slice(cursor));
  }
  return parts;
}

function CodeBlock({ code, language, index }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch (_) {
      setCopied(false);
    }
  };
  return (
    <div className="my-5 overflow-hidden rounded-[8px] border border-console-line bg-console">
      <div className="flex items-center justify-between border-b border-console-line bg-console-raised px-3 py-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-console-dim">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 text-[11px] text-console-dim hover:text-console-text"
          aria-label={copied ? '已复制代码' : `复制代码片段 ${index + 1}`}
        >
          {copied ? (
            <Check aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[12px] leading-6 text-console-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownArticle({ blocks }) {
  let codeIndex = 0;
  return blocks.map((block, index) => {
    if (block.type === 'heading') {
      const common = `scroll-mt-28 ${index > 0 ? 'mt-10' : ''}`;
      if (block.level === 2) {
        return (
          <h2
            key={block.id}
            id={block.id}
            className={`${common} border-b border-line pb-3 text-[26px] font-bold leading-tight text-ink`}
          >
            {block.text}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3
            key={block.id}
            id={block.id}
            className={`${common} text-[19px] font-semibold leading-7 text-ink`}
          >
            {block.text}
          </h3>
        );
      }
      return (
        <h4
          key={block.id}
          id={block.id}
          className={`${common} text-[15px] font-semibold leading-6 text-ink`}
        >
          {block.text}
        </h4>
      );
    }
    if (block.type === 'paragraph') {
      return (
        <p key={`p-${index}`} className="mt-4 text-[14px] leading-7 text-ink-soft">
          {renderInline(block.text, `p-${index}`)}
        </p>
      );
    }
    if (block.type === 'quote') {
      return (
        <blockquote
          key={`quote-${index}`}
          className="mt-4 border-l-[3px] border-accent bg-accent-soft/65 px-4 py-3 text-[13px] leading-6 text-ink-soft"
        >
          {renderInline(block.text, `quote-${index}`)}
        </blockquote>
      );
    }
    if (block.type === 'code') {
      const current = codeIndex;
      codeIndex += 1;
      return (
        <CodeBlock
          key={`code-${index}`}
          code={block.code}
          language={block.language}
          index={current}
        />
      );
    }
    if (block.type === 'unordered-list') {
      return (
        <ul key={`ul-${index}`} className="mt-4 space-y-2 pl-5">
          {block.items.map((item, itemIndex) => (
            <li
              key={`${index}-${itemIndex}`}
              className="list-disc text-[14px] leading-7 text-ink-soft marker:text-accent"
            >
              {renderInline(item, `ul-${index}-${itemIndex}`)}
            </li>
          ))}
        </ul>
      );
    }
    if (block.type === 'ordered-list') {
      return (
        <ol key={`ol-${index}`} className="mt-4 space-y-2 pl-6">
          {block.items.map((item, itemIndex) => (
            <li
              key={`${index}-${itemIndex}`}
              className="list-decimal text-[14px] leading-7 text-ink-soft marker:font-semibold marker:text-accent"
            >
              {renderInline(item, `ol-${index}-${itemIndex}`)}
            </li>
          ))}
        </ol>
      );
    }
    if (block.type === 'table') {
      return (
        <div
          key={`table-${index}`}
          className="my-5 overflow-x-auto rounded-[8px] border border-line"
        >
          <table className="min-w-full border-collapse bg-surface text-left">
            <thead className="bg-surface-sunken">
              <tr>
                {block.headers.map((header, cellIndex) => (
                  <th
                    key={`${index}-h-${cellIndex}`}
                    className="border-b border-line px-3 py-2.5 text-[12px] font-semibold text-ink"
                  >
                    {renderInline(header, `th-${index}-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={`${index}-r-${rowIndex}`} className="border-b border-line last:border-b-0">
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`${index}-${rowIndex}-${cellIndex}`}
                      className="px-3 py-2.5 align-top text-[12px] leading-5 text-ink-soft"
                    >
                      {renderInline(cell, `td-${index}-${rowIndex}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (block.type === 'divider') {
      return <hr key={`hr-${index}`} className="my-8 border-line" />;
    }
    return null;
  });
}

export default function DetailedUsageGuidePage({ onBack, onOpenStudio }) {
  const content = USAGE_GUIDE_CONTENT['zh-hans'];
  const articleRef = useRef(null);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const { blocks, headings } = useMemo(() => {
    const start = guideMarkdown.indexOf('## 阅读说明');
    const source = start >= 0 ? guideMarkdown.slice(start) : guideMarkdown;
    const parsed = visibleBlocks(parseSimpleMarkdown(source));
    return {
      blocks: parsed,
      headings: markdownHeadings(parsed, 2)
    };
  }, []);

  return (
    <div
      className="min-h-full bg-paper text-ink"
      style={{
        '--guide-bottom-gap': '0.75rem',
        '--guide-toc-top': '5.1875rem'
      }}
    >
      <section className="overflow-hidden rounded-[var(--radius-box)] border border-[#dbe7fb] bg-[linear-gradient(135deg,#eef5ff_0%,#ffffff_20%,#ffffff_74%,#f7fbff_100%)] text-ink">
        <div className="grid min-h-[calc(100dvh-84px)] grid-cols-1 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center px-5 py-10 sm:px-9 lg:col-span-5 lg:px-10 lg:py-12 xl:px-12">
            <div className="inline-flex w-fit items-center rounded-full border border-[#cfe0fb] bg-white/75 px-4 py-2 text-[12px] font-medium text-[#2563eb] shadow-[0_1px_2px_rgba(37,99,235,0.04)] backdrop-blur-sm">
              {content.eyebrow}
            </div>
            <h1 className="mt-6 max-w-[680px] text-[34px] font-extrabold leading-[1.1] tracking-tight text-[#101828] sm:text-[42px] lg:text-[42px] xl:text-[48px] 2xl:text-[54px]">
              <span className="block">{content.heroHeadline1}</span>
              <span className="block">从开箱到完整项目实战</span>
            </h1>
            <p className="mt-6 max-w-[620px] text-[14px] leading-7 text-[#4b5563] sm:text-[16px] sm:leading-8">
              从打开网址、认识页面、连接真机，到积木、AI 编程、人脸识别和双机蓝牙通信，本页提供面向零基础用户的完整操作说明。
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {['详细操作', '积木与 AI', '连接诊断', '人脸识别', '蓝牙双机'].map(
                (label) => (
                  <span
                    key={label}
                    className="inline-flex min-h-9 items-center rounded-full border border-[#d8e3f2] bg-white/75 px-4 text-[12px] text-[#43516b] shadow-[0_1px_2px_rgba(31,54,91,0.03)] sm:text-[13px]"
                  >
                    {label}
                  </span>
                )
              )}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#2563eb] px-7 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(37,99,235,0.24)] transition-colors hover:bg-[#1d4ed8] sm:text-[15px]"
              >
                {content.start}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#d8e3f2] bg-white/80 px-6 text-[14px] font-semibold text-[#27364b] transition-colors hover:border-[#bcd2f5] hover:bg-white hover:text-[#2563eb] sm:text-[15px]"
              >
                {content.back}
              </button>
            </div>
          </div>
          <div className="flex min-h-[420px] flex-col px-3 pb-5 sm:px-6 lg:col-span-7 lg:min-h-0 lg:px-5 lg:py-8 xl:px-8">
            <div className="min-h-[380px] flex-1">
              <HardwareViewCarousel variant="hero" />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-6 grid max-w-[1500px] gap-8 px-2 pb-[var(--guide-bottom-gap)] sm:px-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-4 max-h-[calc(100dvh-var(--guide-toc-top)-var(--guide-bottom-gap))] overflow-y-auto overscroll-contain rounded-[8px] border border-line bg-surface p-3">
            <div className="flex items-center gap-2 border-b border-line px-1 pb-3">
              <ListTree aria-hidden="true" className="h-4 w-4 text-accent" />
              <span className="text-[13px] font-semibold text-ink">详细目录</span>
            </div>
            <nav className="mt-2 space-y-0.5" aria-label="使用说明详细目录">
              {headings.map((heading) => (
                <button
                  key={heading.id}
                  type="button"
                  onClick={() => scrollToHeading(heading.id)}
                  className="block w-full rounded-[5px] px-2 py-1.5 text-left text-[11px] leading-5 text-ink-soft hover:bg-accent-soft hover:text-accent"
                >
                  {heading.text}
                </button>
              ))}
            </nav>
          </div>
        </aside>

        <article
          ref={articleRef}
          className="min-w-0 rounded-[var(--radius-box)] border border-line bg-surface px-5 py-7 shadow-[0_2px_12px_rgba(25,50,85,0.05)] sm:px-8 sm:py-9 xl:px-12"
        >
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
            <div className="flex items-center gap-2">
              <BookOpen aria-hidden="true" className="h-5 w-5 text-accent" />
              <div>
                <h2 className="text-[18px] font-semibold text-ink">
                  CocoPi2 详细使用手册
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-dim">
                  内容直接读取本地 Markdown，与文档文件保持同步
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-[6px] border border-line bg-paper px-3 text-[11px] font-semibold text-ink-soft hover:text-accent"
            >
              打开创作台
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
          <MarkdownArticle blocks={blocks} />
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-10 items-center gap-2 rounded-[7px] border border-line bg-paper px-4 text-[12px] font-semibold text-ink-soft hover:text-accent"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              返回硬件仿真
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex min-h-10 items-center gap-2 rounded-[7px] bg-accent px-4 text-[12px] font-semibold text-white hover:bg-accent-strong"
            >
              进入创作台
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </article>
      </div>

      <button
        type="button"
        onClick={() => setMobileTocOpen(true)}
        className="fixed bottom-4 right-4 z-40 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-[12px] font-semibold text-white shadow-[0_10px_30px_rgba(37,99,235,0.3)] lg:hidden"
        aria-label="打开使用说明目录"
      >
        <ListTree aria-hidden="true" className="h-4 w-4" />
        目录
      </button>

      {mobileTocOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end bg-ink/45 p-3 backdrop-blur-[2px] lg:hidden"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMobileTocOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-guide-toc-title"
            className="max-h-[82vh] w-full overflow-hidden rounded-[var(--radius-box)] border border-line bg-surface shadow-[0_20px_60px_rgba(22,44,80,0.24)]"
          >
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 id="mobile-guide-toc-title" className="text-[15px] font-semibold text-ink">
                  使用说明目录
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-dim">
                  选择章节后立即跳转
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileTocOpen(false)}
                className="rounded-[6px] p-2 text-ink-dim hover:bg-surface-sunken hover:text-ink"
                aria-label="关闭使用说明目录"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </header>
            <nav className="max-h-[calc(82vh-70px)] overflow-y-auto p-3" aria-label="移动端使用说明目录">
              {headings.map((heading) => (
                <button
                  key={heading.id}
                  type="button"
                  onClick={() => {
                    setMobileTocOpen(false);
                    window.requestAnimationFrame(() => scrollToHeading(heading.id));
                  }}
                  className="block min-h-10 w-full rounded-[6px] border-b border-line px-2 py-2 text-left text-[12px] font-medium leading-5 text-ink-soft last:border-b-0 hover:bg-accent-soft hover:text-accent"
                >
                  {heading.text}
                </button>
              ))}
            </nav>
          </section>
        </div>
      )}
    </div>
  );
}
