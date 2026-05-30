import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { Alarm } from '@scada/types';
import { SensorService } from './sensor.service';

type AckAlarmBody = {
  acknowledgedBy?: string;
};

@Controller('alarms')
export class AlarmsController {
  constructor(private readonly sensorService: SensorService) {}

  @Get()
  getActiveAlarms(): Alarm[] {
    return this.sensorService.getActiveAlarms();
  }

  @Post(':id/ack')
  acknowledgeAlarm(
    @Param('id') id: string,
    @Body() body: AckAlarmBody
  ): { success: boolean; alarm: Alarm } {
    const acknowledgedBy = body?.acknowledgedBy?.trim() || 'operator';
    const alarm = this.sensorService.acknowledgeAlarm(id, acknowledgedBy);

    if (!alarm) {
      throw new NotFoundException(`Alarm ${id} not found`);
    }

    return { success: true, alarm };
  }
}
