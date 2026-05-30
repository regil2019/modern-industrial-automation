// SCADA System Industrial Communication Protocols

// Protocol interface for industrial communication
export interface Protocol {
  connect(): Promise<boolean>;
  disconnect(): Promise<void>;
  send(data: any): Promise<void>;
  receive(callback: (data: any) => void): void;
  isConnected(): boolean;
}

// Base protocol implementation
export abstract class BaseProtocol implements Protocol {
  protected connected: boolean = false;
  
  async connect(): Promise<boolean> {
    this.connected = true;
    return true;
  }
  
  async disconnect(): Promise<void> {
    this.connected = false;
  }
  
  async send(data: any): Promise<void> {
    if (!this.connected) {
      throw new Error('Protocol not connected');
    }
  }
  
  receive(callback: (data: any) => void): void {
    if (!this.connected) {
      throw new Error('Protocol not connected');
    }
  }
  
  isConnected(): boolean {
    return this.connected;
  }
}

// Protocol types
export type ProtocolType = 'opcua' | 'mqtt' | 'modbus' | 'ethernet/ip';

// Protocol configuration
export interface ProtocolConfig {
  type: ProtocolType;
  host: string;
  port: number;
  timeout: number;
  retryCount: number;
  retryDelay: number;
}

// Data types for industrial protocols
export interface ProtocolData {
  tag: string;
  value: any;
  timestamp: number;
  quality: 'good' | 'bad' | 'uncertain';
}

// Protocol event types
export interface ProtocolEvent {
  type: 'connected' | 'disconnected' | 'data' | 'error';
  timestamp: number;
  data?: any;
  error?: string;
}

// Protocol factory
export class ProtocolFactory {
  static createProtocol(type: ProtocolType, config: ProtocolConfig): Protocol {
    // Protocol implementations will be added here
    throw new Error(`Protocol type ${type} not implemented`);
  }
}

// Helper functions
export function validateProtocolConfig(config: ProtocolConfig): boolean {
  return typeof config.host === 'string' && 
         Number.isInteger(config.port) && 
         config.port > 0 && config.port < 65536;
}