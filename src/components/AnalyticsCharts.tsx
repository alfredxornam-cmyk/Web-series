import { useState } from 'react';

export interface TimeseriesPoint {
  id: number;
  timestamp: string;
  label: string;
  durationMinutes: number;
  satisfactionScore: number;
  responseLatencyMs: number;
  category: string;
}

interface InteractiveTrendChartProps {
  data: TimeseriesPoint[];
  metric: 'durationMinutes' | 'responseLatencyMs' | 'satisfactionScore';
  height?: number;
}

export function InteractiveTrendChart({
  data,
  metric,
  height = 240,
}: InteractiveTrendChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-600">
        No companion activity recorded for this time window yet.
      </div>
    );
  }

  const width = 680;
  const padX = 44;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const values = data.map((d) => d[metric]);
  const rawMax = Math.max(...values, 1);
  const rawMin = metric === 'satisfactionScore' ? 1 : 0;
  const span = Math.max(rawMax - rawMin, 1);

  const coords = data.map((item, idx) => {
    const x =
      data.length === 1
        ? padX + innerW / 2
        : padX + (idx / (data.length - 1)) * innerW;
    const norm = (item[metric] - rawMin) / span;
    const y = padY + innerH - norm * innerH;
    return { x, y, item };
  });

  const linePath = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padY + innerH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  const selected =
    activeIndex !== null && coords[activeIndex]
      ? coords[activeIndex]
      : coords[coords.length - 1];

  const unitLabel =
    metric === 'durationMinutes'
      ? 'min'
      : metric === 'responseLatencyMs'
        ? 'ms'
        : '/ 5';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-sm">
        <div className="flex items-center gap-2 text-slate-700">
          <span className="font-medium text-slate-900">
            {selected.item.category}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-xs text-slate-500">
            {selected.item.label}
          </span>
        </div>
        <div className="font-mono text-sm font-semibold text-teal-800 tabular-nums">
          {selected.item[metric]} {unitLabel}
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Real-time companion analytics line chart"
        >
          <defs>
            <linearGradient id="kithAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F766E" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((tick) => {
            const y = padY + innerH - tick * innerH;
            const val = Math.round(rawMin + tick * span);
            return (
              <g key={tick}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[11px]"
                >
                  {val}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#kithAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {coords.map((pt, idx) => {
            const isSelected = selected.item.id === pt.item.id;
            return (
              <g key={pt.item.id}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 6 : 3.5}
                  fill={isSelected ? '#0F766E' : '#FFFFFF'}
                  stroke="#0F766E"
                  strokeWidth="2"
                  className="cursor-pointer transition-all"
                  tabIndex={0}
                  role="button"
                  aria-label={`${pt.item.category} at ${pt.item.label}: ${pt.item[metric]} ${unitLabel}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onFocus={() => setActiveIndex(idx)}
                  onClick={() => setActiveIndex(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function BreakdownBars({
  items,
  total,
}: {
  items: Array<{ name: string; count: number }>;
  total: number;
}) {
  const safeTotal = Math.max(total, 1);

  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No categorized entries available yet.
      </p>
    );
  }

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const pct = Math.round((item.count / safeTotal) * 100);
        return (
          <div key={item.name} className="space-y-1.5">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="font-medium text-slate-800">{item.name}</span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {item.count} · {pct}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-teal-700 transition-all duration-300"
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
