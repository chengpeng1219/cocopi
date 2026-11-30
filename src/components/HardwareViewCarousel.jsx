import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { getHardwareLabels } from '../data/hardwarePartsI18n.js';
import { useI18n } from '../lib/i18n.jsx';

const VIEWS = [
  {
    key: 'front',
    src: '/hardware-views/front-display.jpg'
  },
  {
    key: 'back',
    src: '/hardware-views/rear-camera.jpg'
  },
  {
    key: 'left',
    src: '/hardware-views/motor-ports.jpg'
  },
  {
    key: 'right',
    src: '/hardware-views/right-interfaces.jpg'
  }
];

export default function HardwareViewCarousel({ variant = 'default' }) {
  const { language, t } = useI18n();
  const hero = variant === 'hero';
  const labels = getHardwareLabels(language);
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (userPaused || hovered) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setActiveIndex((current) => (current + 1) % VIEWS.length);
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [activeIndex, hovered, userPaused]);

  const move = (direction) =>
    setActiveIndex(
      (current) => (current + direction + VIEWS.length) % VIEWS.length
    );

  const togglePaused = () => {
    if (userPaused) {
      setUserPaused(false);
      setHovered(false);
      return;
    }
    setUserPaused(true);
  };

  const activeView = VIEWS[activeIndex];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('overview.viewerAria')}
      className={`flex h-full min-h-[360px] flex-col overflow-hidden ${
        hero
          ? 'rounded-none border-0 bg-transparent shadow-none'
          : 'rounded-[var(--radius-box)] border border-accent-line bg-white shadow-[0_2px_12px_rgba(37,71,135,0.06)]'
      }`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
      }}
    >
      <div
        className={`relative min-h-[280px] flex-1 overflow-hidden ${
          hero ? 'bg-transparent' : 'bg-white'
        }`}
      >
        {VIEWS.map((view, index) => (
          <img
            key={view.key}
            src={view.src}
            alt={labels.views[view.key]}
            width="1280"
            height="854"
            loading={index === 0 ? 'eager' : 'lazy'}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            decoding="async"
            draggable="false"
            className={`absolute inset-0 h-full w-full select-none object-contain transition-[opacity,transform] duration-500 ease-out ${
              hero ? 'p-0' : 'p-2 sm:p-4'
            } ${
              index === activeIndex
                ? 'scale-100 opacity-100'
                : 'scale-[0.985] opacity-0'
            }`}
          />
        ))}
        {!hero && (
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
            <span className="rounded-[7px] border border-accent-line bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-accent shadow-sm backdrop-blur-sm">
              {labels.views[activeView.key]}
            </span>
            <span className="rounded-[7px] border border-line bg-white/90 px-2 py-1 font-mono text-[10px] font-semibold text-ink-dim shadow-sm backdrop-blur-sm">
              {activeIndex + 1} / {VIEWS.length}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => move(-1)}
          aria-label={t('overview.previousView')}
          className={`absolute left-3 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white/90 text-ink-soft shadow-[0_2px_8px_rgba(37,71,135,0.14)] backdrop-blur-sm transition-colors hover:border-accent-line hover:text-accent ${
            hero ? 'h-10 w-10' : 'h-9 w-9'
          }`}
        >
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => move(1)}
          aria-label={t('overview.nextView')}
          className={`absolute right-3 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white/90 text-ink-soft shadow-[0_2px_8px_rgba(37,71,135,0.14)] backdrop-blur-sm transition-colors hover:border-accent-line hover:text-accent ${
            hero ? 'h-10 w-10' : 'h-9 w-9'
          }`}
        >
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={togglePaused}
          aria-label={userPaused ? t('overview.resumeCarousel') : t('overview.pauseCarousel')}
          aria-pressed={userPaused}
          title={userPaused ? t('overview.resumeCarousel') : t('overview.pauseCarousel')}
          className={`absolute right-3 top-3 flex items-center justify-center border border-line bg-white/90 text-ink-soft shadow-sm backdrop-blur-sm transition-colors hover:border-accent-line hover:text-accent ${
            hero
              ? 'h-8 w-8 rounded-full'
              : 'h-8 w-8 rounded-[7px]'
          }`}
        >
          {userPaused ? (
            <Play aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Pause aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
          )}
        </button>
        <span className="sr-only" aria-live="polite">
          {labels.views[activeView.key]}
        </span>
      </div>
      {hero ? (
        <div className="flex shrink-0 items-center justify-center gap-2 py-2">
          {VIEWS.map((view, index) => (
            <button
              key={view.key}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={labels.views[view.key]}
              aria-pressed={index === activeIndex}
              className={`h-2.5 rounded-full transition-all ${
                index === activeIndex
                  ? 'w-7 bg-accent'
                  : 'w-2.5 bg-[#c5d3e5] hover:bg-[#93a9c7]'
              }`}
            />
          ))}
        </div>
      ) : (
        <div className="grid shrink-0 grid-cols-2 gap-1 border-t border-accent-line bg-accent-soft/70 p-1.5 sm:grid-cols-4">
          {VIEWS.map((view, index) => (
            <button
              key={view.key}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-pressed={index === activeIndex}
              className={`flex min-h-9 items-center justify-center rounded-[6px] px-2 text-[11px] font-semibold transition-colors sm:text-[12px] ${
                index === activeIndex
                  ? 'bg-white text-accent shadow-[0_1px_4px_rgba(37,71,135,0.12)]'
                  : 'text-ink-soft hover:bg-white/70 hover:text-ink'
              }`}
            >
              {labels.views[view.key]}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
