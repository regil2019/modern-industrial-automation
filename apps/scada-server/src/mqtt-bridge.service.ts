import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { MqttClient, connect } from 'mqtt';
import { EventEmitter } from 'events';

/**
 * MQTT Bridge Service — ISA-100 WirelessHART Gateway Simulator
 *
 * Padrão tópicos ISA-100 industrial:
 *   scada/{plantId}/{deviceId}/{tagSuffix}
 *
 * Exemplos:
 *   scada/plant01/TK-101/LEVEL      ← 45.2 (retained)
 *   scada/plant01/P-101/RUNNING     ← true/false
 *   scada/plant01/alarms/HH         ← alarm events
 *   scada/plant01/commands/P-101    ← write commands
 */

export interface MqttTopicStructure {
  root: string;           // 'scada'
  plantId: string;        // 'plant01'
  deviceId: string;       // 'TK-101'
  tagSuffix: string;      // 'LEVEL'
}

export interface MqttTagValue {
  tagId: string;          // Full tag: "TK-101.LEVEL"
  value: number | boolean | string;
  timestamp: string;      // ISO 8601
  quality: 'GOOD' | 'UNCERTAIN' | 'BAD';
  source: 'field' | 'calculated' | 'manual';
}

export interface MqttAlarmPayload {
  alarmTagId: string;     // "TK-101.HH"
  deviceId: string;       // "TK-101"
  severity: 'WARNING' | 'CRITICAL' | 'EMERGENCY';
  state: 'ACTIVE' | 'ACKED' | 'CLEARED';
  message: string;
  timestamp: string;
  operatorAction?: string;
}

export interface MqttCommandPayload {
  commandId: string;
  deviceId: string;
  type: 'START' | 'STOP' | 'OPEN' | 'CLOSE' | 'SETPOINT';
  value?: number;
  requestedBy: string;
  timestamp: string;
}

