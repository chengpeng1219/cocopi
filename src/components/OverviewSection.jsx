import { useI18n } from '../lib/i18n.jsx';
import HardwareViewCarousel from './HardwareViewCarousel.jsx';
import Cocopi2Workbench from './Cocopi2Workbench.jsx';

const HERO_SPECS = [
  'overview.specDisplay',
  'overview.specCamera',
  'overview.specAi',
  'overview.specConnection',
  'overview.specExpansion'
];

export default function OverviewSection({ onStart, onOpenGuide }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-full shrink-0 flex-col gap-4 pb-[0px]">
      <section
        id="overview"
        aria-label={t('overview.title')}
        className="flex min-h-[calc(100dvh-84px)] shrink-0 flex-col overflow-visible rounded-[var(--radius-box)] border border-[#dbe7fb] bg-[linear-gradient(135deg,#eef5ff_0%,#ffffff_20%,#ffffff_74%,#f7fbff_100%)] lg:overflow-hidden"
      >
        <div className="grid auto-rows-max flex-1 grid-cols-1 lg:auto-rows-auto lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center px-5 py-10 sm:px-9 lg:col-span-5 lg:px-10 lg:py-12 xl:px-12">
            <span className="inline-flex w-fit items-center rounded-full border border-[#cfe0fb] bg-white/75 px-4 py-2 text-[12px] font-medium text-[#2563eb] shadow-[0_1px_2px_rgba(37,99,235,0.04)] backdrop-blur-sm">
              {t('overview.eyebrow')}
            </span>
            <h1 className="mt-6 max-w-[680px] text-[34px] font-extrabold leading-[1.1] tracking-tight text-[#101828] sm:text-[42px] lg:text-[42px] xl:text-[48px] 2xl:text-[54px]">
              <span className="block">{t('overview.headline1')}</span>
              <span className="block">{t('overview.headline2')}</span>
            </h1>
            <p className="mt-6 max-w-[620px] text-[14px] leading-7 text-[#4b5563] sm:text-[16px] sm:leading-8">
              {t('overview.copy')}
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
                onClick={onStart}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#2563eb] px-7 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(37,99,235,0.24)] transition-colors hover:bg-[#1d4ed8] sm:text-[15px]"
              >
                {t('overview.start')}
              </button>
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#d8e3f2] bg-white/80 px-6 text-[14px] font-semibold text-[#27364b] transition-colors hover:border-[#bcd2f5] hover:bg-white hover:text-[#2563eb] sm:text-[15px]"
              >
                {t('overview.guide')}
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
      <Cocopi2Workbench />
    </div>
  );
}
