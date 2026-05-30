import { Injectable } from '@nestjs/common';
import { Alarm, AlarmSeverity, AlarmState, ProcessVariable } from '@scada/types';
import { EventService, EventType, EventSeverity } from './event.service';

type AlarmDirection = 'high' | 'low';

type AlarmConfig = {
  limit: number;
  reset: number;
  severity: AlarmSeverity;
  delayMs: number;
};

type TagAlarmConfig = {
  high?: AlarmConfig;
  low?: AlarmConfig;
};

type AlarmDefinitions = Record<string, TagAlarmConfig>;

interface AlarmRuntimeState {
  state: AlarmState;
  severity: AlarmSeverity;
  pendingSince: number | null;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  returnedToNormalAt: string | null;
  timestamp: string;
  message: string;
}

type EvaluateResult = {
  alarms: Alarm[];
  changed: boolean;
};

const ALARM_DEFINITIONS: AlarmDefinitions = {
  temp_1: {
    high: {
      limit: 80,
      reset: 75,
      severity: 'CRITICAL',
      delayMs: 5000,
    },
  },
  tank_1: {
    low: {
      limit: 15,
      reset: 20,
      severity: 'WARNING',
      delayMs: 3000,
    },
    high: {
      limit: 85,
      reset: 80,
      severity: 'WARNING',
      delayMs: 2000,
    },
  },
};

function getAlarmKey(tag: string, direction: AlarmDirection): string {
  return `alarm_${tag}_${direction}`;
}

function buildMessage(reading: ProcessVariable, direction: AlarmDirection, severity: AlarmSeverity): string {
  const relation = direction === 'high' ? 'above' : 'below';
  return `${reading.name} ${relation} ${severity.toLowerCase()} limit (${reading.value}${reading.unit})`;
}

function isConditionMet(value: number, direction: AlarmDirection, limit: number): boolean {
  return direction === 'high' ? value >= limit : value <= limit;
}

function isResetConditionMet(value: number, direction: AlarmDirection, reset: number): boolean {
  return direction === 'high' ? value <= reset : value >= reset;
}

@Injectable()
export class AlarmEngineService {
  private runtimeStates = new Map<string, AlarmRuntimeState>();

  constructor(private readonly eventService: EventService) {}

  evaluate(readings: ProcessVariable[]): EvaluateResult {
    const now = Date.now();
    const nowIso = new Date().toISOString();
    let changed = false;
    const emittedAlarms: Alarm[] = [];

    for (const reading of readings) {
      const tag = reading.id;
      const tagConfig = ALARM_DEFINITIONS[tag];

      if (!tagConfig) {
        continue;
      }

      for (const direction of ['high', 'low'] as const) {
        const config = tagConfig[direction];
        if (!config) {
          continue;
        }

        const key = getAlarmKey(tag, direction);
        const runtime = this.runtimeStates.get(key);
        const conditionMet = isConditionMet(reading.value, direction, config.limit);
        const resetMet = isResetConditionMet(reading.value, direction, config.reset);

        if (!runtime) {
          if (conditionMet) {
            const newState: AlarmRuntimeState = {
              state: 'PENDING',
              severity: config.severity,
              pendingSince: now,
              acknowledgedAt: null,
              acknowledgedBy: null,
              returnedToNormalAt: null,
              timestamp: nowIso,
              message: buildMessage(reading, direction, config.severity),
            };
            this.runtimeStates.set(key, newState);
            changed = true;
            // Event: Alarm entered PENDING
            this.eventService.logEvent({
              type: 'ALARM',
              severity: this.mapSeverity(config.severity),
              source: tag,
              message: `${reading.name} alarm PENDING (${direction} limit: ${config.limit}${reading.unit})`,
            });
          }
          continue;
        }

        const prevState = runtime.state;
        const newRuntime = this.transitionFsm(runtime, config, now, nowIso, conditionMet, resetMet, reading, direction);

        if (newRuntime.state !== runtime.state || newRuntime.acknowledgedAt !== runtime.acknowledgedAt) {
          changed = true;
          // Emit events for significant state transitions
          this.emitTransitionEvent(tag, reading.name, prevState, newRuntime.state, config.severity, direction, reading.unit);
        }

        this.runtimeStates.set(key, newRuntime);

        if (newRuntime.state !== 'NORMAL') {
          emittedAlarms.push(this.toAlarm(key, tag, newRuntime));
        }
      }
    }

    return { alarms: emittedAlarms, changed };
  }

