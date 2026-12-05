import { useEffect, useRef } from 'react';
import { useRunStore } from '@/state/runStore';

/**
 * Pauses the run when leaving the page: the clock doesn't run during
 * navigation (the paused time is excluded via pausedMs). pause() is a no-op if
 * the run isn't in progress or belongs to another page.
 */
export function usePauseRunOnUnmount(active = true): void {
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(
    () => () => {
      if (activeRef.current) useRunStore.getState().pause();
    },
    [],
  );
}
