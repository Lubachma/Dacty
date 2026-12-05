import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { KEY_STAT_MIN_SAMPLES, rankWeakKeys, type KeyStat } from '@/engine/keyStats';
import { KEYBOARD_LAYOUTS, type KeyboardLayout } from '@/db/types';
import { useT } from '@/i18n';

const LAYOUTS: Record<KeyboardLayout, string[][]> = {
  azerty: [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm'],
    ['w', 'x', 'c', 'v', 'b', 'n', ',', ';', ':', '!'],
  ],
  qwerty: [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  ],
  // Swiss QWERTZ (CH-FR): includes direct accent keys (è, é, à) and apostrophe
  qwertz: [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'"],
    ['q', 'w', 'e', 'r', 't', 'z', 'u', 'i', 'o', 'p', 'è'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'é', 'à'],
    ['y', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
  ],
};

type HeatLevel = 'none' | 'ok' | 'warn' | 'err';

function heatLevel(stat: KeyStat | undefined): HeatLevel {
  if (!stat) return 'none';
  const total = stat.hits + stat.misses;
  if (total < KEY_STAT_MIN_SAMPLES) return 'none';
  const errRate = stat.misses / total;
  if (errRate >= 0.12) return 'err';
  if (errRate >= 0.05) return 'warn';
  return 'ok';
}

function heatStyle(level: HeatLevel): CSSProperties | undefined {
  if (level === 'none') return undefined;
  return {
    backgroundColor: `var(--heat-${level}-bg)`,
    color: `var(--heat-${level}-fg)`,
    borderColor: `var(--heat-${level}-border)`,
  };
}

interface KeyboardHeatmapProps {
  stats: KeyStat[];
  layout: KeyboardLayout;
  onLayoutChange: (layout: KeyboardLayout) => void;
}

export function KeyboardHeatmap({ stats, layout, onLayoutChange }: KeyboardHeatmapProps) {
  const t = useT();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const byKey = new Map(stats.map((s) => [s.key, s]));
  const weak = rankWeakKeys(stats, 8);
  const rows = LAYOUTS[layout];

  const selectedStat = selectedKey ? byKey.get(selectedKey) : undefined;
  const selectedTotal = selectedStat ? selectedStat.hits + selectedStat.misses : 0;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {t('stats.heatmapTitle')}
        </h2>
        <div role="group" aria-label={t('settings.keyboardLayout')} className="flex flex-wrap gap-1.5">
          {KEYBOARD_LAYOUTS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={layout === l}
              onClick={() => onLayoutChange(l)}
              className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold uppercase transition-colors ${
                layout === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {stats.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{t('stats.heatmapEmpty')}</p>
      ) : (
        <>
          {/* w-max + mx-auto inside overflow-x-auto prevents leftmost keys from clipping on mobile */}
          <div className="overflow-x-auto py-1">
            <div className="mx-auto flex w-max flex-col gap-1.5">
              {rows.map((row, rowIdx) => (
                <div
                  key={rowIdx}
                  className="flex gap-1.5"
                  style={{ paddingLeft: `${rowIdx * 8}px` }}
                >
                  {row.map((k) => {
                    const s = byKey.get(k);
                    const total = s ? s.hits + s.misses : 0;
                    const errPct = total > 0 ? Math.round((s!.misses / total) * 100) : 0;
                    const avgMs = s && s.timed > 0 ? Math.round(s.totalMs / s.timed) : null;
                    const level = heatLevel(s);
                    const detail = s
                      ? `${t('stats.heatmapKeyDetail', { key: k.toUpperCase(), errRate: errPct, misses: s.misses, total })}${avgMs !== null ? ` · ${avgMs} ms` : ''}`
                      : k.toUpperCase();
                    return (
                      <button
                        key={k}
                        type="button"
                        title={detail}
                        aria-label={detail}
                        aria-pressed={selectedKey === k}
                        data-key={k}
                        onClick={() => setSelectedKey((prev) => (prev === k ? null : k))}
                        style={heatStyle(level)}
                        className={`flex h-10 w-9 flex-col items-center justify-center rounded-lg border font-type text-sm uppercase sm:w-11 ${
                          level === 'none' ? 'border-line bg-bg text-muted' : 'font-bold'
                        }`}
                      >
                        <span>{k}</span>
                        {total >= KEY_STAT_MIN_SAMPLES && (
                          <span className="text-[10px] leading-none">{errPct}%</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {selectedKey && selectedStat && selectedTotal > 0 && (
            <p role="status" className="text-center font-type text-xs text-muted">
              {t('stats.heatmapKeyDetail', {
                key: selectedKey.toUpperCase(),
                errRate: Math.round((selectedStat.misses / selectedTotal) * 100),
                misses: selectedStat.misses,
                total: selectedTotal,
              })}
              {selectedStat.timed > 0 ? ` · ${Math.round(selectedStat.totalMs / selectedStat.timed)} ms` : ''}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border"
                style={heatStyle('ok')}
              />
              {t('stats.heatmapLegendGood')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border"
                style={heatStyle('warn')}
              />
              {t('stats.heatmapLegendWarn')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border"
                style={heatStyle('err')}
              />
              {t('stats.heatmapLegendWeak')}
            </span>
          </div>

          {weak.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-muted">{t('stats.weakKeysTop')}</span>
                {weak.map((w) => (
                  <span
                    key={w.key}
                    style={heatStyle('err')}
                    className="rounded-md border px-2 py-0.5 font-type text-xs font-bold"
                  >
                    {w.key} ({Math.round(w.errorRate * 100)}{t('unit.percent')})
                  </span>
                ))}
              </div>
              <Link
                to="/play?mode=weak"
                className="rounded-lg bg-accent-strong px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                {t('stats.practiceWeak')}
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
