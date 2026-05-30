import {
  OPCUAClient,
  MessageSecurityMode,
  SecurityPolicy,
  AttributeIds,
  ClientMonitoredItem,
  TimestampsToReturn,
  ClientSubscription,
  DataValue,
} from 'node-opcua';
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ProcessVariable } from '@scada/types';
import { SensorService } from './sensor.service';

@Injectable()
export class OpcuaClientService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OpcuaClientService.name);
  private client!: OPCUAClient;
  private session: any;
  private subscription!: ClientSubscription;

  private currentValues = new Map<string, ProcessVariable>([
    ['tank_1', { id: 'tank_1', name: 'Tank Level', value: 0, unit: '%', timestamp: Date.now() }],
    ['temp_1', { id: 'temp_1', name: 'Temperature', value: 0, unit: '°C', timestamp: Date.now() }],
  ]);

  constructor(private readonly sensorService: SensorService) {}

  onModuleInit() {
    this.connect().catch((err: Error) => {
      this.logger.error(`OPC-UA initial connection failed: ${err.message}`);
    });
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  private async connect() {
    const host = process.env.OPCUA_SERVER_HOST ?? 'localhost';
    const port = process.env.OPCUA_SERVER_PORT ?? '4840';
    const endpoint = `opc.tcp://${host}:${port}/SCADA`;

    this.client = OPCUAClient.create({
      applicationName: 'SCADA-Server',
      connectionStrategy: {
        initialDelay: 2000,
        maxRetry: 100,
      },
      securityMode: MessageSecurityMode.None,
      securityPolicy: SecurityPolicy.None,
      endpointMustExist: false,
    });

    this.client.on('backoff', (retry: number, delay: number) => {
      this.logger.warn(`Backoff attempt ${retry}, retrying in ${delay}ms`);
    });

    this.client.on('connection_reestablished', () => {
      this.logger.log('Connection reestablished');
    });

    try {
      await this.client.connect(endpoint);
      this.logger.log(`Connected to OPC-UA server at ${endpoint}`);

      this.session = await this.client.createSession();
      this.logger.log('Session created');

      this.subscription = await this.session.createSubscription2({
        requestedPublishingInterval: 1000,
        requestedLifetimeCount: 100,
        requestedMaxKeepAliveCount: 10,
        maxNotificationsPerPublish: 100,
        publishingEnabled: true,
        priority: 10,
      });

      this.subscribeToNode('ns=1;s=tank_1', 'tank_1', 'Tank Level', '%');
      this.subscribeToNode('ns=1;s=temp_1', 'temp_1', 'Temperature', '°C');
    } catch (err) {
      this.logger.error(`Failed to connect to OPC-UA: ${(err as Error).message}`);
    }
  }

  private subscribeToNode(nodeId: string, id: string, name: string, unit: string) {
    const monitoredItem = ClientMonitoredItem.create(
      this.subscription,
      { nodeId, attributeId: AttributeIds.Value },
      { samplingInterval: 1000, discardOldest: true, queueSize: 10 },
      TimestampsToReturn.Both,
    );

    monitoredItem.on('changed', (dataValue: DataValue) => {
      const raw = dataValue.value?.value;
      if (raw == null) return;

      const value = parseFloat((raw as number).toFixed(2));
      this.currentValues.set(id, { id, name, value, unit, timestamp: Date.now() });
      this.sensorService.updateReadings(Array.from(this.currentValues.values()));
    });

    monitoredItem.on('err', (errMsg: string) => {
      this.logger.error(`Monitor error on ${nodeId}: ${errMsg}`);
    });

    this.logger.log(`Subscribed to ${nodeId}`);
  }

  private async disconnect() {
    try {
      if (this.subscription) await this.subscription.terminate();
      if (this.session) await this.session.close();
      if (this.client) await this.client.disconnect();
      this.logger.log('OPC-UA client disconnected');
    } catch (err) {
      this.logger.error(`Disconnect error: ${(err as Error).message}`);
    }
  }
}
