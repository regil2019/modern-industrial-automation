// SCADA System Shared Types

// Base types for industrial process data
export interface ProcessVariable {
  id: string;
  name: string;
  value: number;
  unit: string;
  timestamp: number;
}

export type AlarmSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export type AlarmState =
  | 'NORMAL'
  | 'PENDING'
  | 'ACTIVE_UNACK'
  | 'ACTIVE_ACK'
  | 'RETURN_TO_NORMAL';

export interface Alarm {
  id: string;
  tag: string;
  message: string;
  severity: AlarmSeverity;
  state: AlarmState;
  timestamp: string;
  acknowledged: boolean;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  pendingSince?: number;
  returnedToNormalAt?: string;
}

export interface Device {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'warning' | 'error';
  lastUpdate: number;
}

// Configuration types
export interface ScadaConfig {
  devices: Device[];
  variables: ProcessVariable[];
}

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Connection status types
export type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

// Simulation types
export interface SimulatorConfig {
  updateInterval: number;
  variables: Array<{
    id: string;
    name: string;
    unit: string;
    initialValue: number;
    minValue: number;
    maxValue: number;
    trend: 'constant' | 'ramp' | 'sinusoidal' | 'random';
  }>;
}