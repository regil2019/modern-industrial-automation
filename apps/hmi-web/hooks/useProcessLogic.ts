import { useRef, useMemo } from 'react';
import type { ProcessVariable } from '@scada/types';

type Trend = 'UP' | 'DOWN' | 'STABLE';
type PumpState = 'STOP' | 'STARTING' | 'RUN' | 'STOPPING';
type ValveState = 'CLSD' | 'OPENING' | 'OPEN' | 'CLOSING';

type FsmTransitionEvent = {
  device: string;
  from: string;
  to: string;
  timestamp: number;
};

type ProcessLogic = {
  tankLevel: number;
  temperature: number;
  trend: Trend;
  pumpState: PumpState;
  valveInState: ValveState;
  valveOutState: ValveState;
  fsmTransitions: FsmTransitionEvent[];
};

const CONFIG = {
  pump: {
    start: 22,
    stop: 18,
    transitionTime: 1000,
  },
  valveIn: {
    open: 83,
    close: 87,
    transitionTime: 700,
  },
  valveOut: {
    open: 17,
    close: 13,
    transitionTime: 700,
  },
} as const;

function getNumeric(readings: ProcessVariable[], id: string): number | null {
  const r = readings.find((x) => x.id === id);
  return typeof r?.value === 'number' ? r.value : null;
}

