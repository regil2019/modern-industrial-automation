import { Injectable } from '@nestjs/common';
import { InfluxService } from './influx.service';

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

@Injectable()
export class EventService {
  // In-memory cache for recent events (fallback + quick access)
  private recentEvents: ScadaEvent[] = [];
  private maxCacheSize = 1000;

  constructor(private readonly influxService: InfluxService) {}

  /**
   * Log a new event to the journal (persisted to InfluxDB)
   */
  logEvent(event: Omit<ScadaEvent, 'id' | 'timestamp'>): ScadaEvent {
    const newEvent: ScadaEvent = {
      ...event,
      id: this.generateEventId(),
      timestamp: new Date().toISOString(),
    };

    // Persist to InfluxDB (primary storage)
    this.influxService.writeEvent(newEvent);

    // Update in-memory cache for quick access
    this.recentEvents.unshift(newEvent);
    if (this.recentEvents.length > this.maxCacheSize) {
      this.recentEvents = this.recentEvents.slice(0, this.maxCacheSize);
    }

    return newEvent;
  }

  /**
   * Get events from InfluxDB with optional filters (fallback to cache)
   */
  async getEvents(options: {
    limit?: number;
    start?: string;
    end?: string;
    type?: EventType;
    severity?: EventSeverity;
    source?: string;
  } = {}): Promise<ScadaEvent[]> {
    try {
      // Query from InfluxDB for persistence
      const events = await this.influxService.queryEvents({
        start: options.start ?? '-24h',
        end: options.end ?? 'now()',
        limit: options.limit ?? 1000,
        type: options.type,
        severity: options.severity,
        source: options.source,
      });
      // If InfluxDB returns data, use it
      if (events.length > 0) {
        return events;
      }
    } catch (err) {
      // InfluxDB failed, use in-memory cache
    }
    // Fallback: return from in-memory cache
    return this.getRecentEvents(options.limit ?? 100);
  }

  /**
   * Get recent events from cache (fast, for realtime)
   */
  getRecentEvents(limit?: number): ScadaEvent[] {
    if (limit && limit > 0) {
      return this.recentEvents.slice(0, limit);
    }
    return [...this.recentEvents];
  }

  /**
   * Get event count (estimate from cache)
   */
  getRecentEventCount(): number {
    return this.recentEvents.length;
  }

  /**
   * Clear cache (useful for testing)
   */
  clearCache(): void {
    this.recentEvents = [];
  }

  /**
   * Generate unique event ID
   */
  private generateEventId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
