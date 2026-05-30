import { startOpcUaServer } from './opcua-server';

async function main() {
  console.log('[simulator] Industrial Process Simulator starting (OPC-UA mode)');

  const { state } = await startOpcUaServer();

  setInterval(() => {
    state.tankLevel = parseFloat((40 + Math.random() * 20).toFixed(2));
    state.temperature = parseFloat((20 + Math.random() * 15).toFixed(2));
    console.log(`[simulator] Tank Level: ${state.tankLevel}% | Temperature: ${state.temperature}°C`);
  }, 1000);
}

main().catch((err) => {
  console.error('[simulator] Fatal error:', err);
  process.exit(1);
});
