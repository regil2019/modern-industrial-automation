import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MqttBridgeService } from './mqtt-bridge.service';
import { MultiTankService } from './multi-tank.service';
import { IndustrialDevice, TankTemplate, PumpTemplate, ValveTemplate, createDefaultPlant } from '@scada/domain';

/**
 * Auto-Discovery Service — Publica catálogo de dispositivos via MQTT
 *
 * Permite que HMI e outros sistemas descubram automaticamente:
 * - Quais dispositivos existem
 * - Quais tags cada dispositivo tem
 * - Tipos de dados e unidades
 *
 * Padrão: MQTT Discovery (similar a Home Assistant, Tasmota)
 */

export interface DiscoveryDevice {
  deviceId: string;
  type: string;
  name: string;
  description: string;
  location: string;
  tags: DiscoveryTag[];
}

export interface DiscoveryTag {
  tagId: string;
  suffix: string;
  description: string;
  dataType: 'analog' | 'digital' | 'integer';
  unit: string;
  min?: number;
  max?: number;
  mqttTopic: string;
}

export interface DiscoveryPayload {
  schema: 'isa100-mqtt-discovery-v1';
  plantId: string;
  timestamp: string;
  server: {
    name: string;
    version: string;
    capabilities: string[];
  };
  devices: DiscoveryDevice[];
  topicPrefix: string;
}

@Injectable()
export class AutoDiscoveryService implements OnModuleInit {
  private readonly logger = new Logger(AutoDiscoveryService.name);
  private readonly plantId: string;
  private readonly rootTopic: string;

  constructor(
    private readonly mqttBridge: MqttBridgeService,
    private readonly multiTank: MultiTankService,
  ) {
    this.plantId = process.env.MQTT_PLANT_ID || 'plant01';
    this.rootTopic = process.env.MQTT_ROOT_TOPIC || 'scada';
  }

  async onModuleInit(): Promise<void> {
    // Aguarda MQTT conectar
    setTimeout(() => {
      this.publishDiscovery();
    }, 5000);  // 5s para garantir que MultiTank já criou as unidades
  }

  /**
   * Publica catálogo completo de dispositivos
   */
  publishDiscovery(): void {
    if (!this.mqttBridge.isMqttConnected()) {
      this.logger.warn('MQTT not connected, skipping discovery');
      return;
    }

    const payload = this.buildDiscoveryPayload();
    const topic = `${this.rootTopic}/${this.plantId}/discovery`;
    const message = JSON.stringify(payload, null, 2);

    this.mqttBridge['client']?.publish(topic, message, { qos: 1, retain: true }, (err) => {
      if (err) {
        this.logger.error('Failed to publish discovery:', err.message);
      } else {
        this.logger.log(`📢 Auto-discovery published: ${payload.devices.length} devices`);
        this.logger.debug(`Topic: ${topic}`);
      }
    });

    // Também publica em formato compacto para sistemas limitados
    this.publishCompactDiscovery(payload.devices);
  }

  /**
   * Constrói payload de discovery completo
   */
  private buildDiscoveryPayload(): DiscoveryPayload {
    const config = this.multiTank.getConfig();
    const devices: DiscoveryDevice[] = [];

    // Gera templates para cada unidade
    for (let i = 0; i < config.unitCount; i++) {
      const unitNum = config.startUnit + i;
      
      // Tank
      const tankTemplate = TankTemplate(unitNum);
      devices.push(this.convertToDiscoveryDevice(tankTemplate));

      // Pump
      const pumpTemplate = PumpTemplate(unitNum);
      devices.push(this.convertToDiscoveryDevice(pumpTemplate));

      // Valves
      const valveInTemplate = ValveTemplate(unitNum * 10 + 1);
      valveInTemplate.deviceId = `XV-${unitNum}A`;
      valveInTemplate.name = `Valve ${unitNum}A (Inlet)`;
      devices.push(this.convertToDiscoveryDevice(valveInTemplate));

      const valveOutTemplate = ValveTemplate(unitNum * 10 + 2);
      valveOutTemplate.deviceId = `XV-${unitNum}B`;
      valveOutTemplate.name = `Valve ${unitNum}B (Outlet)`;
      devices.push(this.convertToDiscoveryDevice(valveOutTemplate));
    }

    return {
      schema: 'isa100-mqtt-discovery-v1',
      plantId: this.plantId,
      timestamp: new Date().toISOString(),
      server: {
        name: 'SCADA Industrial Server',
        version: '1.0.0',
        capabilities: ['ISA-100', 'MQTT', 'OPC-UA', 'Auto-Discovery', 'Multi-Tank'],
      },
      devices,
      topicPrefix: `${this.rootTopic}/${this.plantId}`,
    };
  }

  /**
   * Converte IndustrialDevice para DiscoveryDevice
   */
  private convertToDiscoveryDevice(device: IndustrialDevice): DiscoveryDevice {
    return {
      deviceId: device.deviceId,
      type: device.type,
      name: device.name,
      description: device.description,
      location: device.location,
      tags: device.tags.map(tag => ({
        tagId: tag.tagId,
        suffix: tag.suffix,
        description: tag.description,
        dataType: tag.dataType,
        unit: tag.unit,
        min: tag.minValue,
        max: tag.maxValue,
        mqttTopic: `${this.rootTopic}/${this.plantId}/${device.deviceId}/${tag.suffix}`,
      })),
    };
  }

  /**
   * Publica discovery em formato compacto (array simples)
   */
  private publishCompactDiscovery(devices: DiscoveryDevice[]): void {
    const compact = devices.map(d => ({
      id: d.deviceId,
      t: d.type,  // type
      tags: d.tags.map(t => ({
        s: t.suffix,  // suffix
        d: t.dataType[0],  // a/d/i (analog/digital/integer)
        u: t.unit,
        topic: t.mqttTopic,
      })),
    }));

    const topic = `${this.rootTopic}/${this.plantId}/discovery-compact`;
    const message = JSON.stringify({
      schema: 'compact-v1',
      plantId: this.plantId,
      devices: compact,
      ts: Date.now(),
    });

    this.mqttBridge['client']?.publish(topic, message, { qos: 1, retain: true });
  }

  /**
   * Publica birth certificate (SCADA online)
   */
  publishBirthCertificate(): void {
    if (!this.mqttBridge.isMqttConnected()) return;

    const topic = `${this.rootTopic}/${this.plantId}/status`;
    const message = JSON.stringify({
      status: 'ONLINE',
      timestamp: new Date().toISOString(),
      plantId: this.plantId,
      units: this.multiTank.getStats().unitCount,
    });

    this.mqttBridge['client']?.publish(topic, message, { qos: 1, retain: true });
  }

  /**
   * Retorna discovery em formato REST (para HMI não-MQTT)
   */
  getDiscoveryForRest(): DiscoveryPayload {
    return this.buildDiscoveryPayload();
  }

  /**
   * Retorna apenas IDs dos dispositivos (lightweight)
   */
  getDeviceList(): string[] {
    const config = this.multiTank.getConfig();
    const list: string[] = [];

    for (let i = 0; i < config.unitCount; i++) {
      const unitNum = config.startUnit + i;
      list.push(`TK-${unitNum}`, `P-${unitNum}`, `XV-${unitNum}A`, `XV-${unitNum}B`);
    }

    return list;
  }
}
