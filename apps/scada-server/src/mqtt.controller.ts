import { Controller, Get, Post, Body, HttpException, HttpStatus } from '@nestjs/common';
import { MqttBridgeService, MqttTagValue, MqttAlarmPayload } from './mqtt-bridge.service';

@Controller('mqtt')
export class MqttController {
  constructor(private readonly mqttBridge: MqttBridgeService) {}

  /**
   * Get MQTT bridge diagnostics
   * GET /mqtt/status
   */
  @Get('status')
  getStatus() {
    return {
      connected: this.mqttBridge.isMqttConnected(),
      diagnostics: this.mqttBridge.getDiagnostics(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Manually publish a tag value (testing/debugging)
   * POST /mqtt/publish
   */
  @Post('publish')
  async publishTag(@Body() payload: {
    tagId: string;
    value: number | boolean | string;
    quality?: 'GOOD' | 'UNCERTAIN' | 'BAD';
    retain?: boolean;
  }) {
    if (!this.mqttBridge.isMqttConnected()) {
      throw new HttpException(
        { statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'MQTT not connected' },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const tagValue: MqttTagValue = {
      tagId: payload.tagId,
      value: payload.value,
      timestamp: new Date().toISOString(),
      quality: payload.quality || 'GOOD',
      source: 'manual',
    };

    this.mqttBridge.publishTag(tagValue, payload.retain ?? true);

    return {
      success: true,
      tagId: payload.tagId,
      topic: this.mqttBridge.buildTopic(
        payload.tagId.split('.')[0],
        payload.tagId.split('.')[1] || 'value',
      ),
    };
  }

  /**
   * Publish test alarm
   * POST /mqtt/alarm
   */
  @Post('alarm')
  async publishAlarm(@Body() payload: {
    deviceId: string;
    severity: 'WARNING' | 'CRITICAL' | 'EMERGENCY';
    message: string;
  }) {
    if (!this.mqttBridge.isMqttConnected()) {
      throw new HttpException(
        { statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'MQTT not connected' },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const alarm: MqttAlarmPayload = {
      alarmTagId: `${payload.deviceId}.TEST`,
      deviceId: payload.deviceId,
      severity: payload.severity,
      state: 'ACTIVE',
      message: payload.message,
      timestamp: new Date().toISOString(),
    };

    this.mqttBridge.publishAlarm(alarm);

    return {
      success: true,
      alarm,
    };
  }

  /**
   * Get topic structure info
   * GET /mqtt/topics
   */
  @Get('topics')
  getTopicStructure() {
    const plantId = process.env.MQTT_PLANT_ID || 'plant01';
    const rootTopic = process.env.MQTT_ROOT_TOPIC || 'scada';

    return {
      structure: `${rootTopic}/{plantId}/{deviceId}/{tagSuffix}`,
      examples: [
        `${rootTopic}/${plantId}/TK-101/LEVEL`,
        `${rootTopic}/${plantId}/P-101/RUNNING`,
        `${rootTopic}/${plantId}/alarms/CRITICAL`,
        `${rootTopic}/${plantId}/commands/P-101`,
      ],
      isa100: {
        standard: 'ISA-100.11a / WirelessHART',
        gatewayPattern: 'Field Gateway → MQTT → SCADA',
        qos: '1 (at least once) for alarms, 0 for periodic data',
        retain: 'true for last-known-value, false for events',
      },
    };
  }
}
