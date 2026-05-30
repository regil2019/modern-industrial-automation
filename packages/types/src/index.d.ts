export interface ProcessVariable {
    id: string;
    name: string;
    value: number;
    unit: string;
    timestamp: number;
}
export type AlarmSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export interface Alarm {
    id: string;
    tag: string;
    message: string;
    severity: AlarmSeverity;
    timestamp: string;
    acknowledged: boolean;
    acknowledgedAt?: string;
    acknowledgedBy?: string;
}
export interface Device {
    id: string;
    name: string;
    type: string;
    status: 'online' | 'offline' | 'warning' | 'error';
    lastUpdate: number;
}
export interface ScadaConfig {
    devices: Device[];
    variables: ProcessVariable[];
}
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
}
export type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';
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
