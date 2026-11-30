import { useI18n } from '../lib/i18n.jsx';

export default function Cocopi2Workbench() {
  const { language, t } = useI18n();
  const title = t('overview.workbenchTitle');
  const src = `/cocopi2-sim.html?lang=${encodeURIComponent(language)}&v=20261128-2`;

  return (
    <section
      aria-labelledby="cocopi2-workbench-title"
      className="shrink-0 overflow-hidden rounded-[var(--radius-box)] border border-accent-line bg-surface shadow-[0_2px_12px_rgba(37,71,135,0.06)]"
    >
      <h2 id="cocopi2-workbench-title" className="sr-only">
        {title}
      </h2>
      <iframe
        src={src}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="block h-[820px] w-full border-0 bg-paper sm:h-[800px] xl:h-[860px]"
      />
    </section>
  );
}
