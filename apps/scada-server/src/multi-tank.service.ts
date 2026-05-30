import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ProcessUnit, createProcessUnit, calculateTankLevel, PumpFSM, ValveFSM, transitionPumpFSM, transitionValveFSM } from '@scada/domain';
import { MqttBridgeService, MqttTagValue, MqttAlarmPayload } from './mqtt-bridge.service';
import { EventService } from './event.service';
import { EventEmitter } from 'events';

/**
 * Multi-Tank Service — Gerencia N unidades de processo dinamicamente
 *
 * Cada unidade (UNIT-xxx) contém:
 * - 1 Tanque (TK-xxx)
 * - 1 Bomba (P-xxx)
 * - 2 Válvulas (XV-xxxA entrada, XV-xxxB saída)
 */

export interface TankUnitState {
  unitId: string;
  tank: {
    level: number;
    levelMm: number;
    volumeLiters: number;
    temperature: number;
    density: number;
    mass: number;
    pressure: number;
    inletFlow: number;
    outletFlow: number;
  };
  pump: {
    fsm: PumpFSM;
    suctionPressure: number;
    dischargePressure: number;
    runtimeHours: number;
    runtimeMinutes: number;
    serviceInterval: number;
    indicators: {
      powered: boolean;
      ready: boolean;
      overheating: boolean;
      dryRun: boolean;
      maxPressure: boolean;
    };
  };
  inletValve: ValveFSM;
  outletValve: ValveFSM;
}

export interface MultiTankConfig {
  startUnit: number;      // 101
  unitCount: number;      // 10 (cria 101-110)
  simulationIntervalMs: number;
}

