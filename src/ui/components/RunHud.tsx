import { useEffect, useState } from 'react';
import { computeAccuracy, liveWpm } from '@/engine/stats';
import { elapsedMs } from '@/engine/typingEngine';
import { nowMs } from '@/engine/clock';
import { useT } from '@/i18n';
import type { TypingState } from '@/engine/types';

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-2 text-center backdrop-blur">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="font-type text-xl font-bold">{value}</p>
    </div>
  );
}

export function RunHud({ typing, live = true }: { typing: TypingState; live?: boolean }) {
  const t = useT();
  const [, setTick] = useState(0);
  const runningClock = live && typing.startedAt !== null && typing.finishedAt === null;
  useEffect(() => {
    if (!runningClock) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [runningClock]);
  const now = nowMs();
  const wpm = liveWpm(typing, now);
  const accuracy = computeAccuracy(typing.keystrokes, typing.errors);
  const seconds = elapsedMs(typing, now) / 1000;
  const rawProgress = (typing.cursor / typing.text.length) * 100;
  const progress = typing.finishedAt !== null ? 100 : Math.min(99, Math.floor(rawProgress));
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cell label="WPM" value={wpm.toFixed(0)} />
        <Cell label={t('run.hud.accuracy')} value={`${Math.round(accuracy * 100)}${t('unit.percent')}`} />
        <Cell label={t('run.hud.time')} value={`${seconds.toFixed(1)} s`} />
        <Cell label={t('run.hud.progress')} value={`${progress}${t('unit.percent')}`} />
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
