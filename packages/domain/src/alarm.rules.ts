/**
 * Industrial Alarm Rules (ISA-18.2 compliant)
 *
 * Regras de alarme configuráveis por tag e severidade
 */

import { IndustrialTag, TagType, TagSuffix } from './industrial.model';

// ============================================
// ALARM SEVERITY
// ============================================

export type AlarmSeverity = 'INFO' | 'WARNING' | 'CRITICAL' | 'EMERGENCY';

// ============================================
// ALARM DIRECTION
// ============================================

export type AlarmDirection = 'HIGH' | 'LOW' | 'BOTH';

// ============================================
// ALARM RULE
// ============================================

export interface AlarmRule {
  ruleId: string;           // Unique identifier
  tagId: string;            // Tag to monitor: "TK-101.LEVEL"
  alarmTagId: string;       // Alarm tag: "TK-101.HH"
  description: string;        // Human readable description
  severity: AlarmSeverity;
  direction: AlarmDirection;
  
  // Thresholds
  setpoint: number;         // Alarm trigger value
  resetpoint?: number;      // Reset hysteresis (deadband)
  
  // Timing
  delayMs: number;          // Anti-spike delay
  
  // Optional metadata
  unit: string;
  category: 'PROCESS' | 'SAFETY' | 'EQUIPMENT' | 'ENVIRONMENTAL';
  operatorAction?: string;   // What should operator do?
  consequences?: string;     // What happens if ignored?
}

// ============================================
// ALARM RULE BUILDER
// ============================================

export const createAlarmRule = (options: {
  tagId: string;
  alarmSuffix: TagSuffix;
  description: string;
  severity: AlarmSeverity;
  direction: AlarmDirection;
  setpoint: number;
  resetpoint?: number;
  delayMs?: number;
  unit?: string;
  category?: AlarmRule['category'];
  operatorAction?: string;
  consequences?: string;
}): AlarmRule => ({
  ruleId: `${options.tagId}.${options.alarmSuffix}.rule`,
  tagId: options.tagId,
  alarmTagId: `${options.tagId.split('.')[0]}.${options.alarmSuffix}`,
  description: options.description,
  severity: options.severity,
  direction: options.direction,
  setpoint: options.setpoint,
  resetpoint: options.resetpoint ?? options.setpoint * 0.98, // 2% hysteresis default
  delayMs: options.delayMs ?? 5000,
  unit: options.unit ?? '',
  category: options.category ?? 'PROCESS',
  operatorAction: options.operatorAction,
  consequences: options.consequences,
});

// ============================================
// PRE-DEFINED ALARM RULES FOR TANK
// ============================================

export const createTankLevelAlarmRules = (tankNum: number): AlarmRule[] => [
  // High-High Level (Emergency)
  createAlarmRule({
    tagId: `TK-${tankNum}.LEVEL`,
    alarmSuffix: 'HH',
    description: `Tank ${tankNum} High-High Level - Risk of overflow`,
    severity: 'EMERGENCY',
    direction: 'HIGH',
    setpoint: 95,
    resetpoint: 92,
    delayMs: 2000,
    unit: '%',
    category: 'SAFETY',
    operatorAction: 'Stop inlet pump, open outlet valve immediately',
    consequences: 'Environmental spill, safety hazard',
  }),
  
  // High Level (Critical)
  createAlarmRule({
    tagId: `TK-${tankNum}.LEVEL`,
    alarmSuffix: 'H',
    description: `Tank ${tankNum} High Level`,
    severity: 'CRITICAL',
    direction: 'HIGH',
    setpoint: 85,
    resetpoint: 82,
    delayMs: 5000,
    unit: '%',
    category: 'PROCESS',
    operatorAction: 'Reduce inlet flow, check outlet pump',
    consequences: 'Possible overflow if trend continues',
  }),
  
  // Low Level (Warning)
  createAlarmRule({
    tagId: `TK-${tankNum}.LEVEL`,
    alarmSuffix: 'L',
    description: `Tank ${tankNum} Low Level`,
    severity: 'WARNING',
    direction: 'LOW',
    setpoint: 20,
    resetpoint: 23,
    delayMs: 5000,
    unit: '%',
    category: 'PROCESS',
    operatorAction: 'Increase inlet flow, check supply',
    consequences: 'Pump cavitation risk if level drops further',
  }),
  
  // Low-Low Level (Critical)
  createAlarmRule({
    tagId: `TK-${tankNum}.LEVEL`,
    alarmSuffix: 'LL',
    description: `Tank ${tankNum} Low-Low Level - Cavitation risk`,
    severity: 'CRITICAL',
    direction: 'LOW',
    setpoint: 10,
    resetpoint: 13,
    delayMs: 2000,
    unit: '%',
    category: 'EQUIPMENT',
    operatorAction: 'STOP outlet pump P-101 IMMEDIATELY',
    consequences: 'Severe pump damage from cavitation',
  }),
];

// ============================================
// PRE-DEFINED ALARM RULES FOR TEMPERATURE
// ============================================

