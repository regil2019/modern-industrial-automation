/**
 * Modbus TCP Types and Interfaces
 * ISA-100 / Modbus Integration
 */

export interface ModbusConnectionConfig {
  id: string;           // "PLC-101"
  name: string;         // "Tank 101 Controller"
  host: string;         // "192.168.1.10"
  port: number;         // 502 (default Modbus TCP)
  unitId: number;       // Modbus unit ID (1-247)
  timeoutMs: number;    // Connection timeout
  retryIntervalMs: number;  // Retry interval on failure
  enabled: boolean;
}

export interface ModbusTagMapping {
  tagId: string;        // ISA-100 tag: "TK-101.LEVEL"
  plcId: string;        // Which PLC: "PLC-101"
  address: number;      // Modbus address
  dataType: 'coil' | 'holdingRegister' | 'inputRegister' | 'discreteInput';
  modbusFunction: 1 | 2 | 3 | 4;  // FC1, FC2, FC3, FC4
  scale?: {
    factor: number;     // Multiply raw value (e.g., 0.01 for 4520 → 45.20)
    offset: number;     // Add offset after scaling
  };
  format: 'uint16' | 'int16' | 'uint32' | 'int32' | 'float32' | 'bool';
  description: string;
  readonly: boolean;  // Can write to this tag?
}

export interface ModbusReadResult {
  tagId: string;
  rawValue: number | boolean;
  scaledValue: number | boolean;
  quality: 'GOOD' | 'UNCERTAIN' | 'BAD';
  timestamp: string;
  error?: string;
}

export interface ModbusWriteRequest {
  tagId: string;
  value: number | boolean;
  requestedBy: string;
  priority: 'low' | 'normal' | 'high' | 'emergency';
}

export interface ModbusWriteResult {
  tagId: string;
  success: boolean;
  previousValue?: number | boolean;
  error?: string;
}

export interface ModbusConnectionStatus {
  id: string;
  name: string;
  host: string;
  port: number;
  connected: boolean;
  lastError?: string;
  lastConnectedAt?: string;
  lastDisconnectedAt?: string;
  readCount: number;
  writeCount: number;
  errorCount: number;
}

export interface ModbusPollingConfig {
  enabled: boolean;
  intervalMs: number;       // Default 1000ms
  coilBatchSize: number;    // Read N coils per request
  registerBatchSize: number; // Read N registers per request
}

// Pre-defined PLC configurations for our 10-tank system
export const DefaultPLCConfigs: ModbusConnectionConfig[] = [
  // Each PLC controls 2-3 tanks (typical industrial setup)
  {
    id: 'PLC-101',
    name: 'Tank Farm Controller 1 (Units 101-103)',
    host: process.env.PLC_101_HOST || 'plc-simulator',
    port: parseInt(process.env.PLC_101_PORT || '502'),
    unitId: 1,
    timeoutMs: 5000,
    retryIntervalMs: 10000,
    enabled: true,
  },
  {
    id: 'PLC-102',
    name: 'Tank Farm Controller 2 (Units 104-106)',
    host: process.env.PLC_102_HOST || 'plc-simulator',
    port: parseInt(process.env.PLC_102_PORT || '502'),
    unitId: 2,
    timeoutMs: 5000,
    retryIntervalMs: 10000,
    enabled: true,
  },
  {
    id: 'PLC-103',
    name: 'Tank Farm Controller 3 (Units 107-109)',
    host: process.env.PLC_103_HOST || 'plc-simulator',
    port: parseInt(process.env.PLC_103_PORT || '502'),
    unitId: 3,
    timeoutMs: 5000,
    retryIntervalMs: 10000,
    enabled: true,
  },
  {
    id: 'PLC-104',
    name: 'Tank Farm Controller 4 (Unit 110)',
    host: process.env.PLC_104_HOST || 'plc-simulator',
    port: parseInt(process.env.PLC_104_PORT || '502'),
    unitId: 4,
    timeoutMs: 5000,
    retryIntervalMs: 10000,
    enabled: true,
  },
];