  private emitTransitionEvent(
    tag: string,
    name: string,
    fromState: AlarmState,
    toState: AlarmState,
    severity: AlarmSeverity,
    direction: AlarmDirection,
    unit: string,
  ): void {
    // PENDING -> ACTIVE_UNACK: New active alarm
    if (fromState === 'PENDING' && toState === 'ACTIVE_UNACK') {
      this.eventService.logEvent({
        type: 'ALARM',
        severity: this.mapSeverity(severity),
        source: tag,
        message: `${name} alarm ACTIVE_UNACK (${direction} limit exceeded)`,
      });
      return;
    }

    // ACTIVE_UNACK -> RETURN_TO_NORMAL or ACTIVE_ACK -> RETURN_TO_NORMAL
    if ((fromState === 'ACTIVE_UNACK' || fromState === 'ACTIVE_ACK') && toState === 'RETURN_TO_NORMAL') {
      this.eventService.logEvent({
        type: 'RTN',
        severity: 'INFO',
        source: tag,
        message: `${name} returned to normal`,
      });
      return;
    }

    // RETURN_TO_NORMAL -> NORMAL: Alarm cleared
    if (fromState === 'RETURN_TO_NORMAL' && toState === 'NORMAL') {
      this.eventService.logEvent({
        type: 'SYSTEM',
        severity: 'INFO',
        source: tag,
        message: `${name} alarm cleared`,
      });
    }
  }

  private transitionFsm(
    runtime: AlarmRuntimeState,
    config: AlarmConfig,
    now: number,
    nowIso: string,
    conditionMet: boolean,
    resetMet: boolean,
    reading: ProcessVariable,
    direction: AlarmDirection,
  ): AlarmRuntimeState {
    const message = buildMessage(reading, direction, config.severity);

    switch (runtime.state) {
      case 'NORMAL': {
        if (conditionMet) {
          return {
            ...runtime,
            state: 'PENDING',
            severity: config.severity,
            pendingSince: now,
            timestamp: nowIso,
            message,
          };
        }
        return { ...runtime, message };
      }

      case 'PENDING': {
        if (!conditionMet) {
          return {
            ...runtime,
            state: 'NORMAL',
            pendingSince: null,
            timestamp: nowIso,
            message,
          };
        }

        const elapsed = runtime.pendingSince !== null ? now - runtime.pendingSince : 0;
        if (elapsed >= config.delayMs) {
          return {
            ...runtime,
            state: 'ACTIVE_UNACK',
            timestamp: nowIso,
            message,
          };
        }
        return { ...runtime, message };
      }

      case 'ACTIVE_UNACK': {
        if (resetMet) {
          return {
            ...runtime,
            state: 'RETURN_TO_NORMAL',
            returnedToNormalAt: nowIso,
            timestamp: nowIso,
            message,
          };
        }
        return { ...runtime, message };
      }

      case 'ACTIVE_ACK': {
        if (resetMet) {
          return {
            ...runtime,
            state: 'RETURN_TO_NORMAL',
            returnedToNormalAt: nowIso,
            timestamp: nowIso,
            message,
          };
        }
        return { ...runtime, message };
      }

      case 'RETURN_TO_NORMAL': {
        return {
          ...runtime,
          state: 'NORMAL',
          pendingSince: null,
          acknowledgedAt: null,
          acknowledgedBy: null,
          returnedToNormalAt: null,
          timestamp: nowIso,
          message,
        };
      }

      default:
        return runtime;
    }
  }

  acknowledgeAlarm(alarmId: string, acknowledgedBy: string): Alarm | null {
    const runtime = this.runtimeStates.get(alarmId);
    if (!runtime || runtime.state !== 'ACTIVE_UNACK') {
      return null;
    }

    const nowIso = new Date().toISOString();
    const updated: AlarmRuntimeState = {
      ...runtime,
      state: 'ACTIVE_ACK',
      acknowledgedAt: nowIso,
      acknowledgedBy,
    };
    this.runtimeStates.set(alarmId, updated);

    const [_, tag] = alarmId.split('_');
    const alarm = this.toAlarm(alarmId, tag, updated);

    // Event: Alarm acknowledged
    this.eventService.logEvent({
      type: 'ACK',
      severity: 'INFO',
      source: tag,
      message: `Operator ${acknowledgedBy} ACKED ${runtime.severity} alarm on ${tag}`,
    });

    return alarm;
  }

  private mapSeverity(severity: AlarmSeverity): EventSeverity {
    return severity; // Maps directly since they match
  }

  getActiveAlarms(): Alarm[] {
    const alarms: Alarm[] = [];
    for (const [key, runtime] of this.runtimeStates) {
      if (runtime.state !== 'NORMAL') {
        const [_, tag] = key.split('_');
        alarms.push(this.toAlarm(key, tag, runtime));
      }
    }
    return alarms;
  }

  private toAlarm(id: string, tag: string, runtime: AlarmRuntimeState): Alarm {
    return {
      id,
      tag,
      message: runtime.message,
      severity: runtime.severity,
      state: runtime.state,
      timestamp: runtime.timestamp,
      acknowledged: runtime.state === 'ACTIVE_ACK',
      acknowledgedAt: runtime.acknowledgedAt ?? undefined,
      acknowledgedBy: runtime.acknowledgedBy ?? undefined,
      pendingSince: runtime.pendingSince ?? undefined,
      returnedToNormalAt: runtime.returnedToNormalAt ?? undefined,
    };
  }
}
