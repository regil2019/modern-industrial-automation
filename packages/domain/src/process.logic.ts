/**
 * Industrial Process Logic (Finite State Machines)
 *
 * FSM para equipamentos industriais: bombas, válvulas, tanques
 */

import { IndustrialDevice, parseTagId } from './industrial.model';

// ============================================
// PUMP FSM
// ============================================

export type PumpState = 'STOPPED' | 'STARTING' | 'RUNNING' | 'STOPPING' | 'FAULT';

export interface PumpFSM {
  state: PumpState;
  previousState: PumpState;
  runTime: number;          // Total run time (ms)
  startCount: number;       // Number of starts
  lastStartTime?: number;   // Timestamp of last start
  faultReason?: string;     // Reason for fault state
}

export interface PumpCommand {
  type: 'START' | 'STOP' | 'RESET_FAULT';
  requestedBy: string;
  timestamp: number;
}

export const createPumpFSM = (): PumpFSM => ({
  state: 'STOPPED',
  previousState: 'STOPPED',
  runTime: 0,
  startCount: 0,
});

export const transitionPumpFSM = (
  fsm: PumpFSM,
  command: PumpCommand,
  currentTime: number,
  interlocks: {
    inletValveOpen: boolean;
    outletValveOpen: boolean;
    tankLevel: number;
    motorCurrent: number;
  }
): PumpFSM => {
  const newFSM = { ...fsm, previousState: fsm.state };

  switch (fsm.state) {
    case 'STOPPED':
      if (command.type === 'START') {
        // Check interlocks
        if (interlocks.tankLevel < 10) {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'CAVITATION: Tank level too low';
          return newFSM;
        }
        if (!interlocks.outletValveOpen) {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'SAFETY: Outlet valve closed';
          return newFSM;
        }
        
        newFSM.state = 'STARTING';
        newFSM.lastStartTime = currentTime;
        newFSM.startCount++;
      }
      break;

    case 'STARTING':
      // Transition to RUNNING after start sequence (simulated 3 seconds)
      if (fsm.lastStartTime && currentTime - fsm.lastStartTime > 3000) {
        if (interlocks.motorCurrent > 5) {  // Motor actually running
          newFSM.state = 'RUNNING';
        } else {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'START FAILURE: No motor current detected';
        }
      }
      
      // Fault during start
      if (interlocks.motorCurrent > 50) {  // Overcurrent
        newFSM.state = 'FAULT';
        newFSM.faultReason = 'OVERCURRENT: Motor current exceeds limit';
      }
      break;

    case 'RUNNING':
      if (command.type === 'STOP') {
        newFSM.state = 'STOPPING';
      }
      
      // Auto-fault conditions
      if (interlocks.tankLevel < 5) {
        newFSM.state = 'FAULT';
        newFSM.faultReason = 'AUTO-TRIP: Critical low level (cavitation protection)';
      }
      if (interlocks.motorCurrent > 80) {
        newFSM.state = 'FAULT';
        newFSM.faultReason = 'OVERCURRENT TRIP: Motor overload';
      }
      if (!interlocks.outletValveOpen) {
        newFSM.state = 'FAULT';
        newFSM.faultReason = 'AUTO-TRIP: Outlet valve closed while running';
      }
      break;

    case 'STOPPING':
      // Transition to STOPPED after stop sequence (simulated 2 seconds)
      if (currentTime - (fsm.lastStartTime || 0) > 2000) {
        newFSM.state = 'STOPPED';
      }
      break;

    case 'FAULT':
      if (command.type === 'RESET_FAULT') {
        newFSM.state = 'STOPPED';
        newFSM.faultReason = undefined;
      }
      break;
  }

  // Accumulate run time
  if (fsm.state === 'RUNNING') {
    newFSM.runTime += 100;  // Assuming 100ms cycle
  }

  return newFSM;
};

// ============================================
// VALVE FSM
// ============================================

export type ValveState = 'CLOSED' | 'OPENING' | 'OPEN' | 'CLOSING' | 'FAULT' | 'INTERMEDIATE';

export interface ValveFSM {
  state: ValveState;
  previousState: ValveState;
  position: number;         // 0-100%
  targetPosition: number;   // 0 or 100 for on/off valves
  strokeTime: number;       // Full stroke time (ms)
  operationCount: number;   // Number of open/close cycles
  lastOperationTime?: number;
  faultReason?: string;
}

export interface ValveCommand {
  type: 'OPEN' | 'CLOSE' | 'STOP' | 'RESET_FAULT';
  requestedBy: string;
  timestamp: number;
}

