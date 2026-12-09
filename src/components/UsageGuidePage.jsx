import { useRef } from 'react';
import {
  ArrowRight,
  Blocks,
  Camera,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Cpu,
  Gamepad2,
  Lightbulb,
  Mic2,
  Monitor,
  Play,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Terminal,
  Usb
} from 'lucide-react';
import { HARDWARE_PARTS } from '../data/hardwareParts.js';
import { localizeHardwarePart } from '../data/hardwarePartsI18n.js';
import { USAGE_GUIDE_CONTENT } from '../data/usageGuideContent.js';
import { useI18n } from '../lib/i18n.jsx';
import DetailedUsageGuidePage from './DetailedUsageGuidePage.jsx';
import HardwareViewCarousel from './HardwareViewCarousel.jsx';

const CAPABILITY_ICONS = [Camera, Gamepad2, Mic2, Cpu];
const HERO_SPECS = [
  'overview.specDisplay',
  'overview.specCamera',
  'overview.specAi',
  'overview.specConnection',
  'overview.specExpansion'
];
const PART_IDS = [
  'screen',
  'camera_back',
  'power_switch_left',
  'right_io',
  'top_sleep_ports',
  'bottom_ports'
];
const WEBSITE_ICONS = [Usb, Blocks, Sparkles, Terminal, Play, CircleHelp];

