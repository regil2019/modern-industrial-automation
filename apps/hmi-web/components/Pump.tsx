import type { AlarmSeverity } from '@scada/types';

type Props = {
  id: string;
  label: string;
  running: boolean;
  alarmSeverity?: AlarmSeverity | null;
};

const ALARM_STROKE: Record<AlarmSeverity, string> = {
  INFO: '#0f62fe',
  WARNING: '#f1c21b',
  CRITICAL: '#da1e28',
};

const BODY_STROKE = '#4b5563';

export function Pump({ id, label, running, alarmSeverity = null }: Props) {
  const strokeColor = alarmSeverity ? ALARM_STROKE[alarmSeverity] : BODY_STROKE;
  const strokeWidth = alarmSeverity ? 2.5 : 1.5;
  const bodyFill = running ? '#9ca3af' : '#d1d5db';

  return (
    <svg viewBox="0 0 56 64" width={56} height={64} role="img" aria-label={`Pump ${label} ${running ? 'running' : 'stopped'}`}>
      <circle cx="28" cy="26" r="20" fill={bodyFill} stroke={strokeColor} strokeWidth={strokeWidth} />

      <polygon
        points="22,18 36,26 22,34"
        fill={running ? '#4b5563' : '#9ca3af'}
      />

      <text x="28" y="52" textAnchor="middle" fontSize="8" fill="#6b7280" fontFamily="monospace">
        {id}
      </text>
      <text x="28" y="62" textAnchor="middle" fontSize="7" fill="#9ca3af" fontFamily="monospace">
        {running ? 'RUN' : 'STOP'}
      </text>
    </svg>
  );
}