export const createTemperatureAlarmRules = (teNum: number): AlarmRule[] => [
  // High-High Temperature
  createAlarmRule({
    tagId: `TE-${teNum}.TEMP`,
    alarmSuffix: 'HH',
    description: `Temperature ${teNum} High-High - Process damage risk`,
    severity: 'EMERGENCY',
    direction: 'HIGH',
    setpoint: 85,
    resetpoint: 82,
    delayMs: 3000,
    unit: '°C',
    category: 'PROCESS',
    operatorAction: 'Emergency cooling, check heat exchanger',
    consequences: 'Product degradation, equipment damage',
  }),
  
  // High Temperature
  createAlarmRule({
    tagId: `TE-${teNum}.TEMP`,
    alarmSuffix: 'H',
    description: `Temperature ${teNum} High`,
    severity: 'CRITICAL',
    direction: 'HIGH',
    setpoint: 75,
    resetpoint: 72,
    delayMs: 5000,
    unit: '°C',
    category: 'PROCESS',
    operatorAction: 'Check cooling system, reduce heat input',
    consequences: 'Process efficiency loss',
  }),
  
  // Low Temperature
  createAlarmRule({
    tagId: `TE-${teNum}.TEMP`,
    alarmSuffix: 'L',
    description: `Temperature ${teNum} Low`,
    severity: 'WARNING',
    direction: 'LOW',
    setpoint: 15,
    resetpoint: 18,
    delayMs: 10000,
    unit: '°C',
    category: 'PROCESS',
    operatorAction: 'Check heating system',
    consequences: 'Product viscosity increase',
  }),
  
  // Low-Low Temperature
  createAlarmRule({
    tagId: `TE-${teNum}.TEMP`,
    alarmSuffix: 'LL',
    description: `Temperature ${teNum} Low-Low - Freezing risk`,
    severity: 'CRITICAL',
    direction: 'LOW',
    setpoint: 5,
    resetpoint: 8,
    delayMs: 5000,
    unit: '°C',
    category: 'EQUIPMENT',
    operatorAction: 'Emergency heating, check insulation',
    consequences: 'Pipe freezing, equipment damage',
  }),
];

// ============================================
// PRE-DEFINED ALARM RULES FOR PUMP
// ============================================

export const createPumpAlarmRules = (pumpNum: number): AlarmRule[] => [
  // Pump Fault
  {
    ruleId: `P-${pumpNum}.FAULT.rule`,
    tagId: `P-${pumpNum}.STATUS`,
    alarmTagId: `P-${pumpNum}.FAULT`,
    description: `Pump ${pumpNum} Fault - Motor/Mechanical`,
    severity: 'CRITICAL',
    direction: 'HIGH',
    setpoint: 1,  // Digital: 1 = fault
    resetpoint: 0,
    delayMs: 0,   // Immediate
    unit: '',
    category: 'EQUIPMENT',
    operatorAction: 'Switch to standby pump, schedule maintenance',
    consequences: 'Process interruption',
  },
  
  // Cavitation
  {
    ruleId: `P-${pumpNum}.CAVITATION.rule`,
    tagId: `P-${pumpNum}.STATUS`,
    alarmTagId: `P-${pumpNum}.CAVITATION`,
    description: `Pump ${pumpNum} Cavitation Detected`,
    severity: 'EMERGENCY',
    direction: 'HIGH',
    setpoint: 1,
    resetpoint: 0,
    delayMs: 2000,
    unit: '',
    category: 'EQUIPMENT',
    operatorAction: 'STOP pump immediately, check tank level',
    consequences: 'Severe impeller damage within minutes',
  },
];

// ============================================
// DEFAULT ALARM CONFIGURATION
// ============================================

export const createDefaultAlarmConfiguration = (): AlarmRule[] => [
  ...createTankLevelAlarmRules(101),
  ...createTemperatureAlarmRules(101),
  ...createPumpAlarmRules(101),
];

// ============================================
// ALARM RULE UTILITIES
// ============================================

export const getAlarmRulesByDevice = (rules: AlarmRule[], deviceId: string): AlarmRule[] => {
  return rules.filter(rule => rule.tagId.startsWith(deviceId));
};

export const getAlarmRulesBySeverity = (rules: AlarmRule[], severity: AlarmSeverity): AlarmRule[] => {
  return rules.filter(rule => rule.severity === severity);
};

export const getAlarmRulesByCategory = (rules: AlarmRule[], category: AlarmRule['category']): AlarmRule[] => {
  return rules.filter(rule => rule.category === category);
};

// Priority order for alarm sorting (ISA-18.2)
export const severityPriority: Record<AlarmSeverity, number> = {
  EMERGENCY: 0,
  CRITICAL: 1,
  WARNING: 2,
  INFO: 3,
};

export const sortAlarmsByPriority = (rules: AlarmRule[]): AlarmRule[] => {
  return [...rules].sort((a, b) => severityPriority[a.severity] - severityPriority[b.severity]);
};
