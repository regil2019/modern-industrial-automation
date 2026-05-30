import { Injectable } from '@nestjs/common';
import { Alarm, ProcessVariable } from '@scada/types';
import { EventsGateway } from './events.gateway';
import { AlarmEngineService } from './alarm-engine.service';
import { InfluxService } from './influx.service';
import { EventService, ScadaEvent } from './event.service';
import { MqttBridgeService, MqttTagValue } from './mqtt-bridge.service';

@Injectable()
export class SensorService {
  private readings: ProcessVariable[] = [
    { id: 'tank_1', name: 'Tank Level', value: 50, unit: '%', timestamp: Date.now() },
    { id: 'temp_1', name: 'Temperature', value: 25, unit: '°C', timestamp: Date.now() },
  ];

  constructor(
    private readonly eventsGateway: EventsGateway,
    private readonly alarmEngine: AlarmEngineService,
    private readonly influx: InfluxService,
    private readonly eventService: EventService,
    private readonly mqttBridge: MqttBridgeService,
  ) {}

  getReadings(): ProcessVariable[] {
    return this.readings;
  }

  updateReadings(readings: ProcessVariable[]): void {
    this.readings = readings;
    const alarmResult = this.alarmEngine.evaluate(readings);
    this.eventsGateway.emitSensorData(this.readings);
    if (alarmResult.changed) {
      this.eventsGateway.emitAlarmData(alarmResult.alarms);
      // Emit recent events when alarms change
      this.emitRecentEvents();
    }
    this.influx.writeReadings(readings);
    // Publish to MQTT (ISA-100 WirelessHART gateway style)
    this.publishToMqtt(readings);
  }

  getActiveAlarms(): Alarm[] {
    return this.alarmEngine.getActiveAlarms();
  }

  acknowledgeAlarm(alarmId: string, acknowledgedBy: string): Alarm | null {
    const acknowledged = this.alarmEngine.acknowledgeAlarm(alarmId, acknowledgedBy);
    if (acknowledged) {
      this.eventsGateway.emitAlarmData(this.alarmEngine.getActiveAlarms());
      // Emit recent events after ACK
      this.emitRecentEvents();
    }
    return acknowledged;
  }

  /**
   * Get recent events from cache (fast, for realtime)
   */
  getRecentEvents(limit?: number): ScadaEvent[] {
    return this.eventService.getRecentEvents(limit);
  }

  /**
   * Query persisted events from InfluxDB with filters
   */
  async queryEvents(options: Parameters<EventService['getEvents']>[0]): Promise<ScadaEvent[]> {
    return this.eventService.getEvents(options);
  }

  /**
   * Emit recent events via WebSocket (from cache for speed)
   */
  private emitRecentEvents(limit: number = 50): void {
    const events = this.eventService.getRecentEvents(limit);
    // Emit the most recent event individually for real-time updates
    if (events.length > 0) {
      this.eventsGateway.emitEventData(events[0]);
    }
  }

  /**
   * Publish sensor readings to MQTT (ISA-100 WirelessHART Gateway style)
   * Topic: scada/{plantId}/{deviceId}/{tagSuffix}
   */
  private publishToMqtt(readings: ProcessVariable[]): void {
    if (!this.mqttBridge.isMqttConnected()) return;

    // Map generic sensor IDs to industrial ISA-100 tag IDs
    const tagMapping: Record<string, { deviceId: string; suffix: string }> = {
      tank_1: { deviceId: 'TK-101', suffix: 'LEVEL' },
      temp_1: { deviceId: 'TE-101', suffix: 'TEMP' },
      pump_1: { deviceId: 'P-101', suffix: 'RUNNING' },
      valve_in: { deviceId: 'XV-101', suffix: 'ZSO' },
      valve_out: { deviceId: 'XV-102', suffix: 'ZSO' },
    };

    readings.forEach((reading) => {
      const mapping = tagMapping[reading.id];
      if (!mapping) return;

      const tagValue: MqttTagValue = {
        tagId: `${mapping.deviceId}.${mapping.suffix}`,
        value: reading.value,
        timestamp: new Date(reading.timestamp).toISOString(),
        quality: 'GOOD',
        source: 'field',
      };

      this.mqttBridge.publishTag(tagValue, true); // retained = true
    });
  }
}
