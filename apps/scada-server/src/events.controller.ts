import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { EventService, ScadaEvent, EventType, EventSeverity } from './event.service';

interface FsmEventDto {
  device: string;
  from: string;
  to: string;
  timestamp: number;
}

@Controller('events')
export class EventsController {
  constructor(private readonly eventService: EventService) {}

  @Get()
  async getEvents(
    @Query('limit') limit?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('type') type?: EventType,
    @Query('severity') severity?: EventSeverity,
    @Query('source') source?: string,
  ): Promise<ScadaEvent[]> {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.eventService.getEvents({
      limit: limitNum,
      start: start ?? '-24h',
      end: end ?? 'now()',
      type,
      severity,
      source,
    });
  }

  @Get('recent')
  getRecentEvents(@Query('limit') limit?: string): ScadaEvent[] {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.eventService.getRecentEvents(limitNum);
  }

  @Post('fsm')
  logFsmTransition(@Body() event: FsmEventDto): ScadaEvent {
    return this.eventService.logEvent({
      type: 'FSM_TRANSITION',
      severity: 'INFO',
      source: event.device,
      message: `${event.device} transitioned from ${event.from} to ${event.to}`,
    });
  }
}
