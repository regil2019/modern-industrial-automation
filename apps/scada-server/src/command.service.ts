import { Injectable, Logger } from '@nestjs/common';
import { EventService } from './event.service';

export type CommandType = 'PUMP_START' | 'PUMP_STOP' | 'VALVE_OPEN' | 'VALVE_CLOSE';

export type CommandStatus = 'PENDING' | 'VALIDATING' | 'EXECUTING' | 'COMPLETED' | 'REJECTED' | 'FAILED';

export interface Command {
  id: string;
  deviceId: string;
  type: CommandType;
  requestedBy: string;
  requestedAt: string;
  status: CommandStatus;
  reason?: string;
  executedAt?: string;
}

export interface CommandRequest {
  deviceId: string;
  type: CommandType;
  requestedBy: string;
}

// Device state tracking for interlocks
interface DeviceState {
  pumpRunning: boolean;
  valveInOpen: boolean;
  valveOutOpen: boolean;
  tankLevel: number;
}

@Injectable()
export class CommandService {
  private readonly logger = new Logger(CommandService.name);
  private activeCommands = new Map<string, Command>();
  private deviceState: DeviceState = {
    pumpRunning: false,
    valveInOpen: false,
    valveOutOpen: false,
    tankLevel: 50,
  };

  constructor(private readonly eventService: EventService) {}

  /**
   * Update device state from sensor readings (for interlocks)
   */
  updateDeviceState(state: Partial<DeviceState>): void {
    this.deviceState = { ...this.deviceState, ...state };
  }

  /**
   * Execute a command with full validation and audit trail
   */
  async executeCommand(request: CommandRequest): Promise<Command> {
    const command: Command = {
      id: this.generateCommandId(),
      deviceId: request.deviceId,
      type: request.type,
      requestedBy: request.requestedBy,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
    };

    this.logger.log(`Command ${command.id}: ${command.type} on ${command.deviceId} by ${command.requestedBy}`);

    // Phase 1: Validation
    command.status = 'VALIDATING';
    const validation = this.validateCommand(command);
    
    if (!validation.valid) {
      command.status = 'REJECTED';
      command.reason = validation.reason;
      this.logCommandEvent(command, 'REJECTED');
      this.logger.warn(`Command ${command.id} rejected: ${validation.reason}`);
      return command;
    }

    // Phase 2: Execution
    command.status = 'EXECUTING';
    this.activeCommands.set(command.id, command);

    try {
      // Execute the command (simulated - in real world would write to PLC/OPC-UA)
      await this.performExecution(command);
      
      command.status = 'COMPLETED';
      command.executedAt = new Date().toISOString();
      this.logCommandEvent(command, 'COMPLETED');
      this.logger.log(`Command ${command.id} completed successfully`);
    } catch (error) {
      command.status = 'FAILED';
      command.reason = (error as Error).message;
      this.logCommandEvent(command, 'FAILED');
      this.logger.error(`Command ${command.id} failed: ${command.reason}`);
    }

    this.activeCommands.delete(command.id);
    return command;
  }

  /**
   * Get active (in-progress) commands
   */
  getActiveCommands(): Command[] {
    return Array.from(this.activeCommands.values());
  }

  /**
   * Get command history (recent only - full history in InfluxDB)
   */
  getCommandHistory(limit: number = 50): Command[] {
    // This would typically query from InfluxDB
    // For now, return empty as we log to events
    return [];
  }

  /**
   * Validation rules (interlocks)
   */
  private validateCommand(command: Command): { valid: boolean; reason?: string } {
    const { deviceId, type } = command;

    // Rule 1: Pump interlocks
    if (type === 'PUMP_START') {
      // Cannot start pump if tank is nearly empty (cavitation protection)
      if (this.deviceState.tankLevel < 10) {
        return { valid: false, reason: 'CAVITATION RISK: Tank level too low (< 10%)' };
      }
      // Cannot start pump if outlet valve is closed (pressure build-up)
      if (!this.deviceState.valveOutOpen) {
        return { valid: false, reason: 'SAFETY: Outlet valve XV-102 must be open before starting pump' };
      }
    }

    if (type === 'PUMP_STOP') {
      // Cannot stop pump if already stopped
      if (!this.deviceState.pumpRunning) {
        return { valid: false, reason: 'Pump P-101 is already stopped' };
      }
    }

    // Rule 2: Valve interlocks
    if (type === 'VALVE_CLOSE' && deviceId === 'XV-102') {
      // Cannot close outlet valve while pump is running (pressure build-up)
      if (this.deviceState.pumpRunning) {
        return { valid: false, reason: 'SAFETY: Cannot close outlet valve while pump P-101 is running' };
      }
    }

    if (type === 'VALVE_OPEN' && deviceId === 'XV-101') {
      // Warning: Opening inlet when tank nearly full
      if (this.deviceState.tankLevel > 95) {
        return { valid: false, reason: 'SAFETY: Tank nearly full (> 95%), risk of overflow' };
      }
    }

    // All checks passed
    return { valid: true };
  }

  /**
   * Perform the actual execution (simulated)
   */
  private async performExecution(command: Command): Promise<void> {
    // Simulate PLC/SCADA write delay
    await this.delay(500);

    // Update local device state (in real world, this comes from PLC feedback)
    switch (command.type) {
      case 'PUMP_START':
        this.deviceState.pumpRunning = true;
        break;
      case 'PUMP_STOP':
        this.deviceState.pumpRunning = false;
        break;
      case 'VALVE_OPEN':
        if (command.deviceId === 'XV-101') this.deviceState.valveInOpen = true;
        if (command.deviceId === 'XV-102') this.deviceState.valveOutOpen = true;
        break;
      case 'VALVE_CLOSE':
        if (command.deviceId === 'XV-101') this.deviceState.valveInOpen = false;
        if (command.deviceId === 'XV-102') this.deviceState.valveOutOpen = false;
        break;
    }

    // Simulate occasional failure (1% chance for testing)
    if (Math.random() < 0.01) {
      throw new Error('Communication timeout with PLC');
    }
  }

  /**
   * Log command to event journal (audit trail)
   */
  private logCommandEvent(command: Command, outcome: 'COMPLETED' | 'REJECTED' | 'FAILED'): void {
    const severity = outcome === 'COMPLETED' ? 'INFO' : outcome === 'REJECTED' ? 'WARNING' : 'CRITICAL';
    const message = outcome === 'COMPLETED' 
      ? `${command.requestedBy} executed ${command.type} on ${command.deviceId}`
      : `${command.type} on ${command.deviceId} ${outcome}: ${command.reason}`;

    this.eventService.logEvent({
      type: 'SYSTEM', // Could be 'COMMAND' but we only have these types for now
      severity,
      source: command.deviceId,
      message,
    });
  }

  private generateCommandId(): string {
    return `cmd_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
