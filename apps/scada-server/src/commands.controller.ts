import { Controller, Post, Body, Get, Query, HttpException, HttpStatus } from '@nestjs/common';
import { CommandService, Command, CommandRequest } from './command.service';

interface CommandDto {
  requestedBy: string;
}

@Controller('commands')
export class CommandsController {
  constructor(private readonly commandService: CommandService) {}

  /**
   * Execute pump start command
   * POST /commands/pump/P-101/start
   */
  @Post('pump/:deviceId/start')
  async startPump(
    @Body() dto: CommandDto,
    @Query('deviceId') deviceId?: string,
  ): Promise<Command> {
    // Support both URL param and query param for flexibility
    const id = deviceId || 'P-101';
    
    const command = await this.commandService.executeCommand({
      deviceId: id,
      type: 'PUMP_START',
      requestedBy: dto.requestedBy || 'operator',
    });

    if (command.status === 'REJECTED' || command.status === 'FAILED') {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          message: command.reason || 'Command failed',
          command,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return command;
  }

  /**
   * Execute pump stop command
   * POST /commands/pump/P-101/stop
   */
  @Post('pump/:deviceId/stop')
  async stopPump(
    @Body() dto: CommandDto,
    @Query('deviceId') deviceId?: string,
  ): Promise<Command> {
    const id = deviceId || 'P-101';
    
    const command = await this.commandService.executeCommand({
      deviceId: id,
      type: 'PUMP_STOP',
      requestedBy: dto.requestedBy || 'operator',
    });

    if (command.status === 'REJECTED' || command.status === 'FAILED') {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          message: command.reason || 'Command failed',
          command,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return command;
  }

  /**
   * Execute valve open command
   * POST /commands/valve/XV-101/open
   */
  @Post('valve/:deviceId/open')
  async openValve(
    @Body() dto: CommandDto,
    @Query('deviceId') deviceId?: string,
  ): Promise<Command> {
    const id = deviceId || 'XV-101';
    
    const command = await this.commandService.executeCommand({
      deviceId: id,
      type: 'VALVE_OPEN',
      requestedBy: dto.requestedBy || 'operator',
    });

    if (command.status === 'REJECTED' || command.status === 'FAILED') {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          message: command.reason || 'Command failed',
          command,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return command;
  }

  /**
   * Execute valve close command
   * POST /commands/valve/XV-101/close
   */
  @Post('valve/:deviceId/close')
  async closeValve(
    @Body() dto: CommandDto,
    @Query('deviceId') deviceId?: string,
  ): Promise<Command> {
    const id = deviceId || 'XV-101';
    
    const command = await this.commandService.executeCommand({
      deviceId: id,
      type: 'VALVE_CLOSE',
      requestedBy: dto.requestedBy || 'operator',
    });

    if (command.status === 'REJECTED' || command.status === 'FAILED') {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          message: command.reason || 'Command failed',
          command,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return command;
  }

  /**
   * Get active commands
   * GET /commands/active
   */
  @Get('active')
  getActiveCommands(): Command[] {
    return this.commandService.getActiveCommands();
  }
}
