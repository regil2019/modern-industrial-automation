import { Controller, Get, Query } from '@nestjs/common';
import { InfluxService, HistoryPoint } from './influx.service';

@Controller('history')
export class HistoryController {
  constructor(private readonly influx: InfluxService) {}

  @Get()
  async getHistory(
    @Query('range') range: string = '-1h',
  ): Promise<HistoryPoint[]> {
    return this.influx.queryReadings(range);
  }
}
