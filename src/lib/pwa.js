export function registerServiceWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener(
    'load',
    () => {
      const swUrl = `${import.meta.env.BASE_URL}sw.js`;
      const scope = import.meta.env.BASE_URL || '/';
      navigator.serviceWorker
        .register(swUrl, { scope })
        .then((registration) => {
          if (registration.waiting) {
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        })
        .catch((error) => {
          console.warn('[pwa] service worker registration failed', error);
        });
    },
    { once: true }
  );
}
