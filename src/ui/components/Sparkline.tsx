interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  /** accessible text for the chart (translated by the caller) */
  label: string;
  /** optional minimum Y-axis value (default 0; 'auto' fits the data range) */
  min?: number | 'auto';
  /** optional maximum Y-axis value (default max of data, at least 1) */
  max?: number;
  /** optional unit suffix shown in range labels and tooltips */
  unit?: string;
  /** optional per-point x-axis labels for hover tooltips */
  pointLabels?: string[];
  /** show min/max caption beneath the chart */
  showRange?: boolean;
}

export function Sparkline({
  data,
  width = 280,
  height = 48,
  label,
  min = 0,
  max: maxProp,
  unit = '',
  pointLabels,
  showRange = false,
}: SparklineProps) {
  if (data.length === 0) return null;
  const dataMin = Math.min(...data);
  const dataMax = Math.max(...data);
  const lo = min === 'auto' ? Math.max(0, Math.floor(dataMin - 2)) : min;
  const hi = maxProp ?? Math.max(lo + 1, dataMax);
  const span = Math.max(1, hi - lo);
  const yFor = (v: number) => Math.round(height - ((v - lo) / span) * (height - 4) - 2);

  if (data.length === 1) {
    const cx = Math.round(width / 2);
    const cy = yFor(data[0]);
    const tip = pointLabels?.[0]
      ? `${pointLabels[0]}: ${data[0].toFixed(1)}${unit}`
      : `${data[0].toFixed(1)}${unit}`;
    return (
      <div>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-auto w-full overflow-visible">
          <circle cx={cx} cy={cy} r="4" fill="var(--accent)">
            <title>{tip}</title>
          </circle>
        </svg>
        {showRange && (
          <div className="mt-1 flex justify-between font-type text-xs text-muted">
            <span>{pointLabels?.[0] ?? ''}</span>
            <span>{Math.round(data[0])}{unit}</span>
          </div>
        )}
      </div>
    );
  }

  const step = width / (data.length - 1);
  const coords = data.map((v, i) => ({ x: Math.round(i * step), y: yFor(v), v }));
  const points = coords.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-auto w-full overflow-visible">
        <polyline
          points={points}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pointLabels && coords.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="3" fill="var(--accent)" className="opacity-0 transition-opacity hover:opacity-100">
            <title>{`${pointLabels[i]}: ${p.v.toFixed(1)}${unit}`}</title>
          </circle>
        ))}
      </svg>
      {showRange && (
        <div className="mt-1 flex justify-between font-type text-xs text-muted">
          <span>min {Math.round(dataMin)}{unit}</span>
          <span>max {Math.round(dataMax)}{unit}</span>
        </div>
      )}
    </div>
  );
}
