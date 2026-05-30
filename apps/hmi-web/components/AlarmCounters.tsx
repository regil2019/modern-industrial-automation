interface AlarmCountersProps {
  counts: {
    critical: number;
    warning: number;
    info: number;
    unacked: number;
  };
}

const counterBaseStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 16px',
  borderRadius: '2px',
  fontSize: '14px',
  fontWeight: 600,
  fontFamily: 'Segoe UI, Arial, sans-serif',
};

export function AlarmCounters({ counts }: AlarmCountersProps) {
  const hasCritical = counts.critical > 0;
  const hasWarning = counts.warning > 0;
  const hasInfo = counts.info > 0;
  const hasUnacked = counts.unacked > 0;

  return (
    <div
      style={{
        display: 'flex',
        gap: '12px',
        flexWrap: 'wrap',
      }}
    >
      {/* Critical Counter */}
      <div
        style={{
          ...counterBaseStyle,
          backgroundColor: hasCritical ? '#da1e28' : '#e5e7eb',
          color: hasCritical ? '#ffffff' : '#6b7280',
        }}
        title="Critical Alarms"
      >
        <span>🔴</span>
        <span>CRIT</span>
        <span
          style={{
            backgroundColor: hasCritical ? 'rgba(255,255,255,0.3)' : '#d1d5db',
            padding: '2px 8px',
            borderRadius: '2px',
            minWidth: '24px',
            textAlign: 'center',
          }}
        >
          {counts.critical}
        </span>
      </div>

      {/* Warning Counter */}
      <div
        style={{
          ...counterBaseStyle,
          backgroundColor: hasWarning ? '#f1c21b' : '#e5e7eb',
          color: hasWarning ? '#1f2937' : '#6b7280',
        }}
        title="Warning Alarms"
      >
        <span>🟡</span>
        <span>WARN</span>
        <span
          style={{
            backgroundColor: hasWarning ? 'rgba(0,0,0,0.2)' : '#d1d5db',
            padding: '2px 8px',
            borderRadius: '2px',
            minWidth: '24px',
            textAlign: 'center',
          }}
        >
          {counts.warning}
        </span>
      </div>

      {/* Info Counter */}
      <div
        style={{
          ...counterBaseStyle,
          backgroundColor: hasInfo ? '#0f62fe' : '#e5e7eb',
          color: hasInfo ? '#ffffff' : '#6b7280',
        }}
        title="Info Alarms"
      >
        <span>🔵</span>
        <span>INFO</span>
        <span
          style={{
            backgroundColor: hasInfo ? 'rgba(255,255,255,0.3)' : '#d1d5db',
            padding: '2px 8px',
            borderRadius: '2px',
            minWidth: '24px',
            textAlign: 'center',
          }}
        >
          {counts.info}
        </span>
      </div>

      {/* Unacked Counter */}
      <div
        style={{
          ...counterBaseStyle,
          backgroundColor: hasUnacked ? '#ffffff' : '#e5e7eb',
          color: hasUnacked ? '#da1e28' : '#6b7280',
          border: hasUnacked ? '2px solid #da1e28' : '2px solid transparent',
        }}
        title="Unacknowledged Alarms"
      >
        <span>⚪</span>
        <span>UNACK</span>
        <span
          style={{
            backgroundColor: hasUnacked ? '#da1e28' : '#d1d5db',
            color: hasUnacked ? '#ffffff' : '#6b7280',
            padding: '2px 8px',
            borderRadius: '2px',
            minWidth: '24px',
            textAlign: 'center',
          }}
        >
          {counts.unacked}
        </span>
      </div>
    </div>
  );
}