export const createValveFSM = (strokeTime: number = 7000): ValveFSM => ({
  state: 'CLOSED',
  previousState: 'CLOSED',
  position: 0,
  targetPosition: 0,
  strokeTime,
  operationCount: 0,
});

export const transitionValveFSM = (
  fsm: ValveFSM,
  command: ValveCommand,
  currentTime: number,
  limitSwitches: {
    zso: boolean;  // Limit switch open
    zsc: boolean;  // Limit switch closed
  },
  interlocks: {
    pumpRunning: boolean;  // Cannot close outlet valve while pump running
  }
): ValveFSM => {
  const newFSM = { ...fsm, previousState: fsm.state };

  switch (fsm.state) {
    case 'CLOSED':
      if (command.type === 'OPEN') {
        newFSM.state = 'OPENING';
        newFSM.targetPosition = 100;
        newFSM.lastOperationTime = currentTime;
      }
      // Auto-detect if limit switch shows open
      if (limitSwitches.zso && !limitSwitches.zsc) {
        newFSM.state = 'OPEN';
        newFSM.position = 100;
      }
      break;

    case 'OPENING':
      // Calculate position based on stroke time
      if (fsm.lastOperationTime) {
        const elapsed = currentTime - fsm.lastOperationTime;
        newFSM.position = Math.min(100, (elapsed / fsm.strokeTime) * 100);
        
        // Fully opened
        if (newFSM.position >= 100 || limitSwitches.zso) {
          newFSM.state = 'OPEN';
          newFSM.position = 100;
          newFSM.operationCount++;
        }
        
        // Timeout fault
        if (elapsed > fsm.strokeTime * 1.5) {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'TIMEOUT: Valve failed to reach open position';
        }
      }
      
      if (command.type === 'STOP') {
        newFSM.state = 'INTERMEDIATE';
      }
      break;

    case 'OPEN':
      if (command.type === 'CLOSE') {
        // Check interlocks
        if (interlocks.pumpRunning && fsm.position > 80) {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'SAFETY INTERLOCK: Cannot close valve while pump running';
          return newFSM;
        }
        
        newFSM.state = 'CLOSING';
        newFSM.targetPosition = 0;
        newFSM.lastOperationTime = currentTime;
      }
      // Auto-detect if limit switch shows closed
      if (limitSwitches.zsc && !limitSwitches.zso) {
        newFSM.state = 'CLOSED';
        newFSM.position = 0;
      }
      break;

    case 'CLOSING':
      // Calculate position based on stroke time
      if (fsm.lastOperationTime) {
        const elapsed = currentTime - fsm.lastOperationTime;
        newFSM.position = Math.max(0, 100 - (elapsed / fsm.strokeTime) * 100);
        
        // Fully closed
        if (newFSM.position <= 0 || limitSwitches.zsc) {
          newFSM.state = 'CLOSED';
          newFSM.position = 0;
          newFSM.operationCount++;
        }
        
        // Timeout fault
        if (elapsed > fsm.strokeTime * 1.5) {
          newFSM.state = 'FAULT';
          newFSM.faultReason = 'TIMEOUT: Valve failed to reach closed position';
        }
      }
      
      if (command.type === 'STOP') {
        newFSM.state = 'INTERMEDIATE';
      }
      break;

    case 'INTERMEDIATE':
      if (command.type === 'OPEN') {
        newFSM.state = 'OPENING';
        newFSM.targetPosition = 100;
        newFSM.lastOperationTime = currentTime - (fsm.strokeTime * fsm.position / 100);
      } else if (command.type === 'CLOSE') {
        newFSM.state = 'CLOSING';
        newFSM.targetPosition = 0;
        newFSM.lastOperationTime = currentTime - (fsm.strokeTime * (100 - fsm.position) / 100);
      }
      break;

    case 'FAULT':
      if (command.type === 'RESET_FAULT') {
        newFSM.state = limitSwitches.zsc ? 'CLOSED' : limitSwitches.zso ? 'OPEN' : 'INTERMEDIATE';
        newFSM.faultReason = undefined;
      }
      break;
  }

  return newFSM;
};

// ============================================
// TANK LOGIC
// ============================================

export interface TankLogic {
  level: number;            // 0-100%
  trend: 'RISING' | 'FALLING' | 'STABLE';
  inletFlow: number;        // m³/h
  outletFlow: number;       // m³/h
  temperature: number;      // °C
  pressure: number;         // bar
}

