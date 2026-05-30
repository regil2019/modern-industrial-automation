import { Module } from '@nestjs/common';
import { EventsGateway } from './events.gateway';
import { SensorService } from './sensor.service';
import { DataController } from './data.controller';
import { AlarmEngineService } from './alarm-engine.service';
import { AlarmsController } from './alarms.controller';
import { InfluxService } from './influx.service';
import { OpcuaClientService } from './opcua-client.service';
import { HistoryController } from './history.controller';
import { EventService } from './event.service';
import { EventsController } from './events.controller';
import { CommandService } from './command.service';
import { CommandsController } from './commands.controller';
import { MqttBridgeService } from './mqtt-bridge.service';
import { MqttController } from './mqtt.controller';
import { MultiTankService } from './multi-tank.service';
import { AutoDiscoveryService } from './auto-discovery.service';
import { MultiTankController } from './multi-tank.controller';
import { ModbusService } from './modbus.service';
import { ModbusController } from './modbus.controller';

@Module({
  controllers: [DataController, AlarmsController, HistoryController, EventsController, CommandsController, MqttController, MultiTankController, ModbusController],
  providers: [EventsGateway, SensorService, AlarmEngineService, InfluxService, OpcuaClientService, EventService, CommandService, MqttBridgeService, MultiTankService, AutoDiscoveryService, ModbusService],
})
export class AppModule {}
