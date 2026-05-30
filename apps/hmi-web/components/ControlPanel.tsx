import { useState } from 'react';

interface ControlPanelProps {
  pumpState: 'STOP' | 'STARTING' | 'RUN' | 'STOPPING';
  valveInState: 'CLSD' | 'OPENING' | 'OPEN' | 'CLOSING';
  valveOutState: 'CLSD' | 'OPENING' | 'OPEN' | 'CLOSING';
  tankLevel: number;
  onCommand: (device: string, action: string) => Promise<void>;
}

export function ControlPanel({
  pumpState,
  valveInState,
  valveOutState,
  tankLevel,
  onCommand,
}: ControlPanelProps) {
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSuccess, setLastSuccess] = useState<string | null>(null);

  const handleCommand = async (device: string, action: string) => {
    const actionKey = `${device}_${action}`;
    setPendingAction(actionKey);
    setLastError(null);
    setLastSuccess(null);

    try {
      await onCommand(device, action);
      setLastSuccess(`${device} ${action} executed successfully`);
      // Clear success message after 3 seconds
      setTimeout(() => setLastSuccess(null), 3000);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Command failed';
      setLastError(errorMsg);
    } finally {
      setPendingAction(null);
    }
  };

  // Industrial button style
  const buttonStyle = (
    active: boolean,
    disabled: boolean,
    variant: 'pump' | 'valve',
  ): React.CSSProperties => ({
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: 700,
    textTransform: 'uppercase',
    border: '2px solid',
    borderRadius: '2px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.2s',
    opacity: disabled ? 0.5 : 1,
    backgroundColor: active
      ? variant === 'pump'
        ? '#22c55e'
        : '#0ea5e9'
      : '#f3f4f6',
    color: active ? '#ffffff' : '#374151',
    borderColor: active
      ? variant === 'pump'
        ? '#16a34a'
        : '#0284c7'
      : '#d1d5db',
  });

  return (
    <div style={{ fontFamily: 'Segoe UI, Arial, sans-serif' }}>
      {/* Status messages */}
      {lastError && (
        <div
          style={{
            padding: '12px',
            marginBottom: '16px',
            backgroundColor: '#fee2e2',
            border: '1px solid #ef4444',
            color: '#991b1b',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          ⚠️ {lastError}
        </div>
      )}

      {lastSuccess && (
        <div
          style={{
            padding: '12px',
            marginBottom: '16px',
            backgroundColor: '#dcfce7',
            border: '1px solid #22c55e',
            color: '#166534',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          ✓ {lastSuccess}
        </div>
      )}

      {/* Pump Controls */}
      <div style={{ marginBottom: '24px' }}>
        <h4
          style={{
            marginTop: 0,
            marginBottom: '12px',
            fontSize: '13px',
            color: '#6b7280',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          Pump P-101 Control
        </h4>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => handleCommand('P-101', 'START')}
            disabled={
              pendingAction !== null ||
              pumpState === 'RUN' ||
              pumpState === 'STARTING'
            }
            style={buttonStyle(
              pumpState === 'RUN' || pumpState === 'STARTING',
              pendingAction !== null ||
                pumpState === 'RUN' ||
                pumpState === 'STARTING',
              'pump',
            )}
          >
            {pendingAction === 'P-101_START'
              ? 'Starting...'
              : pumpState === 'RUN' || pumpState === 'STARTING'
                ? 'Running'
                : 'Start Pump'}
          </button>

          <button
            onClick={() => handleCommand('P-101', 'STOP')}
            disabled={
              pendingAction !== null ||
              pumpState === 'STOP' ||
              pumpState === 'STOPPING'
            }
            style={buttonStyle(
              pumpState === 'STOP' || pumpState === 'STOPPING',
              pendingAction !== null ||
                pumpState === 'STOP' ||
                pumpState === 'STOPPING',
              'pump',
            )}
          >
            {pendingAction === 'P-101_STOP'
              ? 'Stopping...'
              : pumpState === 'STOP' || pumpState === 'STOPPING'
                ? 'Stopped'
                : 'Stop Pump'}
          </button>

          <span
            style={{
              marginLeft: 'auto',
              padding: '12px',
              fontSize: '12px',
              color: '#6b7280',
              fontFamily: 'Consolas, monospace',
            }}
          >
            State:{' '}
            <strong
              style={{
                color:
                  pumpState === 'RUN'
                    ? '#22c55e'
                    : pumpState === 'STOP'
                      ? '#ef4444'
                      : '#f59e0b',
              }}
            >
              {pumpState}
            </strong>
          </span>
        </div>
      </div>

      {/* Valve Controls */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        {/* Inlet Valve */}
        <div>
          <h4
            style={{
              marginTop: 0,
              marginBottom: '12px',
              fontSize: '13px',
              color: '#6b7280',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Inlet Valve XV-101
          </h4>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => handleCommand('XV-101', 'OPEN')}
              disabled={
                pendingAction !== null ||
                valveInState === 'OPEN' ||
                valveInState === 'OPENING'
              }
              style={buttonStyle(
                valveInState === 'OPEN' || valveInState === 'OPENING',
                pendingAction !== null ||
                  valveInState === 'OPEN' ||
                  valveInState === 'OPENING',
                'valve',
              )}
            >
              {pendingAction === 'XV-101_OPEN'
                ? 'Opening...'
                : valveInState === 'OPEN' || valveInState === 'OPENING'
                  ? 'Open'
                  : 'Open'}
            </button>

            <button
              onClick={() => handleCommand('XV-101', 'CLOSE')}
              disabled={
                pendingAction !== null ||
                valveInState === 'CLSD' ||
                valveInState === 'CLOSING'
              }
              style={buttonStyle(
                valveInState === 'CLSD' || valveInState === 'CLOSING',
                pendingAction !== null ||
                  valveInState === 'CLSD' ||
                  valveInState === 'CLOSING',
                'valve',
              )}
            >
              {pendingAction === 'XV-101_CLOSE'
                ? 'Closing...'
                : valveInState === 'CLSD' || valveInState === 'CLOSING'
                  ? 'Closed'
                  : 'Close'}
            </button>
          </div>
          <div
            style={{
              marginTop: '8px',
              fontSize: '12px',
              color: '#6b7280',
              fontFamily: 'Consolas, monospace',
            }}
          >
            State: <strong>{valveInState}</strong>
          </div>
        </div>

        {/* Outlet Valve */}
        <div>
          <h4
            style={{
              marginTop: 0,
              marginBottom: '12px',
              fontSize: '13px',
              color: '#6b7280',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Outlet Valve XV-102
          </h4>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => handleCommand('XV-102', 'OPEN')}
              disabled={
                pendingAction !== null ||
                valveOutState === 'OPEN' ||
                valveOutState === 'OPENING'
              }
              style={buttonStyle(
                valveOutState === 'OPEN' || valveOutState === 'OPENING',
                pendingAction !== null ||
                  valveOutState === 'OPEN' ||
                  valveOutState === 'OPENING',
                'valve',
              )}
            >
              {pendingAction === 'XV-102_OPEN'
                ? 'Opening...'
                : valveOutState === 'OPEN' || valveOutState === 'OPENING'
                  ? 'Open'
                  : 'Open'}
            </button>

            <button
              onClick={() => handleCommand('XV-102', 'CLOSE')}
              disabled={
                pendingAction !== null ||
                valveOutState === 'CLSD' ||
                valveOutState === 'CLOSING'
              }
              style={buttonStyle(
                valveOutState === 'CLSD' || valveOutState === 'CLOSING',
                pendingAction !== null ||
                  valveOutState === 'CLSD' ||
                  valveOutState === 'CLOSING',
                'valve',
                
              )}
            >
              {pendingAction === 'XV-102_CLOSE'
                ? 'Closing...'
                : valveOutState === 'CLSD' || valveOutState === 'CLOSING'
                  ? 'Closed'
                  : 'Close'}
            </button>
          </div>
          <div
            style={{
              marginTop: '8px',
              fontSize: '12px',
              color: '#6b7280',
              fontFamily: 'Consolas, monospace',
            }}
          >
            State: <strong>{valveOutState}</strong>
          </div>
        </div>
      </div>

      {/* Tank Level Info */}
      <div
        style={{
          marginTop: '20px',
          padding: '12px',
          backgroundColor: '#f9fafb',
          border: '1px solid #e5e7eb',
        }}
      >
        <span style={{ fontSize: '12px', color: '#6b7280' }}>
          Tank Level:{' '}
          <strong style={{ fontSize: '14px', color: '#1f2937' }}>
            {tankLevel.toFixed(1)}%
          </strong>
        </span>
        <span style={{ marginLeft: '20px', fontSize: '11px', color: '#9ca3af' }}>
          (Interlocks active: CAVITATION, SAFETY)
        </span>
      </div>
    </div>
  );
}
