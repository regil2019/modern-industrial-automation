import type { Alarm, AlarmSeverity, AlarmState } from '@scada/types';

type PriorityScore = number;

/**
 * Priority order (highest to lowest):
 * ACTIVE_UNACK CRITICAL
 * ACTIVE_UNACK WARNING
 * ACTIVE_UNACK INFO
 * ACTIVE_ACK CRITICAL
 * ACTIVE_ACK WARNING
 * ACTIVE_ACK INFO
 * RETURN_TO_NORMAL
 * PENDING
 * NORMAL
 */
const STATE_PRIORITY: Record<AlarmState, number> = {
  ACTIVE_UNACK: 100,
  ACTIVE_ACK: 80,
  RETURN_TO_NORMAL: 60,
  PENDING: 40,
  NORMAL: 0,
};

const SEVERITY_PRIORITY: Record<AlarmSeverity, number> = {
  CRITICAL: 30,
  WARNING: 20,
  INFO: 10,
};

/**
 * Calculate priority score for an alarm
 * Higher score = higher priority
 */
function getPriorityScore(alarm: Alarm): PriorityScore {
  const stateScore = STATE_PRIORITY[alarm.state];
  const severityScore = SEVERITY_PRIORITY[alarm.severity];
  return stateScore + severityScore;
}

/**
 * Sort alarms by priority (highest first), then by timestamp (newest first)
 * Pure function - no mutation
 */
export function sortAlarms(alarms: Alarm[]): Alarm[] {
  return [...alarms].sort((a, b) => {
    const priorityA = getPriorityScore(a);
    const priorityB = getPriorityScore(b);

    if (priorityA !== priorityB) {
      return priorityB - priorityA; // Higher priority first
    }

    // Same priority: newest first
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    return timeB - timeA;
  });
}

/**
 * Get the highest priority alarm currently active
 * Ignores NORMAL alarms
 * Returns null if no active alarms
 */
export function getHighestPriorityAlarm(alarms: Alarm[]): Alarm | null {
  const activeAlarms = alarms.filter((alarm) => alarm.state !== 'NORMAL');

  if (activeAlarms.length === 0) {
    return null;
  }

  const sorted = sortAlarms(activeAlarms);
  return sorted[0] ?? null;
}

/**
 * Get alarm counters for dashboard
 * Counts only ACTIVE_UNACK and ACTIVE_ACK alarms
 */
export function getAlarmCounters(alarms: Alarm[]): {
  critical: number;
  warning: number;
  info: number;
  unacked: number;
} {
  const activeAlarms = alarms.filter(
    (alarm) => alarm.state === 'ACTIVE_UNACK' || alarm.state === 'ACTIVE_ACK'
  );

  return {
    critical: activeAlarms.filter((a) => a.severity === 'CRITICAL').length,
    warning: activeAlarms.filter((a) => a.severity === 'WARNING').length,
    info: activeAlarms.filter((a) => a.severity === 'INFO').length,
    unacked: activeAlarms.filter((a) => a.state === 'ACTIVE_UNACK').length,
  };
}

/**
 * Detect alarm flood condition
 * Industrial rule: > 10 alarm events within 10 seconds
 */
export function detectAlarmFlood(
  alarms: Alarm[],
  windowMs: number = 10000,
  threshold: number = 10
): { active: boolean; count: number } {
  const now = Date.now();
  const windowStart = now - windowMs;

  // Count alarm events within the time window
  // Use pendingSince for PENDING alarms, or timestamp for others
  const recentEvents = alarms.filter((alarm) => {
    const eventTime =
      alarm.pendingSince ?? new Date(alarm.timestamp).getTime();
    return eventTime >= windowStart && eventTime <= now;
  });

  const count = recentEvents.length;

  return {
    active: count > threshold,
    count,
  };
}
