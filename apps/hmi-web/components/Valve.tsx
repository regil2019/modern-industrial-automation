import type { AlarmSeverity } from '@scada/types';

type Props = {
  id: string;
  label: string;
  open: boolean;
  alarmSeverity?: AlarmSeverity | null;
};

const ALARM_STROKE: Record<AlarmSeverity, string> = {
  INFO: '#0f62fe',
  WARNING: '#f1c21b',
  CRITICAL: '#da1e28',
};

const BODY_STROKE = '#4b5563';

export function Valve({ id, label, open, alarmSeverity = null }: Props) {
  const strokeColor = alarmSeverity ? ALARM_STROKE[alarmSeverity] : BODY_STROKE;
  const strokeWidth = alarmSeverity ? 2.5 : 1.5;
  const fill = open ? '#e5e7eb' : '#6b7280';

  return (
    <svg viewBox="0 0 48 56" width={48} height={56} role="img" aria-label={`Valve ${label} ${open ? 'open' : 'closed'}`}>
      <polygon
        points="24,6 42,22 24,38 6,22"
        fill={fill}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />

      <line x1="0" y1="22" x2="6" y2="22" stroke={BODY_STROKE} strokeWidth="2" />
      <line x1="42" y1="22" x2="48" y2="22" stroke={BODY_STROKE} strokeWidth="2" />

      {!open && (
        <line x1="14" y1="14" x2="34" y2="30" stroke={BODY_STROKE} strokeWidth="1.5" />
      )}

      <text x="24" y="50" textAnchor="middle" fontSize="8" fill="#6b7280" fontFamily="monospace">
        {id}
      </text>
      <text x="24" y="58" textAnchor="middle" fontSize="7" fill="#9ca3af" fontFamily="monospace">
        {open ? 'OPEN' : 'CLOSED'}
      </text>
    </svg>
  );
}
