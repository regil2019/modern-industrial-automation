import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import ModbusRTU from 'modbus-serial';
import { EventEmitter } from 'events';
import {
  ModbusConnectionConfig,
  ModbusTagMapping,
  ModbusReadResult,
  ModbusWriteRequest,
  ModbusWriteResult,
  ModbusConnectionStatus,
  ModbusPollingConfig,
  DefaultPLCConfigs,
  generateModbusTagMappings,
} from './modbus.types';

interface PLCConnection {
  config: ModbusConnectionConfig;
  client: ModbusRTU;
  connected: boolean;
  lastConnectedAt?: Date;
  lastDisconnectedAt?: Date;
  readCount: number;
  writeCount: number;
  errorCount: number;
  lastError?: string;
}

/**
 * Modbus TCP Service — Industrial PLC Integration
 *
 * Features:
 * - Connection pool for multiple PLCs
 * - Automatic tag mapping (ISA-100 → Modbus)
 * - Polling loop for continuous reading
 * - Write queue for commands
 * - Reconnection handling
 */
@Injectable()
export class ModbusService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ModbusService.name);
  private connections = new Map<string, PLCConnection>();
  private tagMappings = new Map<string, ModbusTagMapping>();
  private pollingInterval: NodeJS.Timeout | null = null;
  private writeQueue: ModbusWriteRequest[] = [];

  private readonly pollingConfig: ModbusPollingConfig = {
    enabled: true,
    intervalMs: parseInt(process.env.MODBUS_POLL_INTERVAL || '1000', 10),
    coilBatchSize: 32,
    registerBatchSize: 16,
  };

  constructor() {
    super();
    // Initialize tag mappings
    const mappings = generateModbusTagMappings();
    mappings.forEach(m => this.tagMappings.set(m.tagId, m));
    this.logger.log(`📋 Loaded ${mappings.length} Modbus tag mappings`);
  }

  async onModuleInit(): Promise<void> {
    // Initialize connections to all configured PLCs
    for (const config of DefaultPLCConfigs) {
      if (config.enabled) {
        await this.initializeConnection(config);
      }
    }

    // Start polling if enabled
    if (this.pollingConfig.enabled) {
      this.startPolling();
    }

    this.logger.log(`🚀 ModbusService initialized with ${this.connections.size} PLCs`);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopPolling();
    await this.disconnectAll();
  }

  /**
   * Initialize connection to a PLC
   */
  private async initializeConnection(config: ModbusConnectionConfig): Promise<void> {
    const client = new ModbusRTU();

    const connection: PLCConnection = {
      config,
      client,
      connected: false,
      readCount: 0,
      writeCount: 0,
      errorCount: 0,
    };

    this.connections.set(config.id, connection);

    // Try to connect
    await this.connectPLC(config.id);
  }

  /**
   * Connect to a specific PLC
   */
  private async connectPLC(plcId: string): Promise<boolean> {
    const conn = this.connections.get(plcId);
    if (!conn) {
      this.logger.error(`PLC ${plcId} not found`);
      return false;
    }

    try {
      // Connect via TCP
      await conn.client.connectTCP(conn.config.host, { port: conn.config.port });
      conn.client.setID(conn.config.unitId);
      conn.client.setTimeout(conn.config.timeoutMs);

      conn.connected = true;
      conn.lastConnectedAt = new Date();
      this.logger.log(`✅ Connected to PLC ${plcId} at ${conn.config.host}:${conn.config.port}`);

      // Emit event
      this.emit('plcConnected', { plcId, host: conn.config.host });

      return true;
    } catch (error) {
      conn.connected = false;
      conn.lastError = error instanceof Error ? error.message : 'Unknown error';
      conn.errorCount++;
      this.logger.error(`❌ Failed to connect to PLC ${plcId}: ${conn.lastError}`);

      // Schedule retry
      setTimeout(() => this.connectPLC(plcId), conn.config.retryIntervalMs);
      return false;
    }
  }

  /**
   * Disconnect from a PLC
   */
  private async disconnectPLC(plcId: string): Promise<void> {
    const conn = this.connections.get(plcId);
    if (!conn) return;

    try {
      conn.client.close(() => {
        this.logger.log(`🔌 Disconnected from PLC ${plcId}`);
      });
    } catch (error) {
      // Ignore errors on disconnect
    }

    conn.connected = false;
    conn.lastDisconnectedAt = new Date();
  }

  /**
   * Disconnect from all PLCs
   */
  private async disconnectAll(): Promise<void> {
    for (const [plcId] of this.connections) {
      await this.disconnectPLC(plcId);
    }
  }

  /**
   * Start polling loop
   */
  private startPolling(): void {
    this.pollingInterval = setInterval(() => {
      this.pollAllPLCs();
    }, this.pollingConfig.intervalMs);

    this.logger.log(`⏱️  Started Modbus polling every ${this.pollingConfig.intervalMs}ms`);
  }

  /**
   * Stop polling loop
   */
  private stopPolling(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }

  /**
   * Poll all connected PLCs
   */
  private async pollAllPLCs(): Promise<void> {
    for (const [plcId, conn] of this.connections) {
      if (!conn.connected) {
        // Try to reconnect
        await this.connectPLC(plcId);
        continue;
      }

      try {
        await this.pollPLC(plcId);
      } catch (error) {
        conn.errorCount++;
        conn.lastError = error instanceof Error ? error.message : 'Poll error';
        this.logger.error(`❌ Error polling PLC ${plcId}: ${conn.lastError}`);

        // Mark as disconnected, will retry on next poll
        conn.connected = false;
        conn.lastDisconnectedAt = new Date();
      }
    }

    // Process any pending writes
    await this.processWriteQueue();
  }

  /**
   * Poll a single PLC - read all mapped tags
   */
  private async pollPLC(plcId: string): Promise<void> {
    const conn = this.connections.get(plcId);
    if (!conn || !conn.connected) return;

    // Get all tags for this PLC
    const plcTags = Array.from(this.tagMappings.values())
      .filter(m => m.plcId === plcId);

    // Group by data type for batch reading
    const coils = plcTags.filter(t => t.dataType === 'coil');
    const registers = plcTags.filter(t => t.dataType === 'holdingRegister');

    const results: ModbusReadResult[] = [];
    const timestamp = new Date().toISOString();

    // Read coils (digital values)
    if (coils.length > 0) {
      try {
        // Read coils in batches
        const addresses = coils.map(c => c.address).sort((a, b) => a - b);
        const minAddr = addresses[0];
        const maxAddr = addresses[addresses.length - 1];
        const count = maxAddr - minAddr + 1;

        const coilData = await conn.client.readCoils(minAddr, count);

        for (const tag of coils) {
          const index = tag.address - minAddr;
          const rawValue = coilData.data[index] ?? false;

          results.push({
            tagId: tag.tagId,
            rawValue: rawValue ? 1 : 0,
            scaledValue: rawValue,
            quality: 'GOOD',
            timestamp,
          });
        }

        conn.readCount++;
      } catch (error) {
        this.logger.warn(`⚠️  Error reading coils from ${plcId}: ${error}`);
      }
    }

    // Read holding registers (analog values)
    if (registers.length > 0) {
      try {
        // Read registers in batches
        const addresses = registers.map(r => r.address).sort((a, b) => a - b);
        const minAddr = addresses[0];
        const maxAddr = addresses[addresses.length - 1];
        const count = Math.min(maxAddr - minAddr + 1, this.pollingConfig.registerBatchSize);

        const regData = await conn.client.readHoldingRegisters(minAddr, count);

        for (const tag of registers) {
          const index = tag.address - minAddr;
          let rawValue: number;

          if (tag.format === 'uint32' || tag.format === 'int32') {
            // 32-bit values use 2 registers
            rawValue = (regData.data[index] << 16) | regData.data[index + 1];
          } else {
            rawValue = regData.data[index] ?? 0;
          }

          // Apply scaling
          let scaledValue = rawValue;
          if (tag.scale) {
            scaledValue = rawValue * tag.scale.factor + tag.scale.offset;
          }

          results.push({
            tagId: tag.tagId,
            rawValue,
            scaledValue,
            quality: 'GOOD',
            timestamp,
          });
        }

        conn.readCount++;
      } catch (error) {
        this.logger.warn(`⚠️  Error reading registers from ${plcId}: ${error}`);
      }
    }

    // Emit results
    if (results.length > 0) {
      this.emit('tagValues', results);
    }
  }

  /**
   * Process write queue
   */
  private async processWriteQueue(): Promise<void> {
    if (this.writeQueue.length === 0) return;

    // Process up to 10 writes per cycle
    const toProcess = this.writeQueue.splice(0, 10);

    for (const request of toProcess) {
      await this.executeWrite(request);
    }
  }

  /**
   * Execute a single write
   */
  private async executeWrite(request: ModbusWriteRequest): Promise<ModbusWriteResult> {
    const mapping = this.tagMappings.get(request.tagId);
    if (!mapping) {
      return { tagId: request.tagId, success: false, error: 'Tag not found' };
    }

    if (mapping.readonly) {
      return { tagId: request.tagId, success: false, error: 'Tag is read-only' };
    }

    const conn = this.connections.get(mapping.plcId);
    if (!conn || !conn.connected) {
      return { tagId: request.tagId, success: false, error: 'PLC not connected' };
    }

    try {
      if (mapping.dataType === 'coil') {
        // Write coil (FC5)
        await conn.client.writeCoil(mapping.address, request.value as boolean);
      } else if (mapping.dataType === 'holdingRegister') {
        // Write register (FC6)
        let rawValue: number;

        if (mapping.scale) {
          // Reverse scaling
          rawValue = Math.round(((request.value as number) - mapping.scale.offset) / mapping.scale.factor);
        } else {
          rawValue = request.value as number;
        }

        if (mapping.format === 'uint32' || mapping.format === 'int32') {
          // Write 2 registers for 32-bit
          const high = (rawValue >> 16) & 0xFFFF;
          const low = rawValue & 0xFFFF;
          await conn.client.writeRegisters(mapping.address, [high, low]);
        } else {
          await conn.client.writeRegister(mapping.address, rawValue);
        }
      }

      conn.writeCount++;
      this.logger.log(`✏️  Wrote ${request.tagId} = ${request.value} (by ${request.requestedBy})`);

      return { tagId: request.tagId, success: true };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Write failed';
      this.logger.error(`❌ Failed to write ${request.tagId}: ${errorMsg}`);
      return { tagId: request.tagId, success: false, error: errorMsg };
    }
  }

  /**
   * Queue a write request
   */
  async writeTag(request: ModbusWriteRequest): Promise<ModbusWriteResult> {
    // Check if tag exists and is writable
    const mapping = this.tagMappings.get(request.tagId);
    if (!mapping) {
      return { tagId: request.tagId, success: false, error: 'Tag not found' };
    }
    if (mapping.readonly) {
      return { tagId: request.tagId, success: false, error: 'Tag is read-only' };
    }

    // Add to queue
    this.writeQueue.push(request);

    // For high priority, try immediate write
    if (request.priority === 'emergency' || request.priority === 'high') {
      return await this.executeWrite(request);
    }

    // Return queued status
    return { tagId: request.tagId, success: true };
  }

  /**
   * Read a single tag immediately
   */
  async readTag(tagId: string): Promise<ModbusReadResult | null> {
    const mapping = this.tagMappings.get(tagId);
    if (!mapping) return null;

    const conn = this.connections.get(mapping.plcId);
    if (!conn || !conn.connected) {
      return {
        tagId,
        rawValue: 0,
        scaledValue: 0,
        quality: 'BAD',
        timestamp: new Date().toISOString(),
        error: 'PLC not connected',
      };
    }

    try {
      let rawValue: number | boolean;

      if (mapping.dataType === 'coil') {
        const data = await conn.client.readCoils(mapping.address, 1);
        rawValue = data.data[0];
      } else {
        const data = await conn.client.readHoldingRegisters(mapping.address, 1);
        rawValue = data.data[0];
      }

      let scaledValue: number | boolean = rawValue;
      if (mapping.scale && typeof rawValue === 'number') {
        scaledValue = rawValue * mapping.scale.factor + mapping.scale.offset;
      }

      return {
        tagId,
        rawValue,
        scaledValue,
        quality: 'GOOD',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        tagId,
        rawValue: 0,
        scaledValue: 0,
        quality: 'BAD',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Read failed',
      };
    }
  }

  /**
   * Get connection status for all PLCs
   */
  getConnectionStatus(): ModbusConnectionStatus[] {
    return Array.from(this.connections.values()).map(conn => ({
      id: conn.config.id,
      name: conn.config.name,
      host: conn.config.host,
      port: conn.config.port,
      connected: conn.connected,
      lastError: conn.lastError,
      lastConnectedAt: conn.lastConnectedAt?.toISOString(),
      lastDisconnectedAt: conn.lastDisconnectedAt?.toISOString(),
      readCount: conn.readCount,
      writeCount: conn.writeCount,
      errorCount: conn.errorCount,
    }));
  }

  /**
   * Get all tag mappings
   */
  getTagMappings(): ModbusTagMapping[] {
    return Array.from(this.tagMappings.values());
  }

  /**
   * Get tag mapping for a specific tag
   */
  getTagMapping(tagId: string): ModbusTagMapping | undefined {
    return this.tagMappings.get(tagId);
  }

  /**
   * Get statistics
   */
  getStats(): {
    connections: number;
    connected: number;
    tagMappings: number;
    writeQueueLength: number;
    pollingEnabled: boolean;
  } {
    return {
      connections: this.connections.size,
      connected: Array.from(this.connections.values()).filter(c => c.connected).length,
      tagMappings: this.tagMappings.size,
      writeQueueLength: this.writeQueue.length,
      pollingEnabled: this.pollingConfig.enabled,
    };
  }
}