// Generate tag mappings for all 10 tanks
export function generateModbusTagMappings(): ModbusTagMapping[] {
  const mappings: ModbusTagMapping[] = [];

  // Each tank uses ~20 Modbus addresses
  // Holding Registers (HR) for analog values
  // Coils for digital states

  for (let unitNum = 101; unitNum <= 110; unitNum++) {
    const plcId = unitNum <= 103 ? 'PLC-101' :
                  unitNum <= 106 ? 'PLC-102' :
                  unitNum <= 109 ? 'PLC-103' : 'PLC-104';

    const baseAddr = ((unitNum - 101) % 3) * 20;  // 0, 20, 40 per PLC

    // === TANK (TK) - Holding Registers ===
    // HR100: Level (0-10000 = 0-100.00%)
    mappings.push({
      tagId: `TK-${unitNum}.LEVEL`,
      plcId,
      address: 100 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 0.01, offset: 0 },
      format: 'uint16',
      description: `Tank ${unitNum} Level (0-100%)`,
      readonly: true,
    });

    // HR101: Temperature (0-4000 = 0-40.00°C)
    mappings.push({
      tagId: `TK-${unitNum}.TEMP`,
      plcId,
      address: 101 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 0.01, offset: 0 },
      format: 'int16',
      description: `Tank ${unitNum} Temperature (°C)`,
      readonly: true,
    });

    // HR102: Pressure (0-10000 = 0-10.00 bar)
    mappings.push({
      tagId: `TK-${unitNum}.PRESSURE`,
      plcId,
      address: 102 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 0.001, offset: 0 },
      format: 'uint16',
      description: `Tank ${unitNum} Pressure (bar)`,
      readonly: true,
    });

    // === PUMP (P) - Coils & HR ===
    // Coil 0: Pump Running (0=STOPPED, 1=RUNNING)
    mappings.push({
      tagId: `P-${unitNum}.RUNNING`,
      plcId,
      address: baseAddr,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Pump ${unitNum} Running Status`,
      readonly: true,
    });

    // Coil 1: Pump Command (WRITE)
    mappings.push({
      tagId: `P-${unitNum}.CMD`,
      plcId,
      address: baseAddr + 1,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Pump ${unitNum} Command (START/STOP)`,
      readonly: false,
    });

    // HR103: Pump Runtime (seconds)
    mappings.push({
      tagId: `P-${unitNum}.RUNTIME`,
      plcId,
      address: 103 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      format: 'uint32',
      description: `Pump ${unitNum} Runtime (seconds)`,
      readonly: true,
    });

    // HR105: Motor Current (0-10000 = 0-100.00 A)
    mappings.push({
      tagId: `P-${unitNum}.CURRENT`,
      plcId,
      address: 105 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 0.01, offset: 0 },
      format: 'uint16',
      description: `Pump ${unitNum} Motor Current (A)`,
      readonly: true,
    });

    // === VALVES (XV) - Coils ===
    // XV-A (Inlet)
    // Coil 2: ZSO (Limit Switch Open)
    mappings.push({
      tagId: `XV-${unitNum}A.ZSO`,
      plcId,
      address: baseAddr + 2,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}A Limit Switch Open`,
      readonly: true,
    });

    // Coil 3: ZSC (Limit Switch Closed)
    mappings.push({
      tagId: `XV-${unitNum}A.ZSC`,
      plcId,
      address: baseAddr + 3,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}A Limit Switch Closed`,
      readonly: true,
    });

    // Coil 4: CMD (WRITE - Open/Close)
    mappings.push({
      tagId: `XV-${unitNum}A.CMD`,
      plcId,
      address: baseAddr + 4,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}A Command (OPEN/CLOSE)`,
      readonly: false,
    });

    // XV-B (Outlet)
    // Coil 5: ZSO
    mappings.push({
      tagId: `XV-${unitNum}B.ZSO`,
      plcId,
      address: baseAddr + 5,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}B Limit Switch Open`,
      readonly: true,
    });

    // Coil 6: ZSC
    mappings.push({
      tagId: `XV-${unitNum}B.ZSC`,
      plcId,
      address: baseAddr + 6,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}B Limit Switch Closed`,
      readonly: true,
    });

    // Coil 7: CMD (WRITE)
    mappings.push({
      tagId: `XV-${unitNum}B.CMD`,
      plcId,
      address: baseAddr + 7,
      dataType: 'coil',
      modbusFunction: 1,
      format: 'bool',
      description: `Valve ${unitNum}B Command (OPEN/CLOSE)`,
      readonly: false,
    });

    // HR106: Valve A Position (0-100%)
    mappings.push({
      tagId: `XV-${unitNum}A.POSITION`,
      plcId,
      address: 106 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 1, offset: 0 },
      format: 'uint16',
      description: `Valve ${unitNum}A Position (%)`,
      readonly: true,
    });

    // HR107: Valve B Position (0-100%)
    mappings.push({
      tagId: `XV-${unitNum}B.POSITION`,
      plcId,
      address: 107 + baseAddr,
      dataType: 'holdingRegister',
      modbusFunction: 3,
      scale: { factor: 1, offset: 0 },
      format: 'uint16',
      description: `Valve ${unitNum}B Position (%)`,
      readonly: true,
    });
  }

  return mappings;
}
