import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Alarm, ProcessVariable } from '@scada/types';
import { ScadaEvent } from './event.service';

@WebSocketGateway({ cors: { origin: '*' } })
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  emitSensorData(readings: ProcessVariable[]): void {
    this.server.emit('sensor_data', readings);
  }

  emitAlarmData(alarms: Alarm[]): void {
    this.server.emit('alarm_data', alarms);
  }

  emitEventData(event: ScadaEvent): void {
    this.server.emit('event_data', event);
  }

  handleConnection(client: Socket): void {
    console.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    console.log(`Client disconnected: ${client.id}`);
  }
}
