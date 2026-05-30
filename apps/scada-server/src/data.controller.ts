import { Controller, Post, Body } from '@nestjs/common';
import { ProcessVariable } from '@scada/types';
import { SensorService } from './sensor.service';

@Controller('data')
export class DataController {
  constructor(private readonly sensorService: SensorService) {}

  @Post()
  update(@Body() readings: ProcessVariable[]): { success: boolean } {
    this.sensorService.updateReadings(readings);
    return { success: true };
  }
}
