import { OPCUAServer, DataType, Variant } from 'node-opcua';

export interface ProcessState {
  tankLevel: number;
  temperature: number;
}

export async function startOpcUaServer(): Promise<{
  server: OPCUAServer;
  state: ProcessState;
}> {
  const port = parseInt(process.env.OPCUA_PORT ?? '4840');

  const server = new OPCUAServer({
    port,
    resourcePath: '/SCADA',
    buildInfo: {
      productName: 'SCADA Digital Twin Simulator',
      buildNumber: '1',
      buildDate: new Date(),
    },
  });

  await server.initialize();

  const state: ProcessState = {
    tankLevel: parseFloat((40 + Math.random() * 20).toFixed(2)),
    temperature: parseFloat((20 + Math.random() * 15).toFixed(2)),
  };

  const addressSpace = server.engine.addressSpace!;
  const namespace = addressSpace.getOwnNamespace();

  const processFolder = namespace.addFolder(addressSpace.rootFolder.objects, {
    browseName: 'Process',
  });

  namespace.addVariable({
    componentOf: processFolder,
    browseName: 'TankLevel',
    nodeId: 'ns=1;s=tank_1',
    dataType: DataType.Double,
    value: {
      get: () => new Variant({ dataType: DataType.Double, value: state.tankLevel }),
    },
  });

  namespace.addVariable({
    componentOf: processFolder,
    browseName: 'Temperature',
    nodeId: 'ns=1;s=temp_1',
    dataType: DataType.Double,
    value: {
      get: () => new Variant({ dataType: DataType.Double, value: state.temperature }),
    },
  });

  await server.start();
  console.log(`[opcua-server] Listening on opc.tcp://0.0.0.0:${port}/SCADA`);

  return { server, state };
}
