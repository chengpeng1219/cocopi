import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';

const HardwareViewer = lazy(() => import('./HardwareViewer.jsx'));

function HardwarePoster({ onLoad }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onLoad}
      title={t('overview.loadModel')}
      aria-label={t('overview.loadModel')}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-[var(--radius-box)] border border-accent-line bg-[#eef5ff]"
    >
      <img
        src="/cocopi2-hardware-poster.png"
        alt=""
        className="h-full w-full object-cover"
      />
      <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-[7px] border border-white/80 bg-white/90 text-accent shadow-sm">
        <Box aria-hidden="true" className="h-4 w-4" />
      </span>
    </button>
  );
}

export default function DeferredHardwareViewer({
  targetCamPos,
  zoomTrigger,
  resetTrigger,
  ...props
}) {
  const [ready, setReady] = useState(false);
  const initialTargetRef = useRef(targetCamPos);

  useEffect(() => {
    if (
      zoomTrigger ||
      resetTrigger > 0 ||
      targetCamPos !== initialTargetRef.current
    ) {
      setReady(true);
    }
  }, [resetTrigger, targetCamPos, zoomTrigger]);

  if (!ready) {
    return <HardwarePoster onLoad={() => setReady(true)} />;
  }

  return (
    <Suspense fallback={<HardwarePoster onLoad={() => {}} />}>
      <HardwareViewer
        {...props}
        targetCamPos={targetCamPos}
        zoomTrigger={zoomTrigger}
        resetTrigger={resetTrigger}
      />
    </Suspense>
  );
}
