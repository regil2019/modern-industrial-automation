import { Controller, Get, Post, Body, Param, HttpException, HttpStatus, Query } from '@nestjs/common';
import { ModbusService } from './modbus.service';
import { ModbusWriteRequest } from './modbus.types';

@Controller('modbus')
export class ModbusController {
  constructor(private readonly modbusService: ModbusService) {}

  /**
   * Get Modbus service statistics
   * GET /modbus/stats
   */
  @Get('stats')
  getStats() {
    return {
      ...this.modbusService.getStats(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get PLC connection status
   * GET /modbus/plcs
   */
  @Get('plcs')
  getPLCStatus() {
    return {
      plcs: this.modbusService.getConnectionStatus(),
      count: this.modbusService.getConnectionStatus().length,
    };
  }

  /**
   * Get all tag mappings
   * GET /modbus/tags
   */
  @Get('tags')
  getTagMappings(
    @Query('plcId') plcId?: string,
    @Query('tagId') tagId?: string,
  ) {
    let mappings = this.modbusService.getTagMappings();

    if (plcId) {
      mappings = mappings.filter(m => m.plcId === plcId);
    }

    if (tagId) {
      mappings = mappings.filter(m => m.tagId.includes(tagId));
    }

    return {
      tags: mappings,
      count: mappings.length,
    };
  }

  /**
   * Get specific tag mapping
   * GET /modbus/tags/TK-101.LEVEL
   */
  @Get('tags/:tagId')
  getTagMapping(@Param('tagId') tagId: string) {
    // URL decode the tagId (handles dots in URL)
    const decodedTagId = decodeURIComponent(tagId);
    const mapping = this.modbusService.getTagMapping(decodedTagId);

    if (!mapping) {
      throw new HttpException(
        { statusCode: HttpStatus.NOT_FOUND, message: `Tag ${decodedTagId} not found` },
        HttpStatus.NOT_FOUND,
      );
    }

    return mapping;
  }

  /**
   * Read a tag value immediately
   * GET /modbus/read/TK-101.LEVEL
   */
  @Get('read/:tagId')
  async readTag(@Param('tagId') tagId: string) {
    const decodedTagId = decodeURIComponent(tagId);
    const result = await this.modbusService.readTag(decodedTagId);

    if (!result) {
      throw new HttpException(
        { statusCode: HttpStatus.NOT_FOUND, message: `Tag ${decodedTagId} not found` },
        HttpStatus.NOT_FOUND,
      );
    }

    return result;
  }

  /**
   * Write to a tag
   * POST /modbus/write
   */
  @Post('write')
  async writeTag(@Body() request: ModbusWriteRequest) {
    if (!request.tagId || request.value === undefined) {
      throw new HttpException(
        { statusCode: HttpStatus.BAD_REQUEST, message: 'tagId and value are required' },
        HttpStatus.BAD_REQUEST,
      );
    }

    const result = await this.modbusService.writeTag(request);

    if (!result.success) {
      throw new HttpException(
        { statusCode: HttpStatus.BAD_REQUEST, message: result.error },
        HttpStatus.BAD_REQUEST,
      );
    }

    return {
      success: true,
      tagId: request.tagId,
      value: request.value,
      requestedBy: request.requestedBy || 'operator',
    };
  }

  /**
   * Bulk write to multiple tags
   * POST /modbus/write-bulk
   */
  @Post('write-bulk')
  async writeBulk(@Body() requests: ModbusWriteRequest[]) {
    if (!Array.isArray(requests) || requests.length === 0) {
      throw new HttpException(
        { statusCode: HttpStatus.BAD_REQUEST, message: 'Array of write requests required' },
        HttpStatus.BAD_REQUEST,
      );
    }

    const results = await Promise.all(
      requests.map(r => this.modbusService.writeTag(r))
    );

    const successCount = results.filter(r => r.success).length;

    return {
      success: successCount === requests.length,
      total: requests.length,
      successCount,
      failedCount: requests.length - successCount,
      results,
    };
  }

  /**
   * Get ISA-100 style summary
   * GET /modbus/isa100
   */
  @Get('isa100')
  getISA100Summary() {
    const mappings = this.modbusService.getTagMappings();
    const plcs = this.modbusService.getConnectionStatus();

    // Group by device (TK-101, P-101, etc.)
    const devices = new Map<string, { tagId: string; value?: number | boolean; plc: string }[]>();

    mappings.forEach(m => {
      const deviceId = m.tagId.split('.')[0];
      if (!devices.has(deviceId)) {
        devices.set(deviceId, []);
      }
      devices.get(deviceId)!.push({
        tagId: m.tagId,
        plc: m.plcId,
      });
    });

    return {
      schema: 'ISA-100-Modbus-v1',
      timestamp: new Date().toISOString(),
      plcs: plcs.map(p => ({
        id: p.id,
        name: p.name,
        host: p.host,
        port: p.port,
        connected: p.connected,
      })),
      devices: Array.from(devices.entries()).map(([deviceId, tags]) => ({
        deviceId,
        type: deviceId.startsWith('TK') ? 'TK' :
              deviceId.startsWith('P') ? 'P' :
              deviceId.startsWith('XV') ? 'XV' : 'UNKNOWN',
        tags: tags.map(t => ({
          tagId: t.tagId,
          suffix: t.tagId.split('.')[1],
        })),
      })),
      totalTags: mappings.length,
    };
  }

  /**
   * Diagnostic endpoint - test read all tags from a PLC
   * GET /modbus/diagnostic/read-all?plcId=PLC-101
   */
  @Get('diagnostic/read-all')
  async diagnosticReadAll(@Query('plcId') plcId?: string) {
    if (!plcId) {
      throw new HttpException(
        { statusCode: HttpStatus.BAD_REQUEST, message: 'plcId query parameter required' },
        HttpStatus.BAD_REQUEST,
      );
    }

    const mappings = this.modbusService.getTagMappings()
      .filter(m => m.plcId === plcId);

    const results = await Promise.all(
      mappings.map(m => this.modbusService.readTag(m.tagId))
    );

    const successCount = results.filter(r => r && r.quality === 'GOOD').length;

    return {
      plcId,
      total: mappings.length,
      success: successCount,
      failed: mappings.length - successCount,
      tags: results.filter(r => r !== null),
      timestamp: new Date().toISOString(),
    };
  }
}