@Injectable()
export class MqttBridgeService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttBridgeService.name);
  private client: MqttClient | null = null;
  private isConnected = false;
  private readonly messageCount = { published: 0, received: 0 };
  
  // Configuração
  private readonly brokerUrl: string;
  private readonly plantId: string;
  private readonly rootTopic: string;
  private readonly publishIntervalMs: number;
  private readonly qos: 0 | 1 | 2;
  
  // Publish loop
  private publishInterval: NodeJS.Timeout | null = null;
  private lastValues = new Map<string, MqttTagValue>();
  private pendingAlarms: MqttAlarmPayload[] = [];

  constructor() {
    super();
    
    // Prevent EventEmitter from crashing on error
    this.on('error', (err) => {
      this.logger.warn('MQTT Bridge EventEmitter error (suppressed):', err.message);
    });
    
    // Config from environment or defaults
    this.brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
    this.plantId = process.env.MQTT_PLANT_ID || 'plant01';
    this.rootTopic = process.env.MQTT_ROOT_TOPIC || 'scada';
    this.publishIntervalMs = parseInt(process.env.MQTT_PUBLISH_INTERVAL || '1000', 10);
    this.qos = (parseInt(process.env.MQTT_QOS || '1', 10) as 0 | 1 | 2);
    
    this.logger.log(`MQTT Bridge configured: ${this.brokerUrl}, plant: ${this.plantId}`);
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.connect();
      this.startPublishing();
      this.subscribeToCommands();
    } catch (error) {
      this.logger.warn('⚠️  MQTT not available, continuing without MQTT bridge');
      // Don't crash the server - MQTT is optional
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopPublishing();
    await this.disconnect();
  }

  /**
   * Connect to MQTT broker
   */
  private async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`Connecting to MQTT broker at ${this.brokerUrl}...`);
      
      this.client = connect(this.brokerUrl, {
        clientId: `scada-server-${Date.now()}`,
        clean: true,
        connectTimeout: 4000,
        reconnectPeriod: 5000,
        rejectUnauthorized: false,  // For self-signed certs in dev
      });

      this.client.on('connect', () => {
        this.isConnected = true;
        this.logger.log('✅ MQTT connected successfully');
        this.emit('connected');
        resolve();
      });

      this.client.on('error', (err) => {
        this.logger.error('MQTT connection error:', err.message);
        this.emit('error', err);
        if (!this.isConnected) reject(err);
      });

      this.client.on('disconnect', () => {
        this.isConnected = false;
        this.logger.warn('MQTT disconnected');
        this.emit('disconnected');
      });

      this.client.on('reconnect', () => {
        this.logger.log('MQTT reconnecting...');
      });

      this.client.on('message', (topic, message) => {
        this.handleIncomingMessage(topic, message);
      });
    });
  }

  /**
   * Disconnect from MQTT broker
   */
  private async disconnect(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.client) {
        resolve();
        return;
      }

      this.client.end(false, {}, () => {
        this.isConnected = false;
        this.logger.log('MQTT disconnected');
        resolve();
      });
    });
  }

  /**
   * Subscribe to command topics
   * ISA-100 gateways receive commands via MQTT
   */
  private subscribeToCommands(): void {
    if (!this.client || !this.isConnected) return;

    const commandTopic = `${this.rootTopic}/${this.plantId}/commands/+`;
    
    this.client.subscribe(commandTopic, { qos: this.qos }, (err) => {
      if (err) {
        this.logger.error(`Failed to subscribe to ${commandTopic}:`, err.message);
      } else {
        this.logger.log(`📡 Subscribed to commands: ${commandTopic}`);
      }
    });
  }

  /**
   * Handle incoming MQTT messages (commands from SCADA or other systems)
   */
  private handleIncomingMessage(topic: string, message: Buffer): void {
    this.messageCount.received++;
    
    try {
      const payload = JSON.parse(message.toString());
      this.logger.debug(`Received on ${topic}:`, payload);

      // Parse topic structure: scada/plant01/commands/P-101
      const parts = topic.split('/');
      if (parts[2] === 'commands' && parts.length >= 4) {
        const deviceId = parts[3];
        this.emit('command', {
          deviceId,
          ...payload,
        } as MqttCommandPayload);
      }
    } catch (err) {
      this.logger.warn(`Failed to parse message on ${topic}:`, (err as Error).message);
    }
  }

  /**
   * Publish a tag value (ISA-100 field device style)
   */
  publishTag(tagValue: MqttTagValue, retain = true): void {
    if (!this.client || !this.isConnected) return;

    const { tagId } = tagValue;
    const { deviceId, suffix } = this.parseTagId(tagId);
    
    if (!deviceId || !suffix) {
      this.logger.warn(`Invalid tag ID format: ${tagId}`);
      return;
    }

    const topic = `${this.rootTopic}/${this.plantId}/${deviceId}/${suffix}`;
    const message = JSON.stringify({
      v: tagValue.value,          // value (compact for bandwidth)
      t: tagValue.timestamp,      // timestamp
      q: tagValue.quality[0],     // G/U/B (first char)
      s: tagValue.source[0],      // f/c/m (first char)
    });

    this.client.publish(topic, message, { qos: this.qos, retain }, (err) => {
      if (err) {
        this.logger.error(`Failed to publish ${tagId}:`, err.message);
      } else {
        this.messageCount.published++;
        this.lastValues.set(tagId, tagValue);
      }
    });
  }

  /**
   * Publish alarm event
   */
  publishAlarm(alarm: MqttAlarmPayload): void {
    if (!this.client || !this.isConnected) return;

    const topic = `${this.rootTopic}/${this.plantId}/alarms/${alarm.severity}`;
    const message = JSON.stringify(alarm);

    this.client.publish(topic, message, { qos: 1, retain: false }, (err) => {
      if (err) {
        this.logger.error(`Failed to publish alarm:`, err.message);
      } else {
        this.logger.log(`🚨 Alarm published: ${alarm.alarmTagId} - ${alarm.state}`);
      }
    });

    // Also publish to device-specific alarm topic
    const deviceAlarmTopic = `${this.rootTopic}/${this.plantId}/${alarm.deviceId}/ALARM`;
    this.client.publish(deviceAlarmTopic, message, { qos: 1, retain: alarm.state === 'ACTIVE' });
  }

  /**
   * Publish command acknowledgment
   */
  publishCommandAck(command: MqttCommandPayload, status: 'ACCEPTED' | 'REJECTED' | 'EXECUTED', reason?: string): void {
    if (!this.client || !this.isConnected) return;

    const topic = `${this.rootTopic}/${this.plantId}/command-ack/${command.deviceId}`;
    const message = JSON.stringify({
      commandId: command.commandId,
      status,
      reason,
      timestamp: new Date().toISOString(),
    });

    this.client.publish(topic, message, { qos: 1, retain: false });
  }

  /**
   * Start periodic publishing (birth certificate / will)
   */
  private startPublishing(): void {
    // Publish birth certificate
    this.publishBirthCertificate();
    
    // Setup will message (last will and testament)
    this.setupWillMessage();
    
    this.logger.log(`📤 Started MQTT publishing (interval: ${this.publishIntervalMs}ms)`);
  }

  /**
   * Stop publishing loop
   */
  private stopPublishing(): void {
    if (this.publishInterval) {
      clearInterval(this.publishInterval);
      this.publishInterval = null;
    }
    
    // Publish death certificate
    this.publishDeathCertificate();
  }

  /**
   * Birth certificate — announces SCADA is online
   */
  private publishBirthCertificate(): void {
    if (!this.client) return;
    
    const topic = `${this.rootTopic}/${this.plantId}/status`;
    const message = JSON.stringify({
      status: 'ONLINE',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      capabilities: ['ISA-100', 'OPC-UA', 'MODBUS'],
    });
    
    this.client.publish(topic, message, { qos: 1, retain: true });
    this.logger.log('📢 Birth certificate published');
  }

  /**
   * Death certificate — announces SCADA is offline (will be sent by broker on disconnect)
   */
  private setupWillMessage(): void {
    // Note: In MQTT, will is set at connect time. 
    // For now, we rely on broker detecting disconnect
    // In production, use MQTT 5.0 session expiry
  }

  private publishDeathCertificate(): void {
    if (!this.client) return;
    
    const topic = `${this.rootTopic}/${this.plantId}/status`;
    const message = JSON.stringify({
      status: 'OFFLINE',
      timestamp: new Date().toISOString(),
    });
    
    this.client.publish(topic, message, { qos: 1, retain: true });
  }

  /**
   * Queue tag value for next publish cycle
   */
  queueTagValue(tagValue: MqttTagValue): void {
    this.lastValues.set(tagValue.tagId, tagValue);
  }

  /**
   * Queue alarm for publishing
   */
  queueAlarm(alarm: MqttAlarmPayload): void {
    this.pendingAlarms.push(alarm);
  }

  /**
   * Get diagnostics info
   */
  getDiagnostics() {
    return {
      connected: this.isConnected,
      brokerUrl: this.brokerUrl,
      plantId: this.plantId,
      messages: this.messageCount,
      lastValues: this.lastValues.size,
      pendingAlarms: this.pendingAlarms.length,
    };
  }

  /**
   * Get connection status
   */
  isMqttConnected(): boolean {
    return this.isConnected;
  }

  /**
   * Parse tag ID into components
   * TK-101.LEVEL → { deviceId: 'TK-101', suffix: 'LEVEL' }
   */
  private parseTagId(tagId: string): { deviceId: string | null; suffix: string | null } {
    const parts = tagId.split('.');
    if (parts.length !== 2) {
      return { deviceId: null, suffix: null };
    }
    return { deviceId: parts[0], suffix: parts[1] };
  }

  /**
   * Build full MQTT topic from components
   */
  buildTopic(deviceId: string, suffix: string): string {
    return `${this.rootTopic}/${this.plantId}/${deviceId}/${suffix}`;
  }

  /**
   * Parse MQTT topic into components
   */
  parseTopic(topic: string): MqttTopicStructure | null {
    const parts = topic.split('/');
    if (parts.length < 4 || parts[0] !== this.rootTopic) {
      return null;
    }
    
    return {
      root: parts[0],
      plantId: parts[1],
      deviceId: parts[2],
      tagSuffix: parts.slice(3).join('/'),
    };
  }
}
