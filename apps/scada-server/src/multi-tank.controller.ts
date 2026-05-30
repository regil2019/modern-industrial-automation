import { Controller, Get, Post, Body, Param, HttpException, HttpStatus } from '@nestjs/common';
import { MultiTankService, TankUnitState } from './multi-tank.service';
import { AutoDiscoveryService } from './auto-discovery.service';

@Controller('multi-tank')
export class MultiTankController {
  constructor(
    private readonly multiTank: MultiTankService,
    private readonly discovery: AutoDiscoveryService,
  ) {}

  /**
   * Retorna estado de todas as unidades
   * GET /multi-tank/units
   */
  @Get('units')
  getAllUnits(): TankUnitState[] {
    return this.multiTank.getAllStates();
  }

  /**
   * Retorna estado de uma unidade específica
   * GET /multi-tank/units/UNIT-101
   */
  @Get('units/:unitId')
  getUnit(@Param('unitId') unitId: string): TankUnitState {
    const state = this.multiTank.getUnitState(unitId);
    if (!state) {
      throw new HttpException(
        { statusCode: HttpStatus.NOT_FOUND, message: `Unit ${unitId} not found` },
        HttpStatus.NOT_FOUND,
      );
    }
    return state;
  }

  /**
   * Executa comando em uma unidade
   * POST /multi-tank/units/UNIT-101/pump/start
   */
  @Post('units/:unitId/:device/:command')
  executeCommand(
    @Param('unitId') unitId: string,
    @Param('device') device: 'pump' | 'inletValve' | 'outletValve',
    @Param('command') command: string,
    @Body() body: { requestedBy?: string },
  ): { success: boolean; message: string } {
    const success = this.multiTank.executeCommand(unitId, device, command);
    
    if (!success) {
      throw new HttpException(
        { 
          statusCode: HttpStatus.BAD_REQUEST, 
          message: `Command ${command} on ${device} for ${unitId} failed or invalid`,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return {
      success: true,
      message: `${device} ${command} executed on ${unitId} by ${body.requestedBy || 'operator'}`,
    };
  }

  /**
   * Retorna estatísticas
   * GET /multi-tank/stats
   */
  @Get('stats')
  getStats() {
    return {
      ...this.multiTank.getStats(),
      config: this.multiTank.getConfig(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Retorna discovery (catálogo de dispositivos)
   * GET /multi-tank/discovery
   */
  @Get('discovery')
  getDiscovery() {
    return this.discovery.getDiscoveryForRest();
  }

  /**
   * Retorna lista simples de dispositivos
   * GET /multi-tank/devices
   */
  @Get('devices')
  getDeviceList() {
    return {
      devices: this.discovery.getDeviceList(),
      count: this.discovery.getDeviceList().length,
    };
  }

  /**
   * Retorna resumo em formato dashboard
   * GET /multi-tank/dashboard
   */
  @Get('dashboard')
  getDashboardSummary() {
    const states = this.multiTank.getAllStates();
    
    const criticalAlarms = states.filter(u => 
      u.tank.level > 95 || u.tank.level < 10
    ).length;

    const runningPumps = states.filter(u => 
      u.pump.fsm.state === 'RUNNING'
    ).length;

    const avgLevel = states.reduce((sum, u) => sum + u.tank.level, 0) / states.length;
    const minLevel = Math.min(...states.map(u => u.tank.level));
    const maxLevel = Math.max(...states.map(u => u.tank.level));

    return {
      summary: {
        totalUnits: states.length,
        runningPumps,
        criticalAlarms,
        avgLevel: parseFloat(avgLevel.toFixed(1)),
        minLevel: parseFloat(minLevel.toFixed(1)),
        maxLevel: parseFloat(maxLevel.toFixed(1)),
      },
      units: states.map(u => ({
        unitId: u.unitId,
        level: parseFloat(u.tank.level.toFixed(1)),
        pumpState: u.pump.fsm.state,
        hasAlarm: u.tank.level > 95 || u.tank.level < 10,
      })),
      timestamp: new Date().toISOString(),
    };
  }
}
