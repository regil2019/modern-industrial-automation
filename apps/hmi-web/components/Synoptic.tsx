import type { Alarm, AlarmSeverity } from '@scada/types';

type Props = {
  tankLevel: number;
  temperature: number;
  trend: 'UP' | 'DOWN' | 'STABLE';
  pumpState: PumpStatus;
  valveInState: ValveStatus;
  valveOutState: ValveStatus;
  alarms: Alarm[];
};

const ISA = {
  stroke: '#4b5563',
  fillBg: '#e5e7eb',
  fillGray: '#9ca3af',
  fillDark: '#6b7280',
  fillLight: '#d1d5db',
  pipeNormal: '#9ca3af',
  pipeActive: '#6b7280',
  text: '#374151',
  textMuted: '#9ca3af',
  alarm: { INFO: '#0f62fe', WARNING: '#f1c21b', CRITICAL: '#da1e28' },
} as const;

type PumpStatus = 'RUN' | 'STARTING' | 'STOPPING' | 'STOP';
type ValveStatus = 'OPEN' | 'OPENING' | 'CLOSING' | 'CLSD';

function getAlarmSeverity(alarms: Alarm[], tag: string): AlarmSeverity | null {
  const active = alarms.filter((a) => a.tag === tag && !a.acknowledged);
  if (active.some((a) => a.severity === 'CRITICAL')) return 'CRITICAL';
  if (active.some((a) => a.severity === 'WARNING')) return 'WARNING';
  if (active.some((a) => a.severity === 'INFO')) return 'INFO';
  return null;
}

function alarmStroke(sev: AlarmSeverity | null): string {
  return sev ? ISA.alarm[sev] : ISA.stroke;
}

function AlarmOverlay({ x, y, sev }: { x: number; y: number; sev: AlarmSeverity }) {
  const color = ISA.alarm[sev];
  return (
    <g>
      <text x={x} y={y} textAnchor="middle" fontSize={14} fill={color} fontFamily="sans-serif">
        ⚠
        <animate attributeName="opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite" />
      </text>
    </g>
  );
}

function TankSymbol({
  x, y, w, h, level, tag, alarmSev,
}: {
  x: number; y: number; w: number; h: number;
  level: number; tag: string;
  alarmSev: AlarmSeverity | null;
}) {
  const inner = h - 20;
  const fillH = (Math.max(0, Math.min(100, level)) / 100) * inner;
  const fillY = y + 10 + (inner - fillH);
  const sw = alarmSev ? 3 : 2;
  const sc = alarmStroke(alarmSev);

  return (
    <g>
      <rect x={x} y={y + 10} width={w} height={inner} rx={4} fill={ISA.fillBg} stroke={sc} strokeWidth={sw} />
      {fillH > 0 && <rect x={x + 2} y={fillY} width={w - 4} height={fillH} fill={ISA.fillGray} />}
      <rect x={x} y={y + 10} width={w} height={inner} rx={4} fill="none" stroke={sc} strokeWidth={sw} />

      <line x1={x + w * 0.25} y1={y + h + 2} x2={x + w * 0.75} y2={y + h + 2} stroke={ISA.stroke} strokeWidth={3} />

      <text x={x + w / 2} y={y + 6} textAnchor="middle" fontSize={9} fill={ISA.textMuted} fontFamily="monospace">TK-101</text>
      <text x={x + w / 2} y={y + h + 14} textAnchor="middle" fontSize={9} fill={ISA.text} fontFamily="monospace">
        {`${tag}: ${level.toFixed(1)}%`}
      </text>

      {alarmSev && <AlarmOverlay x={x + w - 6} y={y + 8} sev={alarmSev} />}
    </g>
  );
}

