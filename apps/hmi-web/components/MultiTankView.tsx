import { useEffect, useState } from 'react';
import { DetailedTankView } from './DetailedTankView';

interface TankUnit {
  unitId: string;
  level: number;
  pumpState: string;
  hasAlarm: boolean;
}

interface DashboardSummary {
  summary: {
    totalUnits: number;
    runningPumps: number;
    criticalAlarms: number;
    avgLevel: number;
    minLevel: number;
    maxLevel: number;
  };
  units: TankUnit[];
}

const SCADA_SERVER_URL = 'http://localhost:3001'; // Docker mapped port

export function MultiTankView() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Command control states
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [commandInProgress, setCommandInProgress] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [commandSuccess, setCommandSuccess] = useState<string | null>(null);
  
  // Detailed view state
  const [detailedViewUnit, setDetailedViewUnit] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`${SCADA_SERVER_URL}/multi-tank/dashboard`);
        if (!response.ok) throw new Error('Failed to fetch');
        const json = await response.json();
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 2000); // Atualiza a cada 2s
    return () => clearInterval(interval);
  }, []);

  if (loading) return <div style={{ padding: 20 }}>Loading tanks...</div>;
  if (error) return <div style={{ padding: 20, color: 'red' }}>Error: {error}</div>;
  if (!data) return null;

  const getLevelColor = (level: number) => {
    if (level > 95) return '#da1e28'; // HH - red
    if (level > 85) return '#f1c21b'; // H - yellow
    if (level < 10) return '#da1e28'; // LL - red
    if (level < 20) return '#f1c21b'; // L - yellow
    return '#24a148'; // Normal - green
  };

  const getPumpIcon = (state: string) => {
    if (state === 'RUNNING') return '▶️';
    if (state === 'STARTING') return '⏳';
    if (state === 'STOPPING') return '⏸️';
    return '⏹️';
  };

  const getPumpButtonStyle = (state: string): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '6px 12px',
    background: state === 'RUNNING' ? '#dcfce7' : state === 'FAULT' ? '#fee2e2' : '#f3f4f6',
    border: `2px solid ${state === 'RUNNING' ? '#22c55e' : state === 'FAULT' ? '#ef4444' : '#d1d5db'}`,
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    color: state === 'RUNNING' ? '#166534' : state === 'FAULT' ? '#991b1b' : '#374151',
    transition: 'all 0.2s',
  });

  const sendCommand = async (unitId: string, device: string, command: string) => {
    const actionKey = `${unitId}_${device}_${command}`;
    setCommandInProgress(actionKey);
    setCommandError(null);
    setCommandSuccess(null);

    try {
      const response = await fetch(`${SCADA_SERVER_URL}/multi-tank/units/${unitId}/${device}/${command}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedBy: 'operator',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Command ${command} failed`);
      }

      setCommandSuccess(`${device} ${command} executed on ${unitId}`);
      
      // Refresh data immediately
      const refreshResponse = await fetch(`${SCADA_SERVER_URL}/multi-tank/dashboard`);
      if (refreshResponse.ok) {
        const json = await refreshResponse.json();
        setData(json);
      }

      // Auto-close panel after success (2s delay)
      setTimeout(() => {
        setSelectedUnit(null);
        setCommandSuccess(null);
      }, 2000);
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Command failed');
    } finally {
      setCommandInProgress(null);
    }
  };

  return (
    <div style={{ padding: 20, fontFamily: 'monospace' }}>
      <h2>🛢️ Tank Farm - 10 Units (ISA-100)</h2>
      
      {/* Summary */}
      <div style={{ 
        display: 'flex', 
        gap: 20, 
        marginBottom: 20,
        padding: 15,
        background: '#f4f4f4',
        borderRadius: 8 
      }}>
        <div>📊 Total: <strong>{data.summary.totalUnits}</strong></div>
        <div>▶️ Running: <strong>{data.summary.runningPumps}</strong></div>
        <div>🚨 Alarms: <strong style={{ color: data.summary.criticalAlarms > 0 ? 'red' : 'green' }}>
          {data.summary.criticalAlarms}
        </strong></div>
        <div>📈 Avg Level: <strong>{data.summary.avgLevel}%</strong></div>
        <div>📉 Min/Max: <strong>{data.summary.minLevel}% / {data.summary.maxLevel}%</strong></div>
      </div>

      {/* Tank Grid */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(5, 1fr)', 
        gap: 15 
      }}>
        {data.units.map((unit) => (
          <div 
            key={unit.unitId}
            style={{
              padding: 15,
              border: `2px solid ${getLevelColor(unit.level)}`,
              borderRadius: 8,
              background: unit.hasAlarm ? '#fff0f0' : '#f8f8f8',
              boxShadow: unit.hasAlarm ? '0 0 10px rgba(218, 30, 40, 0.3)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onClick={() => setDetailedViewUnit(unit.unitId)}
            title="Click for detailed view"
          >
            <div style={{ fontWeight: 'bold', fontSize: 18, marginBottom: 10 }}>
              {unit.unitId}
              {unit.hasAlarm && <span style={{ color: 'red', marginLeft: 5 }}>🚨</span>}
            </div>
            
            {/* Level Bar */}
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: '#666', marginBottom: 5 }}>
                TK-{unit.unitId.split('-')[1]}.LEVEL
              </div>
              <div style={{ 
                height: 20, 
                background: '#e0e0e0', 
                borderRadius: 4,
                overflow: 'hidden'
              }}>
                <div style={{
                  height: '100%',
                  width: `${Math.min(100, Math.max(0, unit.level))}%`,
                  background: getLevelColor(unit.level),
                  transition: 'width 0.5s ease'
                }} />
              </div>
              <div style={{ 
                textAlign: 'center', 
                fontWeight: 'bold',
                color: getLevelColor(unit.level),
                marginTop: 5 
              }}>
                {unit.level.toFixed(1)}%
              </div>
            </div>

            {/* Pump Status - Clickable */}
            <button
              onClick={() => setSelectedUnit(selectedUnit === unit.unitId ? null : unit.unitId)}
              style={{
                ...getPumpButtonStyle(unit.pumpState),
                width: '100%',
                justifyContent: 'flex-start',
                marginBottom: selectedUnit === unit.unitId ? 10 : 0,
              }}
              title="Click to control pump"
            >
              <span>{getPumpIcon(unit.pumpState)}</span>
              <span>P-{unit.unitId.split('-')[1]}: {unit.pumpState}</span>
              <span style={{ marginLeft: 'auto', fontSize: 10, opacity: 0.6 }}>⚙️</span>
            </button>

            {/* Control Panel - Shows when unit is selected */}
            {selectedUnit === unit.unitId && (
              <div style={{
                padding: 12,
                background: '#fff',
                borderRadius: 6,
                border: '1px solid #e5e7eb',
                marginTop: 5,
              }}>
                <div style={{ fontWeight: 'bold', fontSize: 13, marginBottom: 10, color: '#374151' }}>
                  P-{unit.unitId.split('-')[1]} Control
                </div>

                {/* Status Messages */}
                {commandError && (
                  <div style={{
                    padding: '8px',
                    marginBottom: '10px',
                    background: '#fee2e2',
                    border: '1px solid #ef4444',
                    borderRadius: '4px',
                    color: '#991b1b',
                    fontSize: '12px',
                  }}>
                    ⚠️ {commandError}
                  </div>
                )}
                {commandSuccess && (
                  <div style={{
                    padding: '8px',
                    marginBottom: '10px',
                    background: '#dcfce7',
                    border: '1px solid #22c55e',
                    borderRadius: '4px',
                    color: '#166534',
                    fontSize: '12px',
                  }}>
                    ✅ {commandSuccess}
                  </div>
                )}

                {/* Command Buttons */}
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 'bold', marginBottom: 5, color: '#6b7280' }}>
                    PUMP CONTROL
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => sendCommand(unit.unitId, 'pump', 'START')}
                      disabled={unit.pumpState === 'RUNNING' || !!commandInProgress}
                      style={{
                        padding: '6px 12px',
                        fontSize: '11px',
                        fontWeight: 'bold',
                        textTransform: 'uppercase',
                        background: unit.pumpState === 'RUNNING' ? '#f3f4f6' : '#22c55e',
                        color: unit.pumpState === 'RUNNING' ? '#9ca3af' : '#fff',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: unit.pumpState === 'RUNNING' || commandInProgress ? 'not-allowed' : 'pointer',
                        opacity: unit.pumpState === 'RUNNING' || commandInProgress ? 0.5 : 1,
                        transition: 'all 0.2s',
                      }}
                    >
                      {commandInProgress?.includes('START') ? '⏳' : '▶️ START'}
                    </button>

                    <button
                      onClick={() => sendCommand(unit.unitId, 'pump', 'STOP')}
                      disabled={unit.pumpState !== 'RUNNING' || !!commandInProgress}
                      style={{
                        padding: '6px 12px',
                        fontSize: '11px',
                        fontWeight: 'bold',
                        textTransform: 'uppercase',
                        background: unit.pumpState !== 'RUNNING' ? '#f3f4f6' : '#ef4444',
                        color: unit.pumpState !== 'RUNNING' ? '#9ca3af' : '#fff',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: unit.pumpState !== 'RUNNING' || commandInProgress ? 'not-allowed' : 'pointer',
                        opacity: unit.pumpState !== 'RUNNING' || commandInProgress ? 0.5 : 1,
                        transition: 'all 0.2s',
                      }}
                    >
                      {commandInProgress?.includes('STOP') ? '⏳' : '⏹️ STOP'}
                    </button>
                  </div>
                </div>

                {/* Valve Control */}
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 'bold', marginBottom: 5, color: '#6b7280' }}>
                    VALVE CONTROL
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ marginRight: 10 }}>
                      <div style={{ fontSize: 10, color: '#9ca3af', marginBottom: 2 }}>INLET (XV-{unit.unitId.split('-')[1]}A)</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          onClick={() => sendCommand(unit.unitId, 'inletValve', 'OPEN')}
                          disabled={!!commandInProgress}
                          style={{
                            padding: '4px 8px',
                            fontSize: '10px',
                            background: '#0ea5e9',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '2px',
                            cursor: commandInProgress ? 'not-allowed' : 'pointer',
                            opacity: commandInProgress ? 0.5 : 1,
                          }}
                        >
                          OPEN
                        </button>
                        <button
                          onClick={() => sendCommand(unit.unitId, 'inletValve', 'CLOSE')}
                          disabled={!!commandInProgress}
                          style={{
                            padding: '4px 8px',
                            fontSize: '10px',
                            background: '#6b7280',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '2px',
                            cursor: commandInProgress ? 'not-allowed' : 'pointer',
                            opacity: commandInProgress ? 0.5 : 1,
                          }}
                        >
                          CLOSE
                        </button>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 10, color: '#9ca3af', marginBottom: 2 }}>OUTLET (XV-{unit.unitId.split('-')[1]}B)</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          onClick={() => sendCommand(unit.unitId, 'outletValve', 'OPEN')}
                          disabled={!!commandInProgress}
                          style={{
                            padding: '4px 8px',
                            fontSize: '10px',
                            background: '#0ea5e9',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '2px',
                            cursor: commandInProgress ? 'not-allowed' : 'pointer',
                            opacity: commandInProgress ? 0.5 : 1,
                          }}
                        >
                          OPEN
                        </button>
                        <button
                          onClick={() => sendCommand(unit.unitId, 'outletValve', 'CLOSE')}
                          disabled={!!commandInProgress}
                          style={{
                            padding: '4px 8px',
                            fontSize: '10px',
                            background: '#6b7280',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '2px',
                            cursor: commandInProgress ? 'not-allowed' : 'pointer',
                            opacity: commandInProgress ? 0.5 : 1,
                          }}
                        >
                          CLOSE
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Close Button */}
                <div style={{ textAlign: 'right' }}>
                  <button
                    onClick={() => setSelectedUnit(null)}
                    style={{
                      padding: '6px 10px',
                      fontSize: '11px',
                      background: '#f3f4f6',
                      color: '#6b7280',
                      border: '1px solid #d1d5db',
                      borderRadius: '3px',
                      cursor: 'pointer',
                    }}
                  >
                    ✕ CLOSE
                  </button>
                </div>

                {/* Interlock Warning */}
                {unit.level < 20 && (
                  <div style={{
                    marginTop: 10,
                    padding: 8,
                    background: '#fef3c7',
                    border: '1px solid #f59e0b',
                    borderRadius: 4,
                    fontSize: 11,
                    color: '#92400e',
                  }}>
                    ⚠️ CAVITATION RISK: Tank level too low for pump start
                  </div>
                )}
              </div>
            )}

            {/* Links */}
            <div style={{ marginTop: 10, fontSize: 11 }}>
              <a 
                href={`${SCADA_SERVER_URL}/multi-tank/units/${unit.unitId}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#0f62fe' }}
              >
                JSON →
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div style={{ marginTop: 20, fontSize: 12, color: '#666' }}>
        <span style={{ color: '#24a148' }}>■</span> Normal (20-85%) | 
        <span style={{ color: '#f1c21b' }}>■</span> Warning (10-20%, 85-95%) | 
        <span style={{ color: '#da1e28' }}>■</span> Alarm (&lt;10%, &gt;95%)
      </div>

      {/* Detailed Tank View Modal */}
      {detailedViewUnit && (
        <DetailedTankView
          unitId={detailedViewUnit}
          onClose={() => setDetailedViewUnit(null)}
        />
      )}
    </div>
  );
}
