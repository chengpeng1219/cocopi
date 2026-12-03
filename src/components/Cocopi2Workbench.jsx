import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n.jsx';

export default function Cocopi2Workbench() {
  const { language, t } = useI18n();
  const title = t('overview.workbenchTitle');
  const containerRef = useRef(null);
  const iframeRef = useRef(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [active, setActive] = useState(false);
  const src = `${import.meta.env.BASE_URL}cocopi2-sim.html?lang=${encodeURIComponent(
    language
  )}&v=20261202-4`;

  const sendVisibility = (visible) => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'cocopi2-sim-visibility',
        visible
      },
      window.location.origin
    );
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      setActive(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setActive(visible);
        if (visible) setShouldLoad(true);
      },
      {
        rootMargin: '240px 0px',
        threshold: 0.01
      }
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sendCurrentVisibility = () => {
      sendVisibility(active && document.visibilityState !== 'hidden');
    };
    sendCurrentVisibility();
    document.addEventListener('visibilitychange', sendCurrentVisibility);
    return () =>
      document.removeEventListener('visibilitychange', sendCurrentVisibility);
  }, [active]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'cocopi2-sim-ready') return;
      sendVisibility(active && document.visibilityState !== 'hidden');
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [active]);

  useEffect(
    () => () => {
      sendVisibility(false);
    },
    []
  );

  return (
    <section
      ref={containerRef}
      aria-labelledby="cocopi2-workbench-title"
      className="shrink-0 overflow-hidden rounded-[var(--radius-box)] border border-accent-line bg-surface shadow-[0_2px_12px_rgba(37,71,135,0.06)]"
    >
      <h2 id="cocopi2-workbench-title" className="sr-only">
        {title}
      </h2>
      {shouldLoad ? (
        <iframe
          ref={iframeRef}
          src={src}
          title={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() =>
            sendVisibility(active && document.visibilityState !== 'hidden')
          }
          className="block h-[820px] w-full border-0 bg-paper sm:h-[800px] xl:h-[860px]"
        />
      ) : (
        <div className="flex h-[820px] w-full items-center justify-center bg-surface-sunken text-[13px] text-ink-dim sm:h-[800px] xl:h-[860px]">
          {t('overview.loading')}
        </div>
      )}
    </section>
  );
}