export interface TankDynamics {
  // Physical parameters
  diameter: number;         // meters
  height: number;           // meters
  maxVolume: number;        // m³
  
  // Flow connections
  inletValvePosition: number;   // 0-100%
  outletValvePosition: number;  // 0-100%
  pumpRunning: boolean;
  
  // Calculated
  currentVolume: number;    // m³
  residenceTime: number;    // minutes
}

export const calculateTankLevel = (
  currentLevel: number,
  deltaTimeMs: number,
  dynamics: TankDynamics
): number => {
  // Simple mass balance: dLevel/dt = (FlowIn - FlowOut) / Area
  const area = Math.PI * Math.pow(dynamics.diameter / 2, 2);  // m²
  
  // Assume max flow rates
  const maxInletFlow = 50;   // m³/h
  const maxOutletFlow = 60;  // m³/h (pump can extract more)
  
  const actualInletFlow = maxInletFlow * (dynamics.inletValvePosition / 100);
  const actualOutletFlow = dynamics.pumpRunning 
    ? maxOutletFlow * (dynamics.outletValvePosition / 100)
    : 0;
  
  const netFlow = actualInletFlow - actualOutletFlow;  // m³/h
  const deltaHours = deltaTimeMs / (1000 * 60 * 60);   // convert ms to hours
  const deltaVolume = netFlow * deltaHours;             // m³
  
  const deltaLevelPercent = (deltaVolume / dynamics.maxVolume) * 100;
  const newLevel = Math.max(0, Math.min(100, currentLevel + deltaLevelPercent));
  
  return newLevel;
};

// ============================================
// PROCESS UNIT (Aggregates all FSMs)
// ============================================

export interface ProcessUnit {
  unitId: string;
  name: string;
  tank: {
    device: IndustrialDevice;
    logic: TankLogic;
    dynamics: TankDynamics;
  };
  pump: {
    device: IndustrialDevice;
    fsm: PumpFSM;
  };
  inletValve: {
    device: IndustrialDevice;
    fsm: ValveFSM;
  };
  outletValve: {
    device: IndustrialDevice;
    fsm: ValveFSM;
  };
}

export const createProcessUnit = (unitNum: number): ProcessUnit => {
  const tankDevice: IndustrialDevice = {
    deviceId: `TK-${unitNum}`,
    type: 'TK',
    unitNumber: unitNum,
    name: `Tank ${unitNum}`,
    description: `Process Tank ${unitNum}`,
    location: 'TANK_FARM',
    tags: [],  // Populated by caller
  };

  const pumpDevice: IndustrialDevice = {
    deviceId: `P-${unitNum}`,
    type: 'P',
    unitNumber: unitNum,
    name: `Pump ${unitNum}`,
    description: `Centrifugal Pump ${unitNum}`,
    location: 'PUMP_STATION',
    tags: [],
  };

  const valveInDevice: IndustrialDevice = {
    deviceId: `XV-${unitNum}A`,
    type: 'XV',
    unitNumber: unitNum * 10 + 1,
    name: `Valve ${unitNum}A`,
    description: `Tank ${unitNum} Inlet Valve`,
    location: 'VALVE_MANIFOLD',
    tags: [],
  };

  const valveOutDevice: IndustrialDevice = {
    deviceId: `XV-${unitNum}B`,
    type: 'XV',
    unitNumber: unitNum * 10 + 2,
    name: `Valve ${unitNum}B`,
    description: `Tank ${unitNum} Outlet Valve`,
    location: 'VALVE_MANIFOLD',
    tags: [],
  };

  return {
    unitId: `UNIT-${unitNum}`,
    name: `Process Unit ${unitNum}`,
    tank: {
      device: tankDevice,
      logic: {
        level: 50,
        trend: 'STABLE',
        inletFlow: 0,
        outletFlow: 0,
        temperature: 25,
        pressure: 1.0,
      },
      dynamics: {
        diameter: 3.0,
        height: 5.0,
        maxVolume: 35.3,  // π * r² * h
        inletValvePosition: 0,
        outletValvePosition: 0,
        pumpRunning: false,
        currentVolume: 17.7,
        residenceTime: 21.2,
      },
    },
    pump: {
      device: pumpDevice,
      fsm: createPumpFSM(),
    },
    inletValve: {
      device: valveInDevice,
      fsm: createValveFSM(7000),
    },
    outletValve: {
      device: valveOutDevice,
      fsm: createValveFSM(7000),
    },
  };
};
