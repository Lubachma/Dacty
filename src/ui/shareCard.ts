import type { RunResult } from '@/game/runFlow';
import type { UiLanguage } from '@/i18n/types';
import { localeFor, tierLabel } from '@/i18n';
import { LANGUAGE_LABELS } from '@/texts/types';

export interface ShareCardOptions {
  result: RunResult;
  pseudo: string;
  uiLanguage: UiLanguage;
  modeLabel: string;
}

/** Builds a clean single-message text summary for clipboard sharing (Discord, Slack, etc.). */
export function formatShareSummary({ result, pseudo, uiLanguage, modeLabel }: ShareCardOptions): string {
  const { run } = result;
  const pct = uiLanguage === 'fr' ? ' %' : '%';
  const contextLine = result.unranked ? modeLabel : `${modeLabel} · ${LANGUAGE_LABELS[run.language]}`;
  const parts = [
    `⌨️ Dacty · ${pseudo}`,
    `${run.wpm.toFixed(1)} WPM · ${(run.accuracy * 100).toFixed(1)}${pct} · ${(run.durationMs / 1000).toFixed(1)} s`,
    contextLine,
  ];
  if (run.mode === 'challenger') {
    const tier = result.progress?.tier ? ` (${tierLabel(result.progress.tier, uiLanguage)})` : '';
    parts[2] += ` · ${run.points} pts${tier}`;
  }
  return parts.join('\n');
}

/** Renders a 1200×630 high-contrast PNG result card via offscreen canvas and triggers download. */
export async function downloadShareCard(opts: ShareCardOptions): Promise<boolean> {
  const { result, pseudo, uiLanguage, modeLabel } = opts;
  const { run, timeline } = result;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#0b0f14');
  bg.addColorStop(1, '#141b24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Outer card border
  ctx.strokeStyle = '#232d3a';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, 1136, 566);

  // Brand + metadata header
  ctx.fillStyle = '#8064ff';
  ctx.font = '800 44px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('Dacty', 72, 108);

  const dateStr = new Intl.DateTimeFormat(localeFor(uiLanguage), { dateStyle: 'medium' }).format(run.date);
  ctx.fillStyle = '#8b98a5';
  ctx.font = '600 24px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${pseudo} · ${dateStr}`, 1128, 102, 840);
  ctx.textAlign = 'left';

  // Mode + language badge line
  const tierSuffix =
    run.mode === 'challenger' && result.progress?.tier
      ? ` · ${tierLabel(result.progress.tier, uiLanguage).toUpperCase()}`
      : '';
  const subtitle = result.unranked
    ? modeLabel
    : `${modeLabel} · ${LANGUAGE_LABELS[run.language]}${tierSuffix}`;
  ctx.fillStyle = '#8b98a5';
  ctx.font = '600 24px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(subtitle, 72, 152, 1056);

  // Main KPI row (50px font + maxWidth 246 prevents any collision on "100.0 %" or ">=100 s")
  const pct = uiLanguage === 'fr' ? ' %' : '%';
  const kpis: { label: string; value: string; accent?: boolean }[] = [
    { label: 'WPM', value: run.wpm.toFixed(1), accent: true },
    { label: uiLanguage === 'fr' ? 'PRÉCISION' : 'ACCURACY', value: `${(run.accuracy * 100).toFixed(1)}${pct}` },
    { label: uiLanguage === 'fr' ? 'TEMPS' : 'TIME', value: `${(run.durationMs / 1000).toFixed(1)} s` },
    run.mode === 'challenger'
      ? { label: 'POINTS', value: String(run.points) }
      : { label: uiLanguage === 'fr' ? 'ERREURS' : 'ERRORS', value: String(run.errors) },
  ];

  kpis.forEach((k, i) => {
    const x = 72 + i * 268;
    ctx.fillStyle = '#8b98a5';
    ctx.font = '600 18px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(k.label, x, 232, 246);
    ctx.fillStyle = k.accent ? '#8064ff' : '#e6edf3';
    ctx.font = '800 52px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(k.value, x, 298, 246);
  });

  // WPM sparkline chart box
  const chartX = 72;
  const chartY = 365;
  const chartW = 1056;
  const chartH = 170;
  ctx.fillStyle = '#0f151d';
  ctx.fillRect(chartX, chartY, chartW, chartH);
  ctx.strokeStyle = '#232d3a';
  ctx.lineWidth = 2;
  ctx.strokeRect(chartX, chartY, chartW, chartH);

  if (timeline.length >= 2) {
    const maxWpm = Math.max(1, ...timeline);
    const step = (chartW - 40) / (timeline.length - 1);
    ctx.beginPath();
    timeline.forEach((v, idx) => {
      const px = chartX + 20 + idx * step;
      const py = chartY + chartH - 20 - (v / maxWpm) * (chartH - 44);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#8064ff';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  } else if (timeline.length === 1) {
    ctx.fillStyle = '#8064ff';
    ctx.beginPath();
    ctx.arc(chartX + chartW / 2, chartY + chartH / 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Footer
  ctx.fillStyle = '#8b98a5';
  ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('lubachma.github.io/Dacty', 72, 574);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.unranked
    ? `dacty-custom-${Math.round(run.wpm)}wpm.png`
    : `dacty-${run.language}-${Math.round(run.wpm)}wpm.png`;
  a.click();
  // Defer revocation so Safari/Firefox finish initiating the download cleanly
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
