import type { Alarm } from '@scada/types';
import { useMemo } from 'react';

interface AlarmBannerProps {
  alarm: Alarm | null;
  flood: {
    active: boolean;
    count: number;
  };
}

const severityColors: Record<Alarm['severity'], string> = {
  CRITICAL: '#da1e28', // Industrial red
  WARNING: '#f1c21b', // Industrial yellow
  INFO: '#0f62fe', // Industrial blue
};

const severityLabels: Record<Alarm['severity'], string> = {
  CRITICAL: 'CRITICAL',
  WARNING: 'WARNING',
  INFO: 'INFO',
};

export function AlarmBanner({ alarm, flood }: AlarmBannerProps) {
  const isUnacknowledged = alarm?.state === 'ACTIVE_UNACK';

  const bannerStyle = useMemo<React.CSSProperties>(() => {
    if (!alarm) {
      return {
        backgroundColor: '#f3f4f6',
        borderBottom: '2px solid #d1d5db',
      };
    }

    const baseColor = severityColors[alarm.severity];

    return {
      backgroundColor: baseColor,
      borderBottom: '2px solid #1f2937',
      animation: isUnacknowledged ? 'blink 1s infinite' : undefined,
    };
  }, [alarm, isUnacknowledged]);

  const textStyle: React.CSSProperties = {
    color: alarm ? '#ffffff' : '#1f2937',
    fontWeight: 600,
  };

  const labelStyle: React.CSSProperties = {
    backgroundColor: alarm ? 'rgba(255,255,255,0.2)' : 'transparent',
    padding: '2px 8px',
    borderRadius: '2px',
    fontSize: '12px',
    marginRight: '12px',
    textTransform: 'uppercase',
  };

  return (
    <>
      <style jsx>{`
        @keyframes blink {
          0%, 50% {
            opacity: 1;
          }
          51%, 100% {
            opacity: 0.7;
          }
        }
      `}</style>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 1000,
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          ...bannerStyle,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
          {!alarm ? (
            <span style={textStyle}>No Active Alarms</span>
          ) : (
            <>
              <span style={{ ...textStyle, ...labelStyle }}>
                {severityLabels[alarm.severity]}
              </span>
              <span style={{ ...textStyle, marginRight: '16px' }}>
                {alarm.tag}
              </span>
              <span style={{ ...textStyle, opacity: 0.9 }}>
                {alarm.message}
              </span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {alarm && (
            <span style={{ ...textStyle, fontSize: '12px', opacity: 0.8 }}>
              {alarm.state === 'ACTIVE_UNACK' && 'UNACK'}
              {alarm.state === 'ACTIVE_ACK' && 'ACK'}
              {alarm.state === 'RETURN_TO_NORMAL' && 'RTN'}
              {' • '}
              {new Date(alarm.timestamp).toLocaleTimeString()}
            </span>
          )}

          {flood.active && (
            <span
              style={{
                backgroundColor: '#1f2937',
                color: '#f1c21b',
                padding: '4px 12px',
                borderRadius: '2px',
                fontWeight: 700,
                fontSize: '12px',
                textTransform: 'uppercase',
              }}
            >
              ⚠ ALARM FLOOD ({flood.count})
            </span>
          )}
        </div>
      </div>

      {/* Spacer to prevent content from being hidden under fixed banner */}
      <div style={{ height: '48px' }} />
    </>
  );
}