function ValveSymbol({
  x, y, status, id, alarmSev,
}: {
  x: number; y: number; status: ValveStatus; id: string;
  alarmSev: AlarmSeverity | null;
}) {
  const sw = alarmSev ? 2.5 : 1.5;
  const sc = alarmStroke(alarmSev);
  const isTransient = status === 'OPENING' || status === 'CLOSING';
  const isOpen = status === 'OPEN' || status === 'OPENING';
  const fill = isOpen ? ISA.fillBg : ISA.fillDark;

  return (
    <g>
      <line x1={x - 14} y1={y} x2={x - 8} y2={y} stroke={ISA.stroke} strokeWidth={2} />
      <line x1={x + 8} y1={y} x2={x + 14} y2={y} stroke={ISA.stroke} strokeWidth={2} />

      <polygon
        points={`${x},${y - 12} ${x + 10},${y} ${x},${y + 12} ${x - 10},${y}`}
        fill={fill}
        stroke={sc}
        strokeWidth={sw}
      >
        {isTransient && (
          <animate attributeName="opacity" values="1;0.5;1" dur="0.6s" repeatCount="indefinite" />
        )}
      </polygon>

      {(status === 'CLSD' || status === 'CLOSING') && (
        <line x1={x - 6} y1={y - 6} x2={x + 6} y2={y + 6} stroke={ISA.stroke} strokeWidth={1.5} />
      )}

      <text x={x} y={y + 22} textAnchor="middle" fontSize={8} fill={ISA.textMuted} fontFamily="monospace">{id}</text>
      <text x={x} y={y + 30} textAnchor="middle" fontSize={7} fill={isTransient ? ISA.fillDark : ISA.textMuted} fontFamily="monospace">
        {status}
      </text>

      {alarmSev && <AlarmOverlay x={x + 14} y={y - 14} sev={alarmSev} />}
    </g>
  );
}

function PumpSymbol({
  x, y, status, id, alarmSev,
}: {
  x: number; y: number; status: PumpStatus; id: string;
  alarmSev: AlarmSeverity | null;
}) {
  const sw = alarmSev ? 2.5 : 1.5;
  const sc = alarmStroke(alarmSev);
  const isRunning = status === 'RUN' || status === 'STARTING';
  const isTransient = status === 'STARTING' || status === 'STOPPING';
  const fill = isRunning ? ISA.fillGray : ISA.fillLight;
  const r = 18;

  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} stroke={sc} strokeWidth={sw}>
        {isTransient && (
          <animate attributeName="opacity" values="1;0.4;1" dur="0.5s" repeatCount="indefinite" />
        )}
      </circle>
      <polygon
        points={`${x - 7},${y - 9} ${x + 10},${y} ${x - 7},${y + 9}`}
        fill={isRunning ? ISA.fillDark : ISA.fillGray}
      />
      <text x={x} y={y + r + 12} textAnchor="middle" fontSize={8} fill={ISA.textMuted} fontFamily="monospace">{id}</text>
      <text x={x} y={y + r + 21} textAnchor="middle" fontSize={7} fill={isTransient ? ISA.fillDark : ISA.textMuted} fontFamily="monospace">
        {status}
      </text>

      {alarmSev && <AlarmOverlay x={x + r - 2} y={y - r + 4} sev={alarmSev} />}
    </g>
  );
}

function Pipe({
  x1, y1, x2, y2, active, reverse = false,
}: {
  x1: number; y1: number; x2: number; y2: number;
  active: boolean; reverse?: boolean;
}) {
  const dashTo = reverse ? '24' : '-24';

  return (
    <line
      x1={x1} y1={y1} x2={x2} y2={y2}
      stroke={active ? ISA.pipeActive : ISA.pipeNormal}
      strokeWidth={4}
      strokeDasharray={active ? '8 4' : undefined}
    >
      {active && (
        <animate
          attributeName="stroke-dashoffset"
          from="0"
          to={dashTo}
          dur="0.8s"
          repeatCount="indefinite"
        />
      )}
    </line>
  );
}

