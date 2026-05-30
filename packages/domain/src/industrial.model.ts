/**
 * Industrial Tag Model (ISA-101 / ISA-18.2 compliant)
 *
 * Nomenclatura industrial padrão:
 * - TK-xxx  = Tank (Tanque)
 * - TE-xxx  = Temperature Element (Elemento de temperatura)
 * - P-xxx   = Pump (Bomba)
 * - XV-xxx  = Motorized Valve (Válvula motorizada)
 * - FT-xxx  = Flow Transmitter (Transmissor de caudal)
 * - PT-xxx  = Pressure Transmitter (Transmissor de pressão)
 * - LS-xxx  = Level Switch (Interruptor de nível)
 */

// ============================================
// TAG TYPES
// ============================================

export type TagType = 'TK' | 'TE' | 'P' | 'XV' | 'FT' | 'PT' | 'LS';

export type TagSuffix =
  // Analog values
  | 'LEVEL' | 'TEMP' | 'PRESSURE' | 'FLOW' | 'POSITION' | 'SPEED' | 'VOLTAGE' | 'CURRENT' | 'POWER'
  // Digital states
  | 'STATUS' | 'CMD' | 'RUN' | 'STOP' | 'AUTO' | 'MANUAL' | 'FAULT'
  // Alarms
  | 'HH' | 'H' | 'L' | 'LL' | 'ALARM'
  // Valve specific
  | 'ZSO' | 'ZSC' | 'OPENING' | 'CLOSING'
  // Pump specific
  | 'RUNNING' | 'STARTING' | 'STOPPING' | 'CAVITATION'
  // Calculated
  | 'SETPOINT' | 'PV' | 'SP' | 'CV';

// ============================================
// INDUSTRIAL TAG
// ============================================

export interface IndustrialTag {
  tagId: string;           // Full tag: "TK-101.LEVEL"
  deviceId: string;        // Device: "TK-101"
  type: TagType;           // "TK"
  unitNumber: number;      // 101
  suffix: TagSuffix;       // "LEVEL"
  description: string;     // "Tank 101 Level"
  unit: string;            // "%", "°C", "bar", etc.
  dataType: 'analog' | 'digital' | 'integer';
  minValue?: number;
  maxValue?: number;
}

// ============================================
// PROCESS AREA
// ============================================

export interface ProcessArea {
  areaId: string;          // "TANK_FARM_A"
  name: string;            // "Tank Farm Area A"
  description: string;
  devices: IndustrialDevice[];
}

// ============================================
// INDUSTRIAL DEVICE
// ============================================

export interface IndustrialDevice {
  deviceId: string;        // "TK-101"
  type: TagType;           // "TK"
  unitNumber: number;      // 101
  name: string;            // "Tank 101"
  description: string;
  location: string;        // "Process Area A"
  tags: IndustrialTag[];
}

// ============================================
// PRE-DEFINED DEVICE TEMPLATES
// ============================================

export const TankTemplate = (unitNum: number): IndustrialDevice => ({
  deviceId: `TK-${unitNum}`,
  type: 'TK',
  unitNumber: unitNum,
  name: `Tank ${unitNum}`,
  description: `Process Tank ${unitNum}`,
  location: 'TANK_FARM',
  tags: [
    { tagId: `TK-${unitNum}.LEVEL`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'LEVEL', description: `Tank ${unitNum} Level`, unit: '%', dataType: 'analog', minValue: 0, maxValue: 100 },
    { tagId: `TK-${unitNum}.HH`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'HH', description: `Tank ${unitNum} High-High Level`, unit: '', dataType: 'digital' },
    { tagId: `TK-${unitNum}.H`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'H', description: `Tank ${unitNum} High Level`, unit: '', dataType: 'digital' },
    { tagId: `TK-${unitNum}.L`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'L', description: `Tank ${unitNum} Low Level`, unit: '', dataType: 'digital' },
    { tagId: `TK-${unitNum}.LL`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'LL', description: `Tank ${unitNum} Low-Low Level`, unit: '', dataType: 'digital' },
    { tagId: `TK-${unitNum}.TEMP`, deviceId: `TK-${unitNum}`, type: 'TK', unitNumber: unitNum, suffix: 'TEMP', description: `Tank ${unitNum} Temperature`, unit: '°C', dataType: 'analog', minValue: -20, maxValue: 150 },
  ],
});

