'use client';

import { C } from '@/lib/theme';

// Minimal inline line-chart primitive — no chart library, just SVG. Two
// series (e.g. planned vs actual burn) drawn as polylines against a shared
// 0..max scale so they stay visually comparable at a glance.
export function Sparkline({ actual = [], planned = [], width = 100, height = 36, actualColor, plannedColor }) {
  const n = Math.max(actual.length, planned.length, 2);
  const max = Math.max(1, ...actual, ...planned);

  const toPoints = (arr) => {
    if (arr.length < 2) return '';
    return arr
      .map((v, i) => {
        const x = (i / (n - 1)) * width;
        const y = height - (v / max) * height;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', overflow: 'visible' }}>
      {planned.length > 1 && (
        <polyline points={toPoints(planned)} fill="none" stroke={plannedColor || C.faint} strokeWidth={1.5} strokeDasharray="3,3" />
      )}
      {actual.length > 1 && (
        <polyline points={toPoints(actual)} fill="none" stroke={actualColor || C.blue} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}
