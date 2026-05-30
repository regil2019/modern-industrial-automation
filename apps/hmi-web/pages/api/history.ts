import type { NextApiRequest, NextApiResponse } from 'next';
import { InfluxDB } from '@influxdata/influxdb-client';

const INFLUX_URL = process.env.INFLUX_URL ?? 'http://localhost:8086';
const INFLUX_TOKEN = process.env.INFLUX_TOKEN ?? 'scada-token';
const INFLUX_ORG = process.env.INFLUX_ORG ?? 'scada-org';
const INFLUX_BUCKET = process.env.INFLUX_BUCKET ?? 'scada-bucket';

export type HistoryPoint = {
  time: string;
  tank_1: number | null;
  temp_1: number | null;
};

function buildQuery(sensorId: string, range: string): string {
  return `
    from(bucket: "${INFLUX_BUCKET}")
      |> range(start: ${range})
      |> filter(fn: (r) => r._measurement == "sensor_reading" and r.sensor_id == "${sensorId}")
      |> filter(fn: (r) => r._field == "value")
      |> aggregateWindow(every: 10s, fn: mean, createEmpty: false)
      |> keep(columns: ["_time", "_value"])
  `;
}

async function querySensor(
  queryApi: ReturnType<InstanceType<typeof InfluxDB>['getQueryApi']>,
  sensorId: string,
  range: string
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  await new Promise<void>((resolve, reject) => {
    queryApi.queryRows(buildQuery(sensorId, range), {
      next(row, tableMeta) {
        const obj = tableMeta.toObject(row);
        map.set(obj._time as string, parseFloat(obj._value));
      },
      error: reject,
      complete: resolve,
    });
  });
  return map;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HistoryPoint[] | { error: string }>
) {
  const range = (req.query.range as string) ?? '-15m';

  try {
    const client = new InfluxDB({ url: INFLUX_URL, token: INFLUX_TOKEN });
    const queryApi = client.getQueryApi(INFLUX_ORG);

    const [tankMap, tempMap] = await Promise.all([
      querySensor(queryApi, 'tank_1', range),
      querySensor(queryApi, 'temp_1', range),
    ]);

    const times = Array.from(new Set([...tankMap.keys(), ...tempMap.keys()])).sort();

    const rows: HistoryPoint[] = times.map((t) => ({
      time: t,
      tank_1: tankMap.get(t) ?? null,
      temp_1: tempMap.get(t) ?? null,
    }));

    res.status(200).json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
}
