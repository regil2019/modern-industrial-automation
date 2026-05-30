import { useEffect, useMemo, useState, useCallback } from 'react';
import type { NextPage } from 'next';
import { io, Socket } from 'socket.io-client';
import type { Alarm, ProcessVariable } from '@scada/types';
import { Synoptic } from '../components/Synoptic';
import { HistoryChart } from '../components/HistoryChart';
import { AlarmBanner } from '../components/AlarmBanner';
import { AlarmCounters } from '../components/AlarmCounters';
import { EventTable, ScadaEvent } from '../components/EventTable';
import { ControlPanel } from '../components/ControlPanel';
import { MultiTankView } from '../components/MultiTankView';
import { useProcessLogic } from '../hooks/useProcessLogic';
import {
  getHighestPriorityAlarm,
  getAlarmCounters,
  detectAlarmFlood,
  sortAlarms,
} from '../utils/alarmSelectors';

const SCADA_SERVER_URL = 'http://localhost:3001';

const severityColors: Record<Alarm['severity'], string> = {
  INFO: '#0f62fe',
  WARNING: '#f1c21b',
  CRITICAL: '#da1e28',
};


const Dashboard: NextPage = () => {
  const [readings, setReadings] = useState<ProcessVariable[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [events, setEvents] = useState<ScadaEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [ackInProgress, setAckInProgress] = useState<string | null>(null);

  const logic = useProcessLogic(readings);

  // Alarm selectors - derived state
  const sortedAlarms = useMemo(() => sortAlarms(alarms), [alarms]);
  const highestPriorityAlarm = useMemo(() => getHighestPriorityAlarm(alarms), [alarms]);
  const alarmCounters = useMemo(() => getAlarmCounters(alarms), [alarms]);
  const floodState = useMemo(() => detectAlarmFlood(alarms), [alarms]);

  // Time range for event queries
  const [eventTimeRange, setEventTimeRange] = useState({ start: '-24h', end: 'now()' });
  const [commandInProgress, setCommandInProgress] = useState(false);

  // Fetch events with time range
  const fetchEvents = useCallback(async (start?: string, end?: string) => {
    try {
      const queryStart = start ?? eventTimeRange.start;
      const queryEnd = end ?? eventTimeRange.end;
      const response = await fetch(
        `${SCADA_SERVER_URL}/events?limit=500&start=${encodeURIComponent(queryStart)}&end=${encodeURIComponent(queryEnd)}`
      );
      if (response.ok) {
        const data = await response.json();
        setEvents(data);
      }
    } catch (error) {
      console.error('Failed to fetch events:', error);
    }
  }, [eventTimeRange]);

  // Handle time range change from EventTable
  const handleTimeRangeChange = useCallback((start: string, end: string) => {
    setEventTimeRange({ start, end });
    fetchEvents(start, end);
  }, [fetchEvents]);

  // Execute device command with audit trail
  const handleCommand = useCallback(async (device: string, action: string): Promise<void> => {
    if (commandInProgress) return;

    setCommandInProgress(true);
    const requestedBy = 'hmi-operator';

    try {
      let endpoint: string;
      if (device === 'P-101') {
        endpoint = action === 'START' ? 'pump/P-101/start' : 'pump/P-101/stop';
      } else {
        endpoint = action === 'OPEN' ? `valve/${device}/open` : `valve/${device}/close`;
      }

      const response = await fetch(`${SCADA_SERVER_URL}/commands/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestedBy }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || `Command ${action} on ${device} failed`);
      }

      // Refresh events to show the command audit
      setTimeout(() => fetchEvents(), 500);
    } finally {
      setCommandInProgress(false);
    }
  }, [commandInProgress, fetchEvents]);

  useEffect(() => {
    fetchEvents('-24h', 'now()');
  }, []);

  // Emit FSM transition events to backend
  useEffect(() => {
    if (logic.fsmTransitions.length === 0) return;

    // Send each transition to backend
    logic.fsmTransitions.forEach((transition) => {
      fetch(`${SCADA_SERVER_URL}/events/fsm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(transition),
      }).catch((err) => console.error('Failed to emit FSM event:', err));
    });
  }, [logic.fsmTransitions]);

  useEffect(() => {
    const socket: Socket = io(SCADA_SERVER_URL);

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('sensor_data', (data: ProcessVariable[]) => setReadings(data));
    socket.on('alarm_data', (data: Alarm[]) => setAlarms(data));
    socket.on('event_data', (event: ScadaEvent) => {
      setEvents((prev) => [event, ...prev].slice(0, 1000));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  async function acknowledgeAlarm(alarmId: string): Promise<void> {
    try {
      setAckInProgress(alarmId);
      const response = await fetch(`${SCADA_SERVER_URL}/alarms/${alarmId}/ack`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acknowledgedBy: 'hmi-operator' }),
      });

      if (!response.ok) {
        throw new Error(`ACK failed with status ${response.status}`);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setAckInProgress(null);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#e5e7eb',
        color: '#1f2937',
        fontFamily: 'Segoe UI, Arial, sans-serif',
      }}
    >
      {/* Alarm Banner - Fixed top, always visible */}
      <AlarmBanner alarm={highestPriorityAlarm} flood={floodState} />

      <div style={{ padding: '24px' }}>
        <h1 style={{ marginTop: 0 }}>SCADA Real-Time Dashboard</h1>
        <p>
          WebSocket status: <strong>{connected ? 'Connected' : 'Disconnected'}</strong>
        </p>

        {/* Alarm Counters - Industrial overview */}
        <section style={{ marginBottom: '16px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '14px', color: '#6b7280' }}>
            Alarm Summary
          </h3>
          <AlarmCounters counts={alarmCounters} />
        </section>

      <section style={{ marginBottom: '16px' }}>
        <h2 style={{ marginTop: 0, marginBottom: '8px' }}>Process View</h2>
        {readings.length === 0 ? (
          <p style={{ color: '#9ca3af', fontFamily: 'monospace' }}>Waiting for data...</p>
        ) : (
          <Synoptic
            tankLevel={logic.tankLevel}
            temperature={logic.temperature}
            trend={logic.trend}
            pumpState={logic.pumpState}
            valveInState={logic.valveInState}
            valveOutState={logic.valveOutState}
            alarms={alarms}
          />
        )}
      </section>

        <section style={{ marginTop: '16px', background: '#f3f4f6', border: '1px solid #d1d5db', padding: '16px' }}>
          <h2 style={{ marginTop: 0 }}>Active Alarms</h2>
          {sortedAlarms.length === 0 ? (
            <p>No active alarms.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Tag</th>
                  <th style={{ textAlign: 'left' }}>Severity</th>
                  <th style={{ textAlign: 'left' }}>State</th>
                  <th style={{ textAlign: 'left' }}>Message</th>
                  <th style={{ textAlign: 'left' }}>Timestamp</th>
                  <th style={{ textAlign: 'left' }}>ACK</th>
                </tr>
              </thead>
              <tbody>
                {sortedAlarms.map((alarm) => (
                  <tr key={alarm.id}>
                    <td>{alarm.tag}</td>
                    <td>
                      <span style={{ color: severityColors[alarm.severity], fontWeight: 700 }}>{alarm.severity}</span>
                    </td>
                    <td>
                      <span
                        style={{
                          fontSize: '12px',
                          padding: '2px 6px',
                          borderRadius: '2px',
                          backgroundColor:
                            alarm.state === 'ACTIVE_UNACK'
                              ? '#da1e28'
                              : alarm.state === 'ACTIVE_ACK'
                                ? '#f1c21b'
                                : alarm.state === 'RETURN_TO_NORMAL'
                                  ? '#0f62fe'
                                  : '#9ca3af',
                          color: alarm.state === 'ACTIVE_ACK' ? '#1f2937' : '#ffffff',
                          fontWeight: 600,
                        }}
                      >
                        {alarm.state}
                      </span>
                    </td>
                    <td style={{ color: severityColors[alarm.severity] }}>{alarm.message}</td>
                    <td>{new Date(alarm.timestamp).toLocaleTimeString()}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => acknowledgeAlarm(alarm.id)}
                        disabled={alarm.state !== 'ACTIVE_UNACK' || ackInProgress === alarm.id}
                        style={{
                          background: alarm.state === 'ACTIVE_ACK' ? '#d1fae5' : '#e5e7eb',
                          border: '1px solid #9ca3af',
                          color: alarm.state === 'ACTIVE_ACK' ? '#065f46' : '#1f2937',
                          padding: '4px 8px',
                          cursor: alarm.state !== 'ACTIVE_UNACK' ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {alarm.state === 'ACTIVE_ACK'
                          ? 'ACKED'
                          : ackInProgress === alarm.id
                            ? 'ACK...'
                            : 'ACK'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Multi-Tank View - 10 Units */}
        <section style={{ marginTop: '16px' }}>
          <MultiTankView />
        </section>

        {/* Control Panel */}
        <section
          style={{
            marginTop: '16px',
            background: '#f3f4f6',
            border: '1px solid #d1d5db',
            padding: '16px',
          }}
        >
          <h2 style={{ marginTop: 0 }}>Process Control (Unit 101)</h2>
          <ControlPanel
            pumpState={logic.pumpState}
            valveInState={logic.valveInState}
            valveOutState={logic.valveOutState}
            tankLevel={logic.tankLevel}
            onCommand={handleCommand}
          />
        </section>

        {/* Event Journal / SOE Table */}
        <section style={{ marginTop: '16px', background: '#f3f4f6', border: '1px solid #d1d5db', padding: '16px' }}>
          <h2 style={{ marginTop: 0 }}>Event Journal (SOE)</h2>
          <EventTable
            events={events}
            onRefresh={() => fetchEvents()}
            onTimeRangeChange={handleTimeRangeChange}
          />
        </section>

        <section style={{ marginTop: '16px' }}>
          <HistoryChart />
        </section>
      </div>
    </div>
  );
};
export default Dashboard;