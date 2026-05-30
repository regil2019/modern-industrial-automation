import { useState, useRef, useEffect, useCallback } from 'react';

export type EventType = 'FSM_TRANSITION' | 'ALARM' | 'ACK' | 'RTN' | 'SYSTEM';

export type EventSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface ScadaEvent {
  id: string;
  timestamp: string;
  type: EventType;
  severity: EventSeverity;
  source: string;
  message: string;
}

interface EventTableProps {
  events: ScadaEvent[];
  onRefresh?: () => void;
  onTimeRangeChange?: (start: string, end: string) => void;
}

type FilterType = 'ALL' | 'ALARMS' | 'FSM' | 'ACK' | 'RTN';

type TimeRange = '1h' | '6h' | '24h' | '7d' | 'custom';

const severityColors: Record<EventSeverity, string> = {
  CRITICAL: '#da1e28',
  WARNING: '#f1c21b',
  INFO: '#0f62fe',
};

const typeLabels: Record<EventType, string> = {
  FSM_TRANSITION: 'FSM',
  ALARM: 'ALM',
  ACK: 'ACK',
  RTN: 'RTN',
  SYSTEM: 'SYS',
};

export function EventTable({ events, onRefresh, onTimeRangeChange }: EventTableProps) {
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [timeRange, setTimeRange] = useState<TimeRange>('24h');
  const [followLive, setFollowLive] = useState(true);
  const [userScrolled, setUserScrolled] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const lastEventCount = useRef(events.length);

  // Convert time range to InfluxDB format
  const handleTimeRangeChange = (range: TimeRange) => {
    setTimeRange(range);
    if (range === 'custom') return;

    let start: string;
    switch (range) {
      case '1h':
        start = '-1h';
        break;
      case '6h':
        start = '-6h';
        break;
      case '24h':
        start = '-24h';
        break;
      case '7d':
        start = '-7d';
        break;
      default:
        start = '-24h';
    }

    onTimeRangeChange?.(start, 'now()');
  };

  // Export events to CSV
  const exportCSV = () => {
    const headers = ['timestamp', 'type', 'severity', 'source', 'message'];
    const rows = filteredEvents.map((e) => [
      e.timestamp,
      e.type,
      e.severity,
      e.source,
      `"${e.message.replace(/"/g, '""')}"`,
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `events_${new Date().toISOString().slice(0, 19)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Filter events
  const filteredEvents = events.filter((event) => {
    switch (filter) {
      case 'ALARMS':
        return event.type === 'ALARM';
      case 'FSM':
        return event.type === 'FSM_TRANSITION';
      case 'ACK':
        return event.type === 'ACK';
      case 'RTN':
        return event.type === 'RTN';
      case 'ALL':
      default:
        return true;
    }
  });

  // Auto-scroll to top (newest events) when followLive is enabled
  useEffect(() => {
    if (followLive && !userScrolled && tableRef.current) {
      tableRef.current.scrollTop = 0;
    }
  }, [filteredEvents, followLive, userScrolled]);

  // Detect new events
  useEffect(() => {
    if (events.length > lastEventCount.current && followLive) {
      // New event arrived, scroll to top
      if (tableRef.current && !userScrolled) {
        tableRef.current.scrollTop = 0;
      }
    }
    lastEventCount.current = events.length;
  }, [events.length, followLive, userScrolled]);

  const handleScroll = useCallback(() => {
    if (!tableRef.current) return;

    const { scrollTop } = tableRef.current;
    // If user scrolls down more than 50px from top, consider it manual scrolling
    if (scrollTop > 50) {
      setUserScrolled(true);
      setFollowLive(false);
    }
  }, []);

  const handleFollowLive = () => {
    setFollowLive(true);
    setUserScrolled(false);
    if (tableRef.current) {
      tableRef.current.scrollTop = 0;
    }
  };

  return (
    <div style={{ fontFamily: 'Segoe UI, Arial, sans-serif' }}>
      {/* Filter toolbar */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        {/* Type filters */}
        {(['ALL', 'ALARMS', 'FSM', 'ACK', 'RTN'] as FilterType[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '6px 12px',
              border: '1px solid #d1d5db',
              background: filter === f ? '#1f2937' : '#f9fafb',
              color: filter === f ? '#ffffff' : '#374151',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            {f}
          </button>
        ))}

        {/* Time range selector */}
        <select
          value={timeRange}
          onChange={(e) => handleTimeRangeChange(e.target.value as TimeRange)}
          style={{
            padding: '6px 12px',
            border: '1px solid #d1d5db',
            background: '#f9fafb',
            color: '#374151',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <option value="1h">Last 1h</option>
          <option value="6h">Last 6h</option>
          <option value="24h">Last 24h</option>
          <option value="7d">Last 7d</option>
        </select>

        {/* Refresh button */}
        <button
          onClick={onRefresh}
          style={{
            padding: '6px 12px',
            border: '1px solid #d1d5db',
            background: '#f9fafb',
            color: '#374151',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          Refresh
        </button>

        {/* Export CSV */}
        <button
          onClick={exportCSV}
          style={{
            padding: '6px 12px',
            border: '1px solid #d1d5db',
            background: '#f9fafb',
            color: '#374151',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          Export CSV
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
          {!followLive && (
            <button
              onClick={handleFollowLive}
              style={{
                padding: '6px 12px',
                border: '2px solid #0f62fe',
                background: '#ffffff',
                color: '#0f62fe',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              [ FOLLOW LIVE ]
            </button>
          )}
          <span
            style={{
              padding: '6px 12px',
              fontSize: '12px',
              color: '#6b7280',
            }}
          >
            {filteredEvents.length} events
          </span>
        </div>
      </div>

      {/* Event table */}
      <div
        ref={tableRef}
        onScroll={handleScroll}
        style={{
          maxHeight: '300px',
          overflowY: 'auto',
          border: '1px solid #d1d5db',
          backgroundColor: '#f9fafb',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '13px',
          }}
        >
          <thead
            style={{
              position: 'sticky',
              top: 0,
              backgroundColor: '#e5e7eb',
              zIndex: 10,
            }}
          >
            <tr>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  fontWeight: 600,
                  borderBottom: '2px solid #d1d5db',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                Time
              </th>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  fontWeight: 600,
                  borderBottom: '2px solid #d1d5db',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                Type
              </th>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  fontWeight: 600,
                  borderBottom: '2px solid #d1d5db',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                Severity
              </th>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  fontWeight: 600,
                  borderBottom: '2px solid #d1d5db',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                Source
              </th>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  fontWeight: 600,
                  borderBottom: '2px solid #d1d5db',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                Message
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredEvents.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  style={{
                    padding: '24px',
                    textAlign: 'center',
                    color: '#9ca3af',
                    fontStyle: 'italic',
                  }}
                >
                  No events to display
                </td>
              </tr>
            ) : (
              filteredEvents.map((event) => (
                <tr
                  key={event.id}
                  style={{
                    borderBottom: '1px solid #e5e7eb',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <td
                    style={{
                      padding: '8px 12px',
                      fontFamily: 'Consolas, Monaco, monospace',
                      fontSize: '12px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {new Date(event.timestamp).toLocaleTimeString('en-US', {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td style={{ padding: '8px 12px' }}>
                    <span
                      style={{
                        padding: '2px 6px',
                        borderRadius: '2px',
                        fontSize: '11px',
                        fontWeight: 700,
                        backgroundColor:
                          event.type === 'ALARM'
                            ? '#fee2e2'
                            : event.type === 'ACK'
                              ? '#dbeafe'
                              : event.type === 'RTN'
                                ? '#dcfce7'
                                : event.type === 'FSM_TRANSITION'
                                  ? '#f3e8ff'
                                  : '#f3f4f6',
                        color:
                          event.type === 'ALARM'
                            ? '#991b1b'
                            : event.type === 'ACK'
                              ? '#1e40af'
                              : event.type === 'RTN'
                                ? '#166534'
                                : event.type === 'FSM_TRANSITION'
                                  ? '#6b21a8'
                                  : '#374151',
                      }}
                    >
                      {typeLabels[event.type]}
                    </span>
                  </td>
                  <td style={{ padding: '8px 12px' }}>
                    <span
                      style={{
                        color: severityColors[event.severity],
                        fontWeight: 700,
                        fontSize: '11px',
                      }}
                    >
                      {event.severity}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: '8px 12px',
                      fontFamily: 'Consolas, Monaco, monospace',
                      fontSize: '12px',
                    }}
                  >
                    {event.source}
                  </td>
                  <td
                    style={{
                      padding: '8px 12px',
                      color: '#1f2937',
                    }}
                  >
                    {event.message}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
