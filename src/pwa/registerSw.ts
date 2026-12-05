import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { translate } from '@/i18n/translate';

/**
 * Registers the offline Service Worker in production and surfaces an interactive
 * update toast whenever a new version finishes installing in the background.
 * Never forces skipWaiting() automatically so active tabs keep their matching chunks.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  let prompted = false;
  let userRequestedReload = false;

  const promptUpdate = (worker: ServiceWorker) => {
    if (prompted) return;
    prompted = true;
    const lang = useSettings.getState().profile.uiLanguage;
    useToasts.getState().push({
      title: translate(lang, 'toast.updateTitle'),
      description: translate(lang, 'toast.updateDesc'),
      kind: 'info',
      persistent: true,
      action: {
        label: translate(lang, 'toast.updateAction'),
        onClick: () => {
          userRequestedReload = true;
          worker.postMessage({ type: 'SKIP_WAITING' });
        },
      },
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userRequestedReload) {
      window.location.reload();
    }
  });

  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          promptUpdate(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              promptUpdate(installing);
            }
          });
        });
      })
      .catch(() => {
        // SW registration failure (e.g. private browsing / unsupported context): harmless
      });
  });
}