export function Synoptic({ tankLevel, temperature, pumpState, valveInState, valveOutState, alarms }: Props) {

  const tankAlarm = getAlarmSeverity(alarms, 'tank_1');
  const tempAlarm = getAlarmSeverity(alarms, 'temp_1');

  const pumpStatus = pumpState;
  const valveInStatus = valveInState;
  const valveOutStatus = valveOutState;

  const flowInActive = (pumpStatus === 'RUN' || pumpStatus === 'STARTING') && valveInStatus !== 'CLSD';
  const flowOutActive = valveOutStatus !== 'CLSD';

  const pumpX = 70;
  const pumpY = 130;
  const valveInX = 185;
  const valveInY = 130;
  const tankX = 270;
  const tankY = 50;
  const tankW = 100;
  const tankH = 160;
  const valveOutX = 445;
  const valveOutY = 130;
  const pipeEndX = 540;

  const tankCenterX = tankX + tankW / 2;

  return (
    <svg
      viewBox="0 0 640 265"
      style={{ width: '100%', height: 'auto', display: 'block', background: '#f3f4f6', border: '1px solid #d1d5db' }}
      role="img"
      aria-label="Process synoptic"
    >
      <text x="12" y="18" fontSize={11} fill={ISA.textMuted} fontFamily="monospace">SYNOPTIC — PROCESS VIEW</text>

      <Pipe x1={pumpX + 18} y1={pumpY} x2={valveInX - 14} y2={valveInY} active={flowInActive} />
      <Pipe x1={valveInX + 14} y1={valveInY} x2={tankCenterX} y2={valveInY} active={flowInActive} />
      <Pipe x1={tankCenterX} y1={valveInY} x2={tankCenterX} y2={tankY + tankH} active={flowInActive} />

      <Pipe x1={tankCenterX} y1={tankY + tankH + 2} x2={valveOutX - 14} y2={valveOutY} active={flowOutActive} />
      <Pipe x1={valveOutX + 14} y1={valveOutY} x2={pipeEndX} y2={valveOutY} active={flowOutActive} />
      <Pipe x1={pipeEndX} y1={valveOutY} x2={pipeEndX} y2={205} active={flowOutActive} reverse={true} />

      <PumpSymbol x={pumpX} y={pumpY} status={pumpStatus} id="P-101" alarmSev={null} />
      <ValveSymbol x={valveInX} y={valveInY} status={valveInStatus} id="XV-101" alarmSev={null} />

      <TankSymbol
        x={tankX} y={tankY}
        w={tankW} h={tankH}
        level={tankLevel}
        tag="tank_1"
        alarmSev={tankAlarm}
      />

      <ValveSymbol x={valveOutX} y={valveOutY} status={valveOutStatus} id="XV-102" alarmSev={null} />

      <line x1={pipeEndX} y1={205} x2={pipeEndX} y2={220} stroke={ISA.stroke} strokeWidth={2} />
      <text x={pipeEndX + 6} y={217} fontSize={8} fill={ISA.textMuted} fontFamily="monospace">DRAIN</text>

      {!Number.isNaN(temperature) && (
        <g>
          <rect
            x={tankX + tankW + 8} y={tankY + 20}
            width={88} height={22} rx={2}
            fill={ISA.fillBg}
            stroke={tempAlarm ? alarmStroke(tempAlarm) : '#d1d5db'}
            strokeWidth={tempAlarm ? 2 : 1}
          >
            {tempAlarm && (
              <animate attributeName="stroke-opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite" />
            )}
          </rect>
          <text x={tankX + tankW + 12} y={tankY + 32} fontSize={9} fill={tempAlarm ? alarmStroke(tempAlarm) : ISA.text} fontFamily="monospace">
            {`TE-101: ${temperature.toFixed(1)}\u00b0C`}
          </text>
          {tempAlarm && <AlarmOverlay x={tankX + tankW + 88} y={tankY + 20} sev={tempAlarm} />}
        </g>
      )}
    </svg>
  );
}