function LocalizedUsageGuidePage({ onBack, onOpenStudio }) {
  const { language, t } = useI18n();
  const content = USAGE_GUIDE_CONTENT[language] || USAGE_GUIDE_CONTENT['zh-hans'];
  const introRef = useRef(null);
  const hardwareRef = useRef(null);
  const quickStartRef = useRef(null);
  const websiteRef = useRef(null);
  const faqRef = useRef(null);
  const navRefs = {
    intro: introRef,
    hardware: hardwareRef,
    quickStart: quickStartRef,
    website: websiteRef,
    faq: faqRef
  };

  const scrollTo = (key) => {
    navRefs[key]?.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  };

  return (
    <div className="min-h-full bg-paper pb-10 text-ink">
      <section className="overflow-hidden rounded-[var(--radius-box)] border border-[#dbe7fb] bg-[linear-gradient(135deg,#eef5ff_0%,#ffffff_20%,#ffffff_74%,#f7fbff_100%)] text-ink">
        <div className="grid min-h-[calc(100dvh-84px)] grid-cols-1 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center px-5 py-10 sm:px-9 lg:col-span-5 lg:px-10 lg:py-12 xl:px-12">
            <div className="inline-flex w-fit items-center rounded-full border border-[#cfe0fb] bg-white/75 px-4 py-2 text-[12px] font-medium text-[#2563eb] shadow-[0_1px_2px_rgba(37,99,235,0.04)] backdrop-blur-sm">
              {content.eyebrow}
            </div>
            <h1 className="mt-6 max-w-[680px] text-[34px] font-extrabold leading-[1.1] tracking-tight text-[#101828] sm:text-[42px] lg:text-[42px] xl:text-[48px] 2xl:text-[54px]">
              <span className="block">{content.heroHeadline1}</span>
              <span className="block">{content.heroHeadline2}</span>
            </h1>
            <p className="mt-6 max-w-[620px] text-[14px] leading-7 text-[#4b5563] sm:text-[16px] sm:leading-8">
              {content.summary}
            </p>
            <div className="mt-6 flex max-w-[720px] flex-wrap gap-2.5">
              {HERO_SPECS.map((key) => (
                <span
                  key={key}
                  className="inline-flex min-h-9 items-center rounded-full border border-[#d8e3f2] bg-white/75 px-4 text-[12px] text-[#43516b] shadow-[0_1px_2px_rgba(31,54,91,0.03)] sm:text-[13px]"
                >
                  {t(key)}
                </span>
              ))}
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

      <nav className="sticky top-0 z-20 -mx-[10px] mt-3 overflow-x-auto border-y border-line bg-paper/95 px-[10px] py-2 backdrop-blur">
        <div className="mx-auto flex min-w-max items-center gap-1">
          {Object.entries(content.nav).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => scrollTo(key)}
              className="min-h-8 rounded-[6px] px-3 text-[12px] font-semibold text-ink-soft hover:bg-surface hover:text-accent"
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <section ref={introRef} className="scroll-mt-16 px-2 py-10 sm:px-5">
        <div className="mx-auto max-w-[1260px]">
          <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-accent">
                CocoPi2 / cocopi2
              </p>
              <h2 className="mt-2 max-w-xl text-[26px] font-bold leading-tight text-ink">
                {content.intro.title}
              </h2>
            </div>
            <p className="max-w-3xl text-[14px] leading-7 text-ink-soft">
              {content.intro.body}
            </p>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {content.intro.highlights.map((item, index) => {
              const Icon = CAPABILITY_ICONS[index];
              return (
                <div
                  key={item.title}
                  className="border-t-2 border-accent/60 bg-surface px-4 py-4 shadow-[0_1px_2px_rgba(20,40,70,0.05)]"
                >
                  <Icon aria-hidden="true" className="h-5 w-5 text-accent" />
                  <h3 className="mt-3 text-[14px] font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-[12px] leading-5 text-ink-soft">{item.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section ref={hardwareRef} className="scroll-mt-16 bg-surface px-2 py-12 sm:px-5">
        <div className="mx-auto max-w-[1260px]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#d97706]">
                Hardware
              </p>
              <h2 className="mt-2 text-[26px] font-bold text-ink">{content.hardware.title}</h2>
              <p className="mt-2 max-w-3xl text-[13px] leading-6 text-ink-soft">
                {content.hardware.body}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-[8px] border border-[#f5c26b] bg-[#fff8e8] px-3 py-2 text-[12px] text-[#8a5a00]">
              <Lightbulb aria-hidden="true" className="h-4 w-4 shrink-0" />
              {content.hardware.hint}
            </div>
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {PART_IDS.map((id) => {
              const part = localizeHardwarePart(HARDWARE_PARTS[id], language);
              return (
                <article
                  key={id}
                  className="min-h-[150px] rounded-[8px] border border-line bg-paper p-4 text-left"
                >
                  <span className="text-[11px] font-semibold text-accent">{part.badge}</span>
                  <h3 className="mt-2 text-[14px] font-semibold leading-5 text-ink">{part.name}</h3>
                  <p className="mt-2 text-[12px] leading-5 text-ink-soft">{part.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section ref={quickStartRef} className="scroll-mt-16 px-2 py-12 sm:px-5">
        <div className="mx-auto max-w-[1260px]">
          <div className="grid gap-8 lg:grid-cols-[0.65fr_1.35fr]">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#0f9f7f]">
                Quick start
              </p>
              <h2 className="mt-2 text-[26px] font-bold text-ink">{content.quickStart.title}</h2>
              <div className="mt-5 flex items-center gap-3 rounded-[8px] bg-[#0f9f7f] px-4 py-5 text-white">
                <PlugZap aria-hidden="true" className="h-8 w-8 shrink-0" />
                <div>
                  <p className="text-[13px] font-semibold">Power → USB-C → WebUSB</p>
                  <p className="mt-1 text-[11px] leading-5 text-white/80">
                    {content.quickStart.steps[1].text}
                  </p>
                </div>
              </div>
            </div>
            <ol className="space-y-2">
              {content.quickStart.steps.map((step, index) => (
                <li key={step.title} className="flex gap-3 rounded-[8px] border border-line bg-surface p-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-[12px] font-bold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-[13px] font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-[12px] leading-5 text-ink-soft">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="bg-[#edf4f1] px-2 py-12 sm:px-5">
        <div className="mx-auto max-w-[1260px]">
          <h2 className="text-[26px] font-bold text-ink">{content.ports.title}</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {content.ports.groups.map((group, index) => {
              const Icon = [Monitor, Gamepad2, Blocks, Usb][index];
              return (
                <div key={group.title} className="rounded-[8px] border border-[#cfe3dd] bg-white p-4">
                  <Icon aria-hidden="true" className="h-5 w-5 text-[#0f9f7f]" />
                  <h3 className="mt-3 text-[14px] font-semibold text-ink">{group.title}</h3>
                  <ul className="mt-2 space-y-2">
                    {group.items.map((item) => (
                      <li key={item} className="flex gap-2 text-[12px] leading-5 text-ink-soft">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#0f9f7f]" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section ref={websiteRef} className="scroll-mt-16 bg-surface px-2 py-12 sm:px-5">
        <div className="mx-auto max-w-[1260px]">
          <div className="max-w-3xl">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-accent">
              Web workflow
            </p>
            <h2 className="mt-2 text-[26px] font-bold text-ink">{content.website.title}</h2>
            <p className="mt-2 text-[13px] leading-6 text-ink-soft">{content.website.body}</p>
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {content.website.steps.map((step, index) => {
              const Icon = WEBSITE_ICONS[index];
              return (
                <div key={step.title} className="rounded-[8px] border border-line bg-paper p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[11px] font-bold text-ink-dim">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[14px] font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-[12px] leading-5 text-ink-soft">{step.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section ref={faqRef} className="scroll-mt-16 px-2 py-12 sm:px-5">
        <div className="mx-auto grid max-w-[1260px] gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <h2 className="text-[26px] font-bold text-ink">{content.faq.title}</h2>
            <div className="mt-5 divide-y divide-line border-y border-line">
              {content.faq.items.map((item) => (
                <details key={item.question} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center gap-3 text-[13px] font-semibold text-ink">
                    <CircleHelp aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
                    {item.question}
                    <ChevronRight
                      aria-hidden="true"
                      className="ml-auto h-4 w-4 shrink-0 text-ink-dim transition-transform group-open:rotate-90"
                    />
                  </summary>
                  <p className="ml-7 mt-2 text-[12px] leading-6 text-ink-soft">{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#e8c46f] bg-[#fff8e8] p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="h-5 w-5 text-[#b16b00]" />
              <h2 className="text-[16px] font-semibold text-[#6d4700]">{content.safety.title}</h2>
            </div>
            <ul className="mt-4 space-y-3">
              {content.safety.items.map((item) => (
                <li key={item} className="flex gap-2 text-[12px] leading-6 text-[#775821]">
                  <CheckCircle2 aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-[1260px] flex-col items-center justify-between gap-3 border-t border-line px-4 py-6 sm:flex-row">
        <p className="text-[12px] text-ink-dim">CocoPi2 / cocopi2</p>
        <button
          type="button"
          onClick={onOpenStudio}
          className="inline-flex min-h-9 items-center gap-2 rounded-[7px] bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-strong"
        >
          {content.start}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function UsageGuidePage(props) {
  const { language } = useI18n();
  if (language === 'zh-hans') {
    return <DetailedUsageGuidePage {...props} />;
  }
  return <LocalizedUsageGuidePage {...props} />;
}