export function useProcessLogic(readings: ProcessVariable[]): ProcessLogic {
  const prevTankRef = useRef<number | null>(null);

  const pumpStateRef = useRef<PumpState>('STOP');
  const pumpTransitionStartRef = useRef<number | null>(null);
  const prevPumpStateRef = useRef<PumpState>('STOP');

  const valveInStateRef = useRef<ValveState>('CLSD');
  const valveInTransitionStartRef = useRef<number | null>(null);
  const prevValveInStateRef = useRef<ValveState>('CLSD');

  const valveOutStateRef = useRef<ValveState>('CLSD');
  const valveOutTransitionStartRef = useRef<number | null>(null);
  const prevValveOutStateRef = useRef<ValveState>('CLSD');

  // Track FSM transitions for event emission
  const fsmTransitionsRef = useRef<FsmTransitionEvent[]>([]);

  const tankLevel = getNumeric(readings, 'tank_1') ?? 50;
  const temperature = getNumeric(readings, 'temp_1') ?? Number.NaN;

  const prev = prevTankRef.current;
  prevTankRef.current = tankLevel;

  const trend: Trend = useMemo(() => {
    if (prev === null) return 'STABLE';
    if (tankLevel > prev) return 'UP';
    if (tankLevel < prev) return 'DOWN';
    return 'STABLE';
  }, [prev, tankLevel]);

  const now = Date.now();

  const pumpState: PumpState = useMemo(() => {
    const currentState = pumpStateRef.current;

    if (currentState === 'STOP') {
      if (tankLevel >= CONFIG.pump.start) {
        pumpStateRef.current = 'STARTING';
        pumpTransitionStartRef.current = now;
        // Record transition
        if (prevPumpStateRef.current !== 'STARTING') {
          fsmTransitionsRef.current.push({
            device: 'P-101',
            from: prevPumpStateRef.current,
            to: 'STARTING',
            timestamp: now,
          });
          prevPumpStateRef.current = 'STARTING';
        }
        return 'STARTING';
      }
      return 'STOP';
    }

    if (currentState === 'STARTING') {
      const startTime = pumpTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.pump.transitionTime) {
        pumpStateRef.current = 'RUN';
        pumpTransitionStartRef.current = null;
        // Record transition
        if (prevPumpStateRef.current !== 'RUN') {
          fsmTransitionsRef.current.push({
            device: 'P-101',
            from: 'STARTING',
            to: 'RUN',
            timestamp: now,
          });
          prevPumpStateRef.current = 'RUN';
        }
        return 'RUN';
      }
      return 'STARTING';
    }

    if (currentState === 'RUN') {
      if (tankLevel <= CONFIG.pump.stop) {
        pumpStateRef.current = 'STOPPING';
        pumpTransitionStartRef.current = now;
        // Record transition
        if (prevPumpStateRef.current !== 'STOPPING') {
          fsmTransitionsRef.current.push({
            device: 'P-101',
            from: 'RUN',
            to: 'STOPPING',
            timestamp: now,
          });
          prevPumpStateRef.current = 'STOPPING';
        }
        return 'STOPPING';
      }
      return 'RUN';
    }

    if (currentState === 'STOPPING') {
      const startTime = pumpTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.pump.transitionTime) {
        pumpStateRef.current = 'STOP';
        pumpTransitionStartRef.current = null;
        // Record transition
        if (prevPumpStateRef.current !== 'STOP') {
          fsmTransitionsRef.current.push({
            device: 'P-101',
            from: 'STOPPING',
            to: 'STOP',
            timestamp: now,
          });
          prevPumpStateRef.current = 'STOP';
        }
        return 'STOP';
      }
      return 'STOPPING';
    }

    return currentState;
  }, [tankLevel, now]);

  const valveInState: ValveState = useMemo(() => {
    const currentState = valveInStateRef.current;

    if (currentState === 'CLSD') {
      if (tankLevel < CONFIG.valveIn.open) {
        valveInStateRef.current = 'OPENING';
        valveInTransitionStartRef.current = now;
        if (prevValveInStateRef.current !== 'OPENING') {
          fsmTransitionsRef.current.push({
            device: 'XV-101',
            from: prevValveInStateRef.current,
            to: 'OPENING',
            timestamp: now,
          });
          prevValveInStateRef.current = 'OPENING';
        }
        return 'OPENING';
      }
      return 'CLSD';
    }

    if (currentState === 'OPENING') {
      const startTime = valveInTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.valveIn.transitionTime) {
        valveInStateRef.current = 'OPEN';
        valveInTransitionStartRef.current = null;
        if (prevValveInStateRef.current !== 'OPEN') {
          fsmTransitionsRef.current.push({
            device: 'XV-101',
            from: 'OPENING',
            to: 'OPEN',
            timestamp: now,
          });
          prevValveInStateRef.current = 'OPEN';
        }
        return 'OPEN';
      }
      return 'OPENING';
    }

    if (currentState === 'OPEN') {
      if (tankLevel > CONFIG.valveIn.close) {
        valveInStateRef.current = 'CLOSING';
        valveInTransitionStartRef.current = now;
        if (prevValveInStateRef.current !== 'CLOSING') {
          fsmTransitionsRef.current.push({
            device: 'XV-101',
            from: 'OPEN',
            to: 'CLOSING',
            timestamp: now,
          });
          prevValveInStateRef.current = 'CLOSING';
        }
        return 'CLOSING';
      }
      return 'OPEN';
    }

    if (currentState === 'CLOSING') {
      const startTime = valveInTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.valveIn.transitionTime) {
        valveInStateRef.current = 'CLSD';
        valveInTransitionStartRef.current = null;
        if (prevValveInStateRef.current !== 'CLSD') {
          fsmTransitionsRef.current.push({
            device: 'XV-101',
            from: 'CLOSING',
            to: 'CLSD',
            timestamp: now,
          });
          prevValveInStateRef.current = 'CLSD';
        }
        return 'CLSD';
      }
      return 'CLOSING';
    }

    return currentState;
  }, [tankLevel, now]);

  const valveOutState: ValveState = useMemo(() => {
    const currentState = valveOutStateRef.current;

    if (currentState === 'CLSD') {
      if (tankLevel > CONFIG.valveOut.open) {
        valveOutStateRef.current = 'OPENING';
        valveOutTransitionStartRef.current = now;
        if (prevValveOutStateRef.current !== 'OPENING') {
          fsmTransitionsRef.current.push({
            device: 'XV-102',
            from: prevValveOutStateRef.current,
            to: 'OPENING',
            timestamp: now,
          });
          prevValveOutStateRef.current = 'OPENING';
        }
        return 'OPENING';
      }
      return 'CLSD';
    }

    if (currentState === 'OPENING') {
      const startTime = valveOutTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.valveOut.transitionTime) {
        valveOutStateRef.current = 'OPEN';
        valveOutTransitionStartRef.current = null;
        if (prevValveOutStateRef.current !== 'OPEN') {
          fsmTransitionsRef.current.push({
            device: 'XV-102',
            from: 'OPENING',
            to: 'OPEN',
            timestamp: now,
          });
          prevValveOutStateRef.current = 'OPEN';
        }
        return 'OPEN';
      }
      return 'OPENING';
    }

    if (currentState === 'OPEN') {
      if (tankLevel < CONFIG.valveOut.close) {
        valveOutStateRef.current = 'CLOSING';
        valveOutTransitionStartRef.current = now;
        if (prevValveOutStateRef.current !== 'CLOSING') {
          fsmTransitionsRef.current.push({
            device: 'XV-102',
            from: 'OPEN',
            to: 'CLOSING',
            timestamp: now,
          });
          prevValveOutStateRef.current = 'CLOSING';
        }
        return 'CLOSING';
      }
      return 'OPEN';
    }

    if (currentState === 'CLOSING') {
      const startTime = valveOutTransitionStartRef.current;
      if (startTime !== null && now - startTime >= CONFIG.valveOut.transitionTime) {
        valveOutStateRef.current = 'CLSD';
        valveOutTransitionStartRef.current = null;
        if (prevValveOutStateRef.current !== 'CLSD') {
          fsmTransitionsRef.current.push({
            device: 'XV-102',
            from: 'CLOSING',
            to: 'CLSD',
            timestamp: now,
          });
          prevValveOutStateRef.current = 'CLSD';
        }
        return 'CLSD';
      }
      return 'CLOSING';
    }

    return currentState;
  }, [tankLevel, now]);

  // Get and clear transitions for this cycle
  const fsmTransitions = [...fsmTransitionsRef.current];
  fsmTransitionsRef.current = [];

  return {
    tankLevel,
    temperature,
    trend,
    pumpState,
    valveInState,
    valveOutState,
    fsmTransitions,
  };
}
