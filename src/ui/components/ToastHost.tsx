import { AnimatePresence, motion } from 'framer-motion';
import { useToasts } from '@/state/toastStore';
import { useT } from '@/i18n';

export function ToastHost() {
  const t = useT();
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 60 }}
            className="pointer-events-auto relative rounded-xl border border-line bg-surface p-4 pr-9 text-left shadow-lg backdrop-blur"
          >
            <button
              type="button"
              aria-label={t('toast.close')}
              onClick={() => dismiss(toast.id)}
              className="absolute top-2.5 right-2.5 rounded-md px-1.5 py-0.5 text-xs text-muted transition-colors hover:text-text"
            >
              ×
            </button>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">
              {toast.kind === 'achievement' ? t('toast.achievement') : t('toast.info')}
            </p>
            <p className="font-bold">{toast.title}</p>
            {toast.description && <p className="text-sm text-muted">{toast.description}</p>}
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  dismiss(toast.id);
                }}
                className="mt-2 rounded-lg bg-accent-strong px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
