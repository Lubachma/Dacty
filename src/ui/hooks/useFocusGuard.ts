import { useEffect, useRef } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { nowMs } from '@/engine/clock';

/** Pauses on window blur; invalidates the run if focus doesn't return within `focusTimeoutSec`. */
export function useFocusGuard(active = true): void {
  const status = useRunStore((s) => s.status);
  const timeoutSec = useSettings((s) => s.profile.focusTimeoutSec);
  // The timer and blur start time live in refs: the effect re-runs on status changes
  // (running → paused on blur) and must distinguish real window blur from in-app route pauses.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active || status !== 'paused') {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (status !== 'paused') {
        blurStartedAtRef.current = null;
      }
    }
    if (!active || (status !== 'running' && status !== 'paused')) return;
    const { pause, resume, invalidate } = useRunStore.getState();
    const onBlur = () => {
      const current = useRunStore.getState();
      if (current.status !== 'running' || current.typing?.startedAt === null) return;
      blurStartedAtRef.current = nowMs();
      pause();
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(invalidate, timeoutSec * 1000);
    };
    const onFocus = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      const blurredAt = blurStartedAtRef.current;
      blurStartedAtRef.current = null;
      // Only window-blur pauses count toward focus-loss invalidation (never in-app route pauses).
      if (blurredAt === null) return;
      // timers are throttled when the tab is hidden: decide via monotonic clock.
      if (nowMs() - blurredAt > timeoutSec * 1000) invalidate();
      else resume();
    };
    // mobile: lock/app-switch emits visibilitychange without a reliable blur
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onBlur();
      else onFocus();
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active, status, timeoutSec]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );
}
