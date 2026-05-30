import { useState, useEffect } from 'react';

interface DetailedTankData {
  unitId: string;
  tank: {
    level: number;
    levelMm: number;
    volumeLiters: number;
    temperature: number;
    density: number;
    mass: number;
    pressure: number;
    inletFlow: number;
    outletFlow: number;
  };
  pump: {
    fsm: {
      state: string;
      runTime: number;
      startCount: number;
    };
    suctionPressure: number;
    dischargePressure: number;
    runtimeHours: number;
    runtimeMinutes: number;
    serviceInterval: number;
    indicators: {
      powered: boolean;
      ready: boolean;
      overheating: boolean;
      dryRun: boolean;
      maxPressure: boolean;
    };
  };
  inletValve: {
    state: string;
    position: number;
  };
  outletValve: {
    state: string;
    position: number;
  };
}

const SCADA_SERVER_URL = 'http://localhost:3001';

interface DetailedTankViewProps {
  unitId: string;
  onClose: () => void;
}

export function DetailedTankView({ unitId, onClose }: DetailedTankViewProps) {
  const [data, setData] = useState<DetailedTankData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`${SCADA_SERVER_URL}/multi-tank/units/${unitId}`);
        if (!response.ok) throw new Error('Failed to fetch');
        const json = await response.json();
        setData(json);
      } catch (err) {
        console.error('Error fetching detailed tank data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [unitId]);

  if (loading) return <div style={{ padding: 20 }}>Loading...</div>;
  if (!data) return <div style={{ padding: 20 }}>No data</div>;

  const getLevelColor = (level: number) => {
    if (level > 95) return '#ef4444';
    if (level > 85) return '#f59e0b';
    if (level < 10) return '#ef4444';
    if (level < 20) return '#f59e0b';
    return '#10b981';
  };

  const getIndicatorStyle = (active: boolean, type: 'success' | 'warning' | 'danger') => {
    const colors = {
      success: { bg: active ? '#10b981' : '#374151', text: '#fff' },
      warning: { bg: active ? '#f59e0b' : '#374151', text: '#fff' },
      danger: { bg: active ? '#ef4444' : '#374151', text: '#fff' },
    };
    return colors[type];
  };

  const unitNum = unitId.split('-')[1];

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    }}>
      <div style={{
        background: '#1f2937',
        borderRadius: 16,
        padding: 32,
        maxWidth: 900,
        width: '95%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h2 style={{ color: '#fff', margin: 0, fontSize: 24, fontWeight: 700 }}>
              UNIT-{unitNum} - Detalhes GLP
            </h2>
            <p style={{ color: '#9ca3af', margin: 0, fontSize: 14 }}>
              Gás Liquefeito de Petróleo
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#374151',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: 12,
              cursor: 'pointer',
              fontSize: 18,
            }}
          >
            ✕
          </button>
        </div>

        {/* Tank Parameters */}
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ color: '#fff', marginBottom: 16, fontSize: 18, fontWeight: 600 }}>
            🛢️ Reservatório TK-{unitNum}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MetricCard
              label="Nível"
              value={`${data.tank.levelMm} mm`}
              subValue={`${data.tank.level.toFixed(1)}%`}
              color={getLevelColor(data.tank.level)}
            />
            <MetricCard
              label="Volume"
              value={`${data.tank.volumeLiters.toFixed(2)} L`}
              subValue="Total"
              color="#3b82f6"
            />
            <MetricCard
              label="Temperatura"
              value={`${data.tank.temperature.toFixed(2)} °C`}
              subValue="Atual"
              color={data.tank.temperature > 60 ? '#ef4444' : '#10b981'}
            />
            <MetricCard
              label="Densidade"
              value={`${data.tank.density.toFixed(4)} kg/m³`}
              subValue="GLP"
              color="#8b5cf6"
            />
            <MetricCard
              label="Massa"
              value={`${data.tank.mass.toFixed(2)} kg`}
              subValue="Calculada"
              color="#06b6d4"
            />
            <MetricCard
              label="Pressão Interna"
              value={`${data.tank.pressure.toFixed(3)} MPa`}
              subValue="Tanque"
              color="#f97316"
            />
          </div>
        </div>

        {/* Pump Parameters */}
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ color: '#fff', marginBottom: 16, fontSize: 18, fontWeight: 600 }}>
            ⚡ Bomba P-{unitNum}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MetricCard
              label="Estado"
              value={data.pump.fsm.state}
              subValue="FSM"
              color={data.pump.fsm.state === 'RUNNING' ? '#10b981' : data.pump.fsm.state === 'FAULT' ? '#ef4444' : '#6b7280'}
            />
            <MetricCard
              label="Pressão Sucção"
              value={`${data.pump.suctionPressure.toFixed(3)} MPa`}
              subValue="Entrada"
              color="#3b82f6"
            />
            <MetricCard
              label="Pressão Descarga"
              value={`${data.pump.dischargePressure.toFixed(3)} MPa`}
              subValue="Saída"
              color="#f97316"
            />
            <MetricCard
              label="Tempo Operação"
              value={`${data.pump.runtimeHours}h ${data.pump.runtimeMinutes}m`}
              subValue="Total"
              color="#8b5cf6"
            />
            <MetricCard
              label="Intervalo Serviço"
              value={`${data.pump.serviceInterval} h`}
              subValue="Manutenção"
              color="#06b6d4"
            />
          </div>

          {/* Indicators */}
          <div style={{ marginTop: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Indicator
              label="LIGADO"
              active={data.pump.indicators.powered}
              type="success"
            />
            <Indicator
              label="PRONTO"
              active={data.pump.indicators.ready}
              type="success"
            />
            <Indicator
              label="SUPERAQUECIMENTO"
              active={data.pump.indicators.overheating}
              type="danger"
            />
            <Indicator
              label="SECO"
              active={data.pump.indicators.dryRun}
              type="danger"
            />
            <Indicator
              label="PRESSÃO MÁX"
              active={data.pump.indicators.maxPressure}
              type="danger"
            />
          </div>
        </div>

        {/* Valves */}
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ color: '#fff', marginBottom: 16, fontSize: 18, fontWeight: 600 }}>
            🔧 Válvulas
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 16 }}>
            <ValveCard
              label={`Entrada XV-${unitNum}A`}
              state={data.inletValve.state}
              position={data.inletValve.position}
            />
            <ValveCard
              label={`Saída XV-${unitNum}B`}
              state={data.outletValve.state}
              position={data.outletValve.position}
            />
          </div>
        </div>

        {/* Flow Rates */}
        <div>
          <h3 style={{ color: '#fff', marginBottom: 16, fontSize: 18, fontWeight: 600 }}>
            📊 Fluxos
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MetricCard
              label="Fluxo Entrada"
              value={`${data.tank.inletFlow.toFixed(2)} L/s`}
              subValue="Atual"
              color="#10b981"
            />
            <MetricCard
              label="Fluxo Saída"
              value={`${data.tank.outletFlow.toFixed(2)} L/s`}
              subValue="Atual"
              color="#ef4444"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, subValue, color }: { label: string; value: string; subValue: string; color: string }) {
  return (
    <div style={{
      background: '#374151',
      borderRadius: 12,
      padding: 16,
      borderLeft: `4px solid ${color}`,
    }}>
      <div style={{ color: '#9ca3af', fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ color: '#fff', fontSize: 20, fontWeight: 700 }}>{value}</div>
      <div style={{ color: '#6b7280', fontSize: 11 }}>{subValue}</div>
    </div>
  );
}