@Injectable()
export class MultiTankService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MultiTankService.name);
  private units = new Map<string, ProcessUnit>();
  private simulationInterval: NodeJS.Timeout | null = null;
  private cycleCount = 0;

  // Configuração padrão: 10 tanques (101-110)
  private config: MultiTankConfig = {
    startUnit: 101,
    unitCount: 10,
    simulationIntervalMs: 1000,
  };

  constructor(
    private readonly mqttBridge: MqttBridgeService,
    private readonly eventService: EventService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.initializeUnits();
    this.startSimulation();
    this.logger.log(`🚀 MultiTankService iniciado: ${this.config.unitCount} unidades (${this.config.startUnit}-${this.config.startUnit + this.config.unitCount - 1})`);
    
    // Log startup event
    this.eventService.logEvent({
      type: 'SYSTEM',
      severity: 'INFO',
      source: 'MultiTankService',
      message: `Multi-tank system initialized with ${this.config.unitCount} units`,
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.stopSimulation();
  }

  /**
   * Inicializa N unidades de processo
   */
  private initializeUnits(): void {
    for (let i = 0; i < this.config.unitCount; i++) {
      const unitNum = this.config.startUnit + i;
      const unit = createProcessUnit(unitNum);
      
      // Variação inicial para não começarem todos iguais
      unit.tank.logic.level = 30 + Math.random() * 40;  // 30-70%
      unit.tank.logic.temperature = 20 + Math.random() * 15;  // 20-35°C
      
      this.units.set(unit.unitId, unit);
    }
  }

  /**
   * Inicia ciclo de simulação
   */
  private startSimulation(): void {
    this.simulationInterval = setInterval(() => {
      this.simulationCycle();
    }, this.config.simulationIntervalMs);
  }

  /**
   * Para simulação
   */
  private stopSimulation(): void {
    if (this.simulationInterval) {
      clearInterval(this.simulationInterval);
      this.simulationInterval = null;
    }
  }

  /**
   * Ciclo de simulação — atualiza todos os tanques
   */
  private simulationCycle(): void {
    this.cycleCount++;
    const currentTime = Date.now();

    this.units.forEach((unit, unitId) => {
      // 1. Atualiza dinâmica do tanque (nível baseado em fluxos)
      const newLevel = calculateTankLevel(
        unit.tank.logic.level,
        1000,  // deltaTimeMs = 1 segundo
        {
          ...unit.tank.dynamics,
          inletValvePosition: unit.inletValve.fsm.position,
          outletValvePosition: unit.outletValve.fsm.position,
          pumpRunning: unit.pump.fsm.state === 'RUNNING',
        }
      );
      unit.tank.logic.level = newLevel;

      // 2. Atualiza FSMs (transições automáticas)
      // Pump: STARTING → RUNNING após 3s
      unit.pump.fsm = transitionPumpFSM(
        unit.pump.fsm,
        { type: 'START', requestedBy: 'auto', timestamp: currentTime },
        currentTime,
        {
          inletValveOpen: unit.inletValve.fsm.state === 'OPEN',
          outletValveOpen: unit.outletValve.fsm.state === 'OPEN',
          tankLevel: unit.tank.logic.level,
          motorCurrent: unit.pump.fsm.state === 'RUNNING' ? 25 : 0,
        }
      );

      // Valves: OPENING/CLOSING → OPEN/CLOSED
      unit.inletValve.fsm = transitionValveFSM(
        unit.inletValve.fsm,
        { type: 'OPEN', requestedBy: 'auto', timestamp: currentTime },
        currentTime,
        { zso: unit.inletValve.fsm.position > 95, zsc: unit.inletValve.fsm.position < 5 },
        { pumpRunning: unit.pump.fsm.state === 'RUNNING' }
      );

      unit.outletValve.fsm = transitionValveFSM(
        unit.outletValve.fsm,
        { type: 'OPEN', requestedBy: 'auto', timestamp: currentTime },
        currentTime,
        { zso: unit.outletValve.fsm.position > 95, zsc: unit.outletValve.fsm.position < 5 },
        { pumpRunning: unit.pump.fsm.state === 'RUNNING' }
      );

      // 3. Simula variação de temperatura
      const tempVariation = (Math.random() - 0.5) * 0.5;  // ±0.25°C
      unit.tank.logic.temperature = Math.max(15, Math.min(40, 
        unit.tank.logic.temperature + tempVariation
      ));

      // 4. Publica no MQTT (a cada 5 ciclos para não saturar)
      if (this.cycleCount % 5 === 0) {
        this.publishUnitToMqtt(unit);
      }
    });

    // 5. Emite evento com estado atualizado
    this.emit('stateUpdated', this.getAllStates());
  }

  /**
   * Publica todas as tags de uma unidade para MQTT
   */
  private publishUnitToMqtt(unit: ProcessUnit): void {
    if (!this.mqttBridge.isMqttConnected()) return;

    const timestamp = new Date().toISOString();
    // Extract unit number from unitId (e.g., "UNIT-101" → 101)
    const unitNum = parseInt(unit.unitId.split('-')[1], 10);

    // Tank tags
    const tankTags: MqttTagValue[] = [
      { tagId: `TK-${unitNum}.LEVEL`, value: parseFloat(unit.tank.logic.level.toFixed(2)), timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `TK-${unitNum}.TEMP`, value: parseFloat(unit.tank.logic.temperature.toFixed(2)), timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `TK-${unitNum}.HH`, value: unit.tank.logic.level > 95, timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `TK-${unitNum}.H`, value: unit.tank.logic.level > 85, timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `TK-${unitNum}.L`, value: unit.tank.logic.level < 20, timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `TK-${unitNum}.LL`, value: unit.tank.logic.level < 10, timestamp, quality: 'GOOD', source: 'calculated' },
    ];

    // Pump tags
    const pumpTags: MqttTagValue[] = [
      { tagId: `P-${unitNum}.STATUS`, value: unit.pump.fsm.state, timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `P-${unitNum}.RUNNING`, value: unit.pump.fsm.state === 'RUNNING', timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `P-${unitNum}.RUNTIME`, value: Math.floor(unit.pump.fsm.runTime / 1000), timestamp, quality: 'GOOD', source: 'calculated' },
    ];

    // Valve tags
    const valveTags: MqttTagValue[] = [
      { tagId: `XV-${unitNum}A.POSITION`, value: Math.floor(unit.inletValve.fsm.position), timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `XV-${unitNum}A.ZSO`, value: unit.inletValve.fsm.state === 'OPEN', timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `XV-${unitNum}A.ZSC`, value: unit.inletValve.fsm.state === 'CLOSED', timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `XV-${unitNum}B.POSITION`, value: Math.floor(unit.outletValve.fsm.position), timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `XV-${unitNum}B.ZSO`, value: unit.outletValve.fsm.state === 'OPEN', timestamp, quality: 'GOOD', source: 'calculated' },
      { tagId: `XV-${unitNum}B.ZSC`, value: unit.outletValve.fsm.state === 'CLOSED', timestamp, quality: 'GOOD', source: 'calculated' },
    ];

    // Publica todas as tags
    [...tankTags, ...pumpTags, ...valveTags].forEach(tag => {
      this.mqttBridge.publishTag(tag, true);
    });

    // Verifica alarmes
    this.checkAndPublishAlarms(unit, timestamp);
  }

  /**
   * Verifica alarmes e publica se necessário
   */
  private checkAndPublishAlarms(unit: ProcessUnit, timestamp: string): void {
    const unitNum = parseInt(unit.unitId.split('-')[1], 10);
    const alarms: MqttAlarmPayload[] = [];

    // HH Alarm
    if (unit.tank.logic.level > 95) {
      alarms.push({
        alarmTagId: `TK-${unitNum}.HH`,
        deviceId: `TK-${unitNum}`,
        severity: 'EMERGENCY',
        state: 'ACTIVE',
        message: `Tank ${unitNum} High-High Level: ${unit.tank.logic.level.toFixed(1)}%`,
        timestamp,
        operatorAction: 'STOP inlet pump, open outlet valve immediately',
      });
    }

    // LL Alarm
    if (unit.tank.logic.level < 10) {
      alarms.push({
        alarmTagId: `TK-${unitNum}.LL`,
        deviceId: `TK-${unitNum}`,
        severity: 'CRITICAL',
        state: 'ACTIVE',
        message: `Tank ${unitNum} Low-Low Level: ${unit.tank.logic.level.toFixed(1)}%`,
        timestamp,
        operatorAction: 'STOP pump immediately - cavitation risk',
      });
    }

    // Cavitation
    if (unit.pump.fsm.state === 'RUNNING' && unit.tank.logic.level < 15) {
      alarms.push({
        alarmTagId: `P-${unitNum}.CAVITATION`,
        deviceId: `P-${unitNum}`,
        severity: 'EMERGENCY',
        state: 'ACTIVE',
        message: `Pump ${unitNum} cavitation risk - low level`,
        timestamp,
        operatorAction: 'EMERGENCY STOP pump',
      });
    }

    alarms.forEach(alarm => this.mqttBridge.publishAlarm(alarm));
  }

  /**
   * Executa comando em uma unidade
   */
  executeCommand(unitId: string, device: 'pump' | 'inletValve' | 'outletValve', command: string): boolean {
    const unit = this.units.get(unitId);
    if (!unit) return false;

    const currentTime = Date.now();

    if (device === 'pump') {
      if (command === 'START' && unit.pump.fsm.state === 'STOPPED') {
        unit.pump.fsm = transitionPumpFSM(
          unit.pump.fsm,
          { type: 'START', requestedBy: 'operator', timestamp: currentTime },
          currentTime,
          {
            inletValveOpen: unit.inletValve.fsm.state === 'OPEN',
            outletValveOpen: unit.outletValve.fsm.state === 'OPEN',
            tankLevel: unit.tank.logic.level,
            motorCurrent: 0,
          }
        );
        this.publishUnitToMqtt(unit);
        this.eventService.logEvent({
          type: 'FSM_TRANSITION',
          severity: 'INFO',
          source: `${unitId}.PUMP`,
          message: `Pump START command executed`,
        });
        return true;
      } else if (command === 'STOP' && unit.pump.fsm.state === 'RUNNING') {
        unit.pump.fsm = transitionPumpFSM(
          unit.pump.fsm,
          { type: 'STOP', requestedBy: 'operator', timestamp: currentTime },
          currentTime,
          {
            inletValveOpen: unit.inletValve.fsm.state === 'OPEN',
            outletValveOpen: unit.outletValve.fsm.state === 'OPEN',
            tankLevel: unit.tank.logic.level,
            motorCurrent: 25,
          }
        );
        this.publishUnitToMqtt(unit);
        this.eventService.logEvent({
          type: 'FSM_TRANSITION',
          severity: 'INFO',
          source: `${unitId}.PUMP`,
          message: `Pump STOP command executed`,
        });
        return true;
      }
    }

    // Valves...
    if (device === 'outletValve' && command === 'OPEN') {
      unit.outletValve.fsm = transitionValveFSM(
        unit.outletValve.fsm,
        { type: 'OPEN', requestedBy: 'operator', timestamp: currentTime },
        currentTime,
        { zso: false, zsc: false },
        { pumpRunning: unit.pump.fsm.state === 'RUNNING' }
      );
      this.publishUnitToMqtt(unit);
      this.eventService.logEvent({
        type: 'FSM_TRANSITION',
        severity: 'INFO',
        source: `${unitId}.OUTLET_VALVE`,
        message: `Outlet valve OPEN command executed`,
      });
      return true;
    }

    return false;
  }

  /**
   * Retorna estado de todas as unidades com cálculos detalhados GLP
   */
  getAllStates(): TankUnitState[] {
    const states: TankUnitState[] = [];
    
    this.units.forEach((unit) => {
      const unitNum = parseInt(unit.unitId.split('-')[1], 10);
      
      // Cálculos GLP (Gás Liquefeito de Petróleo)
      const tankHeightMm = 10000; // 10 metros = 10000 mm
      const tankDiameterM = 5;    // 5 metros de diâmetro
      const tankArea = Math.PI * Math.pow(tankDiameterM / 2, 2); // Área em m²
      const tankVolumeM3 = tankArea * (tankHeightMm / 1000); // Volume em m³
      const tankVolumeLiters = tankVolumeM3 * 1000; // Volume em litros
      
      const levelMm = (unit.tank.logic.level / 100) * tankHeightMm;
      const volumeLiters = (unit.tank.logic.level / 100) * tankVolumeLiters;
      
      // Densidade do GLP em função da temperatura (aproximação)
      const baseDensity = 550; // kg/m³ a 20°C
      const tempC = unit.tank.logic.temperature;
      const density = baseDensity * (1 - 0.002 * (tempC - 20)); // kg/m³
      
      const mass = (volumeLiters / 1000) * density; // kg
      
      // Pressões (simulação)
      const isPumpRunning = unit.pump.fsm.state === 'RUNNING';
      const suctionPressure = isPumpRunning ? 0.15 + (Math.random() * 0.02) : 0.05 + (Math.random() * 0.01);
      const dischargePressure = isPumpRunning ? 0.5 + (Math.random() * 0.05) : 0.1 + (Math.random() * 0.02);
      
      // Runtime
      const runtimeMs = unit.pump.fsm.runTime || 0;
      const runtimeHours = Math.floor(runtimeMs / 3600000);
      const runtimeMinutes = Math.floor((runtimeMs % 3600000) / 60000);
      const serviceInterval = 2000; // 2000 horas de intervalo de serviço
      
      // Indicadores de estado
      const indicators = {
        powered: unit.pump.fsm.state !== 'FAULT',
        ready: unit.pump.fsm.state === 'STOPPED' || unit.pump.fsm.state === 'RUNNING',
        overheating: tempC > 60,
        dryRun: unit.tank.logic.level < 15 && isPumpRunning,
        maxPressure: dischargePressure > 0.6,
      };
      
      const state: TankUnitState = {
        unitId: unit.unitId,
        tank: {
          level: unit.tank.logic.level,
          levelMm: parseFloat(levelMm.toFixed(0)),
          volumeLiters: parseFloat(volumeLiters.toFixed(2)),
          temperature: unit.tank.logic.temperature,
          density: parseFloat(density.toFixed(4)),
          mass: parseFloat(mass.toFixed(2)),
          pressure: unit.tank.logic.pressure,
          inletFlow: unit.tank.logic.inletFlow,
          outletFlow: unit.tank.logic.outletFlow,
        },
        pump: {
          fsm: unit.pump.fsm,
          suctionPressure: parseFloat(suctionPressure.toFixed(3)),
          dischargePressure: parseFloat(dischargePressure.toFixed(3)),
          runtimeHours,
          runtimeMinutes,
          serviceInterval,
          indicators,
        },
        inletValve: unit.inletValve.fsm,
        outletValve: unit.outletValve.fsm,
      };
      
      states.push(state);
    });
    
    return states;
  }

  /**
   * Retorna estado de uma unidade específica
   */
  getUnitState(unitId: string): TankUnitState | undefined {
    const unit = this.units.get(unitId);
    if (!unit) return undefined;

    const unitNum = parseInt(unit.unitId.split('-')[1], 10);
    
    // Cálculos GLP (mesma lógica de getAllStates)
    const tankHeightMm = 10000;
    const tankDiameterM = 5;
    const tankArea = Math.PI * Math.pow(tankDiameterM / 2, 2);
    const tankVolumeM3 = tankArea * (tankHeightMm / 1000);
    const tankVolumeLiters = tankVolumeM3 * 1000;
    
    const levelMm = (unit.tank.logic.level / 100) * tankHeightMm;
    const volumeLiters = (unit.tank.logic.level / 100) * tankVolumeLiters;
    
    const baseDensity = 550;
    const tempC = unit.tank.logic.temperature;
    const density = baseDensity * (1 - 0.002 * (tempC - 20));
    
    const mass = (volumeLiters / 1000) * density;
    
    const isPumpRunning = unit.pump.fsm.state === 'RUNNING';
    const suctionPressure = isPumpRunning ? 0.15 + (Math.random() * 0.02) : 0.05 + (Math.random() * 0.01);
    const dischargePressure = isPumpRunning ? 0.5 + (Math.random() * 0.05) : 0.1 + (Math.random() * 0.02);
    
    const runtimeMs = unit.pump.fsm.runTime || 0;
    const runtimeHours = Math.floor(runtimeMs / 3600000);
    const runtimeMinutes = Math.floor((runtimeMs % 3600000) / 60000);
    const serviceInterval = 2000;
    
    const indicators = {
      powered: unit.pump.fsm.state !== 'FAULT',
      ready: unit.pump.fsm.state === 'STOPPED' || unit.pump.fsm.state === 'RUNNING',
      overheating: tempC > 60,
      dryRun: unit.tank.logic.level < 15 && isPumpRunning,
      maxPressure: dischargePressure > 0.6,
    };

    return {
      unitId: unit.unitId,
      tank: {
        level: unit.tank.logic.level,
        levelMm: parseFloat(levelMm.toFixed(0)),
        volumeLiters: parseFloat(volumeLiters.toFixed(2)),
        temperature: unit.tank.logic.temperature,
        density: parseFloat(density.toFixed(4)),
        mass: parseFloat(mass.toFixed(2)),
        pressure: unit.tank.logic.pressure,
        inletFlow: unit.tank.logic.inletFlow,
        outletFlow: unit.tank.logic.outletFlow,
      },
      pump: {
        fsm: unit.pump.fsm,
        suctionPressure: parseFloat(suctionPressure.toFixed(3)),
        dischargePressure: parseFloat(dischargePressure.toFixed(3)),
        runtimeHours,
        runtimeMinutes,
        serviceInterval,
        indicators,
      },
      inletValve: unit.inletValve.fsm,
      outletValve: unit.outletValve.fsm,
    };
  }

  /**
   * Retorna configuração atual
   */
  getConfig(): MultiTankConfig {
    return { ...this.config };
  }

  /**
   * Retorna estatísticas
   */
  getStats(): { unitCount: number; cycleCount: number; simulationRunning: boolean } {
    return {
      unitCount: this.units.size,
      cycleCount: this.cycleCount,
      simulationRunning: this.simulationInterval !== null,
    };
  }
}
