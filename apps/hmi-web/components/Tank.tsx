import type { AlarmSeverity } from '@scada/types';

type Props = {
  id: string;
  label: string;
  level: number;
  unit?: string;
  alarmSeverity?: AlarmSeverity | null;
  width?: number;
  height?: number;
};

const ALARM_STROKE: Record<AlarmSeverity, string> = {
  INFO: '#0f62fe',
  WARNING: '#f1c21b',
  CRITICAL: '#da1e28',
};

const BODY_STROKE = '#4b5563';
const FILL_NORMAL = '#9ca3af';
const FILL_BG = '#e5e7eb';

export function Tank({ id, label, level, unit = '%', alarmSeverity = null, width = 80, height = 160 }: Props) {
  const clampedLevel = Math.max(0, Math.min(100, level));
  const innerH = height - 20;
  const fillH = (clampedLevel / 100) * innerH;
  const fillY = 10 + (innerH - fillH);

  const strokeColor = alarmSeverity ? ALARM_STROKE[alarmSeverity] : BODY_STROKE;
  const strokeWidth = alarmSeverity ? 3 : 2;

  const viewW = width;
  const viewH = height + 24;

  return (
    <svg viewBox={`0 0 ${viewW} ${viewH}`} width={width} height={viewH} role="img" aria-label={`Tank ${label}`}>
      <rect x="4" y="10" width={viewW - 8} height={innerH} rx="4" fill={FILL_BG} stroke={strokeColor} strokeWidth={strokeWidth} />
      <rect x="6" y={fillY} width={viewW - 12} height={fillH} fill={FILL_NORMAL} />
      <rect x="4" y="10" width={viewW - 8} height={innerH} rx="4" fill="none" stroke={strokeColor} strokeWidth={strokeWidth} />

      <line x1={Math.floor(viewW * 0.3)} y1={height + 2} x2={Math.floor(viewW * 0.7)} y2={height + 2} stroke={BODY_STROKE} strokeWidth="3" />

      <text x={viewW / 2} y={viewH - 2} textAnchor="middle" fontSize="9" fill="#374151" fontFamily="monospace">
        {`${id} ${clampedLevel.toFixed(1)}${unit}`}
      </text>
      <text x={viewW / 2} y="8" textAnchor="middle" fontSize="8" fill="#6b7280" fontFamily="monospace">
        {label}
      </text>
    </svg>
  );
}
