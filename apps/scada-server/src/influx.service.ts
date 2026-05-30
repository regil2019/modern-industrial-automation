import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InfluxDB, Point, WriteApi, QueryApi } from '@influxdata/influxdb-client';
import { ProcessVariable } from '@scada/types';
import { ScadaEvent, EventType, EventSeverity } from './event.service';

export interface HistoryPoint {
  time: string;
  tank_1: number;
  temp_1: number;
}

const INFLUX_URL = process.env.INFLUX_URL ?? 'http://localhost:8086';
const INFLUX_TOKEN = process.env.INFLUX_TOKEN ?? 'scada-token';
const INFLUX_ORG = process.env.INFLUX_ORG ?? 'scada-org';
const INFLUX_BUCKET = process.env.INFLUX_BUCKET ?? 'scada-bucket';

@Injectable()
export class InfluxService implements OnModuleDestroy {
  private readonly logger = new Logger(InfluxService.name);
  private readonly writeApi: WriteApi;
  private readonly queryApi: QueryApi;

  constructor() {
    const client = new InfluxDB({ url: INFLUX_URL, token: INFLUX_TOKEN });
    this.writeApi = client.getWriteApi(INFLUX_ORG, INFLUX_BUCKET, 'ms');
    this.queryApi = client.getQueryApi(INFLUX_ORG);
    this.logger.log(`Connected to InfluxDB at ${INFLUX_URL} → ${INFLUX_ORG}/${INFLUX_BUCKET}`);
  }

  writeReadings(readings: ProcessVariable[]): void {
    const points = readings.map((r) =>
      new Point('sensor_reading')
        .tag('sensor_id', r.id)
        .tag('unit', r.unit ?? '')
        .floatField('value', r.value as number)
        .timestamp(new Date(r.timestamp))
    );

    this.writeApi.writePoints(points);
  }

  async queryReadings(range: string): Promise<HistoryPoint[]> {
    const flux = `
      from(bucket: "${INFLUX_BUCKET}")
        |> range(start: ${range})
        |> filter(fn: (r) => r._measurement == "sensor_reading")
        |> filter(fn: (r) => r._field == "value")
        |> filter(fn: (r) => r.sensor_id == "tank_1" or r.sensor_id == "temp_1")
    `;

    const rows: { time: string; sensor_id: string; value: number }[] = [];

    try {
      await new Promise<void>((resolve, reject) => {
        this.queryApi.queryRows(flux, {
          next(row, tableMeta) {
            const obj = tableMeta.toObject(row) as Record<string, unknown>;
            const raw = obj['_time'] as string;
            const timeKey = raw ? raw.substring(0, 19) + 'Z' : '';
            rows.push({
              time: timeKey,
              sensor_id: obj['sensor_id'] as string,
              value: obj['_value'] as number,
            });
          },
          error: (err) => reject(err),
          complete: () => resolve(),
        });
      });
    } catch (err) {
      this.logger.warn(`queryReadings failed: ${(err as Error).message}`);
      return [];
    }

    const merged = new Map<string, Partial<HistoryPoint>>();
    for (const row of rows) {
      const entry = merged.get(row.time) ?? { time: row.time };
      if (row.sensor_id === 'tank_1') entry.tank_1 = row.value;
      if (row.sensor_id === 'temp_1') entry.temp_1 = row.value;
      merged.set(row.time, entry);
    }

    return Array.from(merged.values())
      .filter((p): p is HistoryPoint => p.tank_1 !== undefined && p.temp_1 !== undefined)
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.writeApi.close();
    } catch (e) {
      this.logger.warn('InfluxDB write API close error: ' + e);
    }
  }

  // ==================== EVENT JOURNAL (SOE) ====================

  /**
   * Write an event to the journal (SOE - Sequence of Events)
   */
  writeEvent(event: ScadaEvent): void {
    const point = new Point('events')
      .tag('type', event.type)
      .tag('severity', event.severity)
      .tag('source', event.source)
      .stringField('message', event.message)
      .stringField('event_id', event.id)
      .timestamp(new Date(event.timestamp));

    this.writeApi.writePoint(point);
    this.logger.debug(`Event logged: ${event.type} | ${event.source} | ${event.message}`);
  }

  /**
   * Query events with optional filters
   */
  async queryEvents(options: {
    start?: string;
    end?: string;
    limit?: number;
    type?: EventType;
    severity?: EventSeverity;
    source?: string;
  } = {}): Promise<ScadaEvent[]> {
    const { start = '-1h', end = 'now()', limit = 1000, type, severity, source } = options;

    let flux = `
      from(bucket: "${INFLUX_BUCKET}")
        |> range(start: ${start}, end: ${end})
        |> filter(fn: (r) => r._measurement == "events")
    `;

    if (type) {
      flux += `|> filter(fn: (r) => r.type == "${type}")\n`;
    }
    if (severity) {
      flux += `|> filter(fn: (r) => r.severity == "${severity}")\n`;
    }
    if (source) {
      flux += `|> filter(fn: (r) => r.source == "${source}")\n`;
    }

    flux += `
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> sort(columns: ["_time"], desc: true)
      |> limit(n: ${limit})
    `;

    const events: ScadaEvent[] = [];

    try {
      await new Promise<void>((resolve, reject) => {
        this.queryApi.queryRows(flux, {
          next(row, tableMeta) {
            const obj = tableMeta.toObject(row) as Record<string, unknown>;
            events.push({
              id: (obj['event_id'] as string) || `evt_${Date.now()}`,
              timestamp: (obj['_time'] as string) || new Date().toISOString(),
              type: (obj['type'] as EventType) || 'SYSTEM',
              severity: (obj['severity'] as EventSeverity) || 'INFO',
              source: (obj['source'] as string) || 'unknown',
              message: (obj['message'] as string) || '',
            });
          },
          error: (err) => reject(err),
          complete: () => resolve(),
        });
      });
    } catch (err) {
      this.logger.warn(`queryEvents failed: ${(err as Error).message}`);
      return [];
    }

    return events;
  }
}