function Indicator({ label, active, type }: { label: string; active: boolean; type: 'success' | 'warning' | 'danger' }) {
  const style = {
    success: { bg: active ? '#10b981' : '#374151', text: '#fff' },
    warning: { bg: active ? '#f59e0b' : '#374151', text: '#fff' },
    danger: { bg: active ? '#ef4444' : '#374151', text: '#fff' },
  }[type];

  return (
    <div style={{
      background: style.bg,
      color: style.text,
      padding: '8px 16px',
      borderRadius: 20,
      fontSize: 12,
      fontWeight: 600,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
    }}>
      <div style={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: active ? '#fff' : 'transparent',
      }} />
      {label}
    </div>
  );
}

function ValveCard({ label, state, position }: { label: string; state: string; position: number }) {
  const getColor = (state: string) => {
    if (state === 'OPEN') return '#10b981';
    if (state === 'CLOSED') return '#6b7280';
    if (state === 'OPENING') return '#3b82f6';
    if (state === 'CLOSING') return '#f59e0b';
    return '#ef4444';
  };

  return (
    <div style={{
      background: '#374151',
      borderRadius: 12,
      padding: 16,
      borderLeft: `4px solid ${getColor(state)}`,
    }}>
      <div style={{ color: '#9ca3af', fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>{state}</div>
      <div style={{ color: '#6b7280', fontSize: 11 }}>{position.toFixed(0)}% aberto</div>
    </div>
  );
}