export const PumpTemplate = (unitNum: number): IndustrialDevice => ({
  deviceId: `P-${unitNum}`,
  type: 'P',
  unitNumber: unitNum,
  name: `Pump ${unitNum}`,
  description: `Centrifugal Pump ${unitNum}`,
  location: 'PUMP_STATION',
  tags: [
    { tagId: `P-${unitNum}.STATUS`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'STATUS', description: `Pump ${unitNum} Status`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.CMD`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'CMD', description: `Pump ${unitNum} Command`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.RUNNING`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'RUNNING', description: `Pump ${unitNum} Running`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.STARTING`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'STARTING', description: `Pump ${unitNum} Starting`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.STOPPING`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'STOPPING', description: `Pump ${unitNum} Stopping`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.FAULT`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'FAULT', description: `Pump ${unitNum} Fault`, unit: '', dataType: 'digital' },
    { tagId: `P-${unitNum}.CURRENT`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'CURRENT', description: `Pump ${unitNum} Motor Current`, unit: 'A', dataType: 'analog', minValue: 0, maxValue: 100 },
    { tagId: `P-${unitNum}.CAVITATION`, deviceId: `P-${unitNum}`, type: 'P', unitNumber: unitNum, suffix: 'CAVITATION', description: `Pump ${unitNum} Cavitation Alarm`, unit: '', dataType: 'digital' },
  ],
});

export const ValveTemplate = (unitNum: number): IndustrialDevice => ({
  deviceId: `XV-${unitNum}`,
  type: 'XV',
  unitNumber: unitNum,
  name: `Valve ${unitNum}`,
  description: `Motorized On-Off Valve ${unitNum}`,
  location: 'VALVE_MANIFOLD',
  tags: [
    { tagId: `XV-${unitNum}.POSITION`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'POSITION', description: `Valve ${unitNum} Position`, unit: '%', dataType: 'analog', minValue: 0, maxValue: 100 },
    { tagId: `XV-${unitNum}.CMD`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'CMD', description: `Valve ${unitNum} Command`, unit: '', dataType: 'digital' },
    { tagId: `XV-${unitNum}.ZSO`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'ZSO', description: `Valve ${unitNum} Limit Switch Open`, unit: '', dataType: 'digital' },
    { tagId: `XV-${unitNum}.ZSC`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'ZSC', description: `Valve ${unitNum} Limit Switch Closed`, unit: '', dataType: 'digital' },
    { tagId: `XV-${unitNum}.OPENING`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'OPENING', description: `Valve ${unitNum} Opening`, unit: '', dataType: 'digital' },
    { tagId: `XV-${unitNum}.CLOSING`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'CLOSING', description: `Valve ${unitNum} Closing`, unit: '', dataType: 'digital' },
    { tagId: `XV-${unitNum}.FAULT`, deviceId: `XV-${unitNum}`, type: 'XV', unitNumber: unitNum, suffix: 'FAULT', description: `Valve ${unitNum} Fault/Stall`, unit: '', dataType: 'digital' },
  ],
});

export const TemperatureElementTemplate = (unitNum: number): IndustrialDevice => ({
  deviceId: `TE-${unitNum}`,
  type: 'TE',
  unitNumber: unitNum,
  name: `Temperature Element ${unitNum}`,
  description: `RTD Temperature Sensor ${unitNum}`,
  location: 'PROCESS_AREA',
  tags: [
    { tagId: `TE-${unitNum}.TEMP`, deviceId: `TE-${unitNum}`, type: 'TE', unitNumber: unitNum, suffix: 'TEMP', description: `Temperature ${unitNum}`, unit: '°C', dataType: 'analog', minValue: -50, maxValue: 200 },
    { tagId: `TE-${unitNum}.HH`, deviceId: `TE-${unitNum}`, type: 'TE', unitNumber: unitNum, suffix: 'HH', description: `Temperature ${unitNum} High-High`, unit: '', dataType: 'digital' },
    { tagId: `TE-${unitNum}.H`, deviceId: `TE-${unitNum}`, type: 'TE', unitNumber: unitNum, suffix: 'H', description: `Temperature ${unitNum} High`, unit: '', dataType: 'digital' },
    { tagId: `TE-${unitNum}.L`, deviceId: `TE-${unitNum}`, type: 'TE', unitNumber: unitNum, suffix: 'L', description: `Temperature ${unitNum} Low`, unit: '', dataType: 'digital' },
    { tagId: `TE-${unitNum}.LL`, deviceId: `TE-${unitNum}`, type: 'TE', unitNumber: unitNum, suffix: 'LL', description: `Temperature ${unitNum} Low-Low`, unit: '', dataType: 'digital' },
  ],
});

// ============================================
// DEFAULT PLANT CONFIGURATION
// ============================================

export const createDefaultPlant = (): ProcessArea => ({
  areaId: 'PLANT_01',
  name: 'Process Plant Unit 01',
  description: 'Primary processing unit with tank, pump, and valves',
  devices: [
    TankTemplate(101),
    PumpTemplate(101),
    ValveTemplate(101),
    ValveTemplate(102),
    TemperatureElementTemplate(101),
  ],
});

// ============================================
// TAG UTILITIES
// ============================================

export const parseTagId = (tagId: string): { deviceId: string; suffix: string } | null => {
  const parts = tagId.split('.');
  if (parts.length !== 2) return null;
  return { deviceId: parts[0], suffix: parts[1] };
};

export const getTagType = (deviceId: string): TagType | null => {
  const match = deviceId.match(/^([A-Z]+)-\d+$/);
  return (match?.[1] as TagType) || null;
};

export const getUnitNumber = (deviceId: string): number | null => {
  const match = deviceId.match(/^(?:[A-Z]+)-(\d+)$/);
  return match ? parseInt(match[1], 10) : null;
};
