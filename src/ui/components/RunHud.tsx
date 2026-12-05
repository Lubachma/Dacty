import { useEffect, useState } from 'react';
import { computeAccuracy, correctCharCount, liveWpm } from '@/engine/stats';
import { elapsedMs } from '@/engine/typingEngine';
import { ghostDeltaMs } from '@/engine/ghost';
import { nowMs } from '@/engine/clock';
import { useT } from '@/i18n';
import type { TypingState } from '@/engine/types';

function Cell({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'err' }) {
  const toneClass = tone === 'ok' ? 'text-ok' : tone === 'err' ? 'text-err' : '';
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-2 text-center backdrop-blur">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={`font-type text-xl font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}

interface RunHudProps {
  typing: TypingState;
  live?: boolean;
  timeLimitSec?: number;
  ghostSplits?: readonly number[] | null;
  dimmed?: boolean;
}

export function RunHud({
  typing,
  live = true,
  timeLimitSec,
  ghostSplits = null,
  dimmed = false,
}: RunHudProps) {
  const t = useT();
  const [, setTick] = useState(0);
  const runningClock = live && typing.startedAt !== null && typing.finishedAt === null;
  useEffect(() => {
    if (!runningClock) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [runningClock]);

  const now = nowMs();
  const elapsed = elapsedMs(typing, now);
  const wpm = liveWpm(typing, now);
  const accuracy = computeAccuracy(typing.keystrokes, typing.errors);
  const seconds = timeLimitSec
    ? Math.max(0, timeLimitSec - elapsed / 1000)
    : elapsed / 1000;

  const progress = timeLimitSec
    ? Math.min(100, Math.floor((elapsed / (timeLimitSec * 1000)) * 100))
    : typing.finishedAt !== null
      ? 100
      : Math.min(99, Math.floor((typing.cursor / typing.text.length) * 100));

  const correctCount = correctCharCount(typing);
  const lastCorrectTime =
    typing.cursor > 0 && typing.statuses[typing.cursor - 1] === 'correct'
      ? typing.charTimes[typing.cursor - 1]
      : null;
  const deltaMs = ghostSplits
    ? ghostDeltaMs(ghostSplits, correctCount, elapsed, lastCorrectTime)
    : null;
  const deltaText =
    deltaMs === null
      ? '—'
      : Math.abs(deltaMs) < 50
        ? '0.0 s'
        : `${deltaMs < 0 ? '-' : '+'}${(Math.abs(deltaMs) / 1000).toFixed(1)} s`;
  const deltaTone: 'ok' | 'err' | undefined =
    deltaMs === null || Math.abs(deltaMs) < 50 ? undefined : deltaMs < 0 ? 'ok' : 'err';

  return (
    <div
      className={`flex flex-col gap-2 transition-opacity duration-300 ${
        dimmed ? 'opacity-25 hover:opacity-100 focus-within:opacity-100' : ''
      }`}
    >
      <div className={`grid grid-cols-2 gap-3 ${ghostSplits ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
        <Cell label="WPM" value={wpm.toFixed(0)} />
        <Cell label={t('run.hud.accuracy')} value={`${Math.round(accuracy * 100)}${t('unit.percent')}`} />
        <Cell
          label={timeLimitSec ? t('run.hud.remaining') : t('run.hud.time')}
          value={`${seconds.toFixed(1)} s`}
        />
        <Cell label={t('run.hud.progress')} value={`${progress}${t('unit.percent')}`} />
        {ghostSplits && (
          <Cell label={t('run.hud.pbDelta')} value={deltaText} tone={deltaTone} />
        )}
      </div>
      <div
        role="progressbar"
        aria-label={t('run.hud.progress')}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-accent transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
