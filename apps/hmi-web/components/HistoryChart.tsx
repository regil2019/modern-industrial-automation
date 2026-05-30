import { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { HistoryPoint } from '../pages/api/history';

type Range = '-5m' | '-15m' | '-1h' | '-6h';

const RANGES: { label: string; value: Range }[] = [
  { label: '5 min', value: '-5m' },
  { label: '15 min', value: '-15m' },
  { label: '1 h', value: '-1h' },
  { label: '6 h', value: '-6h' },
];

function fmt(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function HistoryChart() {
  const [data, setData] = useState<HistoryPoint[]>([]);
  const [range, setRange] = useState<Range>('-15m');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/history?range=${range}`);
      const json = await res.json();
      if (!res.ok) throw new Error((json as { error: string }).error);
      setData(json as HistoryPoint[]);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchHistory();
    const id = setInterval(fetchHistory, 10_000);
    return () => clearInterval(id);
  }, [fetchHistory]);

  return (
    <div style={{ background: '#f3f4f6', border: '1px solid #d1d5db', padding: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <h2 style={{ margin: 0, fontSize: '16px', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
          Historical Trends
        </h2>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '4px' }}>
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              style={{
                padding: '3px 10px',
                fontSize: '11px',
                fontFamily: 'monospace',
                border: '1px solid #9ca3af',
                background: range === r.value ? '#6b7280' : '#e5e7eb',
                color: range === r.value ? '#fff' : '#374151',
                cursor: 'pointer',
              }}
            >
              {r.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchHistory}
            style={{
              padding: '3px 10px',
              fontSize: '11px',
              fontFamily: 'monospace',
              border: '1px solid #9ca3af',
              background: '#e5e7eb',
              color: '#374151',
              cursor: 'pointer',
            }}
          >
            ↻
          </button>
        </div>
      </div>

      {error && (
        <p style={{ color: '#da1e28', fontFamily: 'monospace', fontSize: '12px' }}>{error}</p>
      )}

      {loading && data.length === 0 ? (
        <p style={{ color: '#9ca3af', fontFamily: 'monospace', fontSize: '12px' }}>Loading...</p>
      ) : data.length === 0 ? (
        <p style={{ color: '#9ca3af', fontFamily: 'monospace', fontSize: '12px' }}>No data in range.</p>
      ) : (
        <>
          <div style={{ marginBottom: '8px' }}>
            <p style={{ margin: '0 0 4px', fontSize: '12px', color: '#6b7280', fontFamily: 'monospace' }}>
              TANK LEVEL (%)
            </p>
            <ResponsiveContainer width="100%" height={140}>
              <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d1d5db" />
                <XAxis dataKey="time" tickFormatter={fmt} tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                <Tooltip
                  labelFormatter={(label) => fmt(String(label))}
                  formatter={(v) => [`${(v as number).toFixed(1)} %`, 'TK-101']}
                  contentStyle={{ fontSize: '11px', fontFamily: 'monospace' }}
                />
                <Line
                  type="monotone"
                  dataKey="tank_1"
                  stroke="#6b7280"
                  dot={false}
                  strokeWidth={1.5}
                  name="TK-101"
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div>
            <p style={{ margin: '0 0 4px', fontSize: '12px', color: '#6b7280', fontFamily: 'monospace' }}>
              TEMPERATURE (°C)
            </p>
            <ResponsiveContainer width="100%" height={140}>
              <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d1d5db" />
                <XAxis dataKey="time" tickFormatter={fmt} tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                <YAxis domain={[0, 50]} tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                <Tooltip
                  labelFormatter={(label) => fmt(String(label))}
                  formatter={(v) => [`${(v as number).toFixed(1)} °C`, 'TE-101']}
                  contentStyle={{ fontSize: '11px', fontFamily: 'monospace' }}
                />
                <Line
                  type="monotone"
                  dataKey="temp_1"
                  stroke="#0f62fe"
                  dot={false}
                  strokeWidth={1.5}
                  name="TE-101"
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
